import { completeNvidia, NvidiaError } from "../lib/nvidia.mjs";
import { BATCH_SIZE, EXCERPT_SIZE, parseExamBatch, previousForPrompt } from "../supabase/functions/study-assistant/exam.mjs";

export const config = { maxDuration: 120 };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); }
    catch { return res.status(400).json({ error: "صيغة الطلب غير صالحة." }); }
  }
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  const count = body?.count;
  const previous = Array.isArray(body?.previousQuestions)
    ? body.previousQuestions.filter(x => typeof x === "string").slice(0, 200).map(x => x.slice(0, 1000)) : [];
  if (!text || text.length > EXCERPT_SIZE || !Number.isInteger(count) || count < 1 || count > BATCH_SIZE)
    return res.status(400).json({ error: "بيانات دفعة الأسئلة غير صالحة." });
  const system = "أنت مُعدّ اختبارات تعليمية بالعربية. التزم بمادة المحاضرة فقط. أعد JSON صالحًا فقط بلا Markdown أو نص إضافي.";
  const prompt = "أنشئ " + count + " أسئلة اختيار من متعدد مختلفة. لكل سؤال أربعة اختيارات مختلفة وإجابة صحيحة واحدة وشرح موجز يستند إلى المحاضرة. " +
    "نوّع الموضوعات والصياغة وتجنب الأسئلة السابقة. استخدم هذا الشكل بالضبط " +
    '{"questions":[{"question":"...","options":["...","...","...","..."],"correct_index":0,"explanation":"..."}]}. ' +
    "correct_index رقم من 0 إلى 3.\n\nأسئلة سابقة لتجنب تكرارها:\n" +
    previousForPrompt(previous.map(question => ({ question }))).join("\n") + "\n\nنص المحاضرة:\n" + text;
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await completeNvidia([
        { role: "system", content: system },
        { role: "user", content: prompt + (attempt ? "\nأعد JSON كاملًا بعدد الأسئلة المطلوب، دون تكرار." : "") }
      ], { maxTokens: 4096, temperature: 0.45, timeout: 45000 });
      try { return res.status(200).json({ questions: parseExamBatch(result, count, previous) }); }
      catch { /* Retry an incomplete or repeated batch once. */ }
    }
    return res.status(502).json({ error: "تعذر إعداد أسئلة مختلفة مكتملة من هذا الجزء. جرّب عددًا أقل أو محاضرة أغنى بالمحتوى." });
  } catch (error) {
    return res.status(error instanceof NvidiaError ? error.status : 502)
      .json({ error: error instanceof NvidiaError ? error.message : "تعذر إنشاء الأسئلة الآن." });
  }
}
