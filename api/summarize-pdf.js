const { extractText, getDocumentProxy } = require("unpdf");
const { completeNvidia, NvidiaError } = require("../lib/nvidia.cjs");
function splitText(text, size = CHUNK_SIZE) {
  const parts = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(" ", end);
      if (boundary > start + size * 0.8) end = boundary;
    }
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    start = end;
    while (start < text.length && /\s/.test(text[start])) start++;
  }
  return parts;
}


async function summarize(text) {
  const messages = [
    { role: "system", content: "أنت مساعد دراسي. لخّص النص بالعربية بعناوين ونقاط واضحة، والتزم بالمعلومات الواردة فيه." },
    { role: "user", content: text }
  ];
  return completeNvidia(messages, { maxTokens: 2048, temperature: 0.35 });
}

async function summarizeLongText(text) {
  let parts = splitText(text, 12000);
  for (let round = 0; parts.length > 1 && round < 5; round++) {
    const notes = [];
    for (let i = 0; i < parts.length; i += 5) {
      notes.push(...await Promise.all(parts.slice(i, i + 5).map(summarize)));
    }
    parts = splitText(notes.join("\n\n"), 12000);
  }
  if (parts.length !== 1) throw new Error("تعذر دمج الملخصات.");
  return summarize(parts[0]);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  const url = req.body?.pdfUrl;
  if (typeof url !== "string" || !url.startsWith("https://"))
    return res.status(400).json({ error: "رابط ملف PDF غير صالح." });
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) return res.status(400).json({ error: "تعذر تنزيل ملف المحاضرة." });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > 100 * 1024 * 1024) return res.status(413).json({ error: "ملف PDF أكبر من 100 ميجابايت." });
    const pdf = await getDocumentProxy(bytes);
    let text;
    try { text = (await extractText(pdf, { mergePages: true })).text; }
    finally { await pdf.destroy(); }
    if (typeof text !== "string" || !text.trim())
      return res.status(422).json({ error: "لا يوجد نص قابل للاستخراج من الملف." });
    if (text.length > 300000) return res.status(413).json({ error: "نص المحاضرة أطول من 300000 حرف." });
    return res.status(200).json({ success: true, summary: await summarizeLongText(text) });
  } catch (error) {
    return res.status(error instanceof NvidiaError ? error.status : 502)
      .json({ error: error instanceof NvidiaError ? error.message : "تعذر تلخيص الملف الآن." });
  }
}

