const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";
const MAX_PDF_BYTES = 100 * 1024 * 1024;

async function readPdfWithinLimit(response) {
  if (!response.body) throw new Error("The PDF response had no body.");
  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_PDF_BYTES) {
      await reader.cancel();
      const error = new Error("PDF exceeds the 100 MB summarization limit");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks, totalBytes);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const authorization = req.headers.authorization || "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return res.status(401).json({ error: "Sign in to summarize a PDF." });

    const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` }
    });
    if (!userResponse.ok) return res.status(401).json({ error: "Your session could not be verified." });
    const user = await userResponse.json();

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); }
      catch { return res.status(400).json({ error: "Invalid request body." }); }
    }

    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return res.status(503).json({
        error: "PDF summarization is not configured. Set GEMINI_API_KEY in Vercel."
      });
    }

    const pdfUrl = body?.pdfUrl;
    const mimeType = body?.mimeType || "application/pdf";

    let parsedPdfUrl;
    try { parsedPdfUrl = new URL(pdfUrl); }
    catch { return res.status(400).json({ error: "Missing secure PDF download URL" }); }
    if (
      parsedPdfUrl.protocol !== "https:" ||
      parsedPdfUrl.hostname !== "vxvedvozfyjgyvwutjdr.supabase.co" ||
      parsedPdfUrl.port ||
      parsedPdfUrl.username ||
      parsedPdfUrl.password ||
      !parsedPdfUrl.pathname.startsWith(`/storage/v1/object/sign/study-pdfs/${user.id}/`) ||
      !parsedPdfUrl.searchParams.has("token")
    ) {
      return res.status(400).json({ error: "PDF must be a signed study-pdfs file." });
    }
    if (mimeType !== "application/pdf") {
      return res.status(400).json({ error: "Only PDF files can be summarized." });
    }

    const pdfResponse = await fetch(parsedPdfUrl, { redirect: "error" });
    if (!pdfResponse.ok) return res.status(400).json({ error: "Could not download the PDF from storage" });
    const contentLength = Number(pdfResponse.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_PDF_BYTES) {
      return res.status(413).json({ error: "PDF exceeds the 100 MB summarization limit" });
    }
    const pdfBuffer = await readPdfWithinLimit(pdfResponse);
    const pdfBase64 = pdfBuffer.toString("base64");
    const language = ["Arabic", "English"].includes(body?.language) ? body.language : "Arabic";

    const prompt = `
You are Efham's PDF study summarizer.

Read the uploaded document and produce a clear, organized study summary.

Language: ${language}

Requirements:
- Use the language requested.
- Preserve important facts, definitions, dates, names, and concepts.
- Organize the summary into headings and bullet points.
- Include key terms and their meanings.
- Do not invent information missing from the document.
- If the PDF is unreadable, explain the problem.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType,
                    data: pdfBase64
                  }
                }
              ]
            }
          ],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 8192
          }
        })
      }
    );

    const result = await response.json();

    if (!response.ok) {
      console.error("Gemini PDF API error:", response.status, result);
      return res.status(502).json({
        error: "Gemini failed to summarize the PDF",
        details: result.error?.message || "Unknown Gemini error"
      });
    }

    const summary = result.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("\n")
      .trim();

    if (!summary) {
      return res.status(502).json({ error: "Gemini returned an empty summary" });
    }

    return res.status(200).json({ success: true, summary });
  } catch (error) {
    console.error("PDF summarization failed:", error);
    if (error.statusCode === 413) {
      return res.status(413).json({ error: error.message });
    }
    return res.status(500).json({
      error: "PDF summarization failed",
      details: error.message
    });
  }
}
