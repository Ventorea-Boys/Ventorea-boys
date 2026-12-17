
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Method not allowed"
    });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY_3;

    if (!apiKey) {
      return res.status(503).json({
        error: "PDF summarization is not configured. Set GEMINI_API_KEY_3 in Vercel."
      });
    }

    const body = req.body;
    const pdfBase64 = body?.pdfBase64;
    const mimeType = body?.mimeType || "application/pdf";
    const language = body?.language || "Arabic";

    if (!pdfBase64 || typeof pdfBase64 !== "string") {
      return res.status(400).json({
        error: "Missing PDF data"
      });
    }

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
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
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
      return res.status(502).json({
        error: "Gemini returned an empty summary"
      });
    }

    return res.status(200).json({
      success: true,
      summary
    });

  } catch (error) {
    console.error("PDF summarization failed:", error);

    return res.status(500).json({
      error: "PDF summarization failed",
      details: error.message
    });
  }
}
