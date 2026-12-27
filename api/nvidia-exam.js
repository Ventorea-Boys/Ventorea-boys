const { completeCloudflare, CloudflareError } = require("../lib/cloudflare.cjs");
const { BATCH_SIZE, EXCERPT_SIZE, collectExamBatch, previousForPrompt } = require("../lib/exam.cjs");
const { authorizeAndLimit } = require("../lib/request-guard.cjs");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  if (!await authorizeAndLimit(req, res, "cloudflare-exam", 30, 600)) return;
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
  const accepted = [], diagnostics = [], deadline = Date.now() + 115000;
  try {
    for (let attempt = 0; attempt < 4 && accepted.length < count; attempt++) {
      const remainingTime = deadline - Date.now();
      if (remainingTime < 5000) break;
      const missing = count - accepted.length;
      const requested = attempt ? Math.min(missing, 3) : missing;
      const used = [...previous, ...accepted.map(q => q.question)];
      const prompt = "أنشئ " + requested + " أسئلة اختيار من متعدد مختلفة. لكل سؤال أربعة اختيارات مختلفة وإجابة صحيحة واحدة وشرح موجز ومثال تطبيقي قصير يستندان إلى المحاضرة. أضف حقل visual كتسلسل بصري موجز من عقدتين إلى أربع تفصلها العلامة ->، يوضح الفكرة من دون ذكر الاختيار الصحيح صراحة؛ وإذا لم يناسب السؤال التسلسل فاكتب تصورًا بصريًا مختصرًا. " +
        "نوّع بين الفهم والتطبيق والمقارنة والأسباب والنتائج، ولا تكرر سؤالًا أو حقيقة اختُبرت سابقًا. " +
        "استخدم هذا الشكل بالضبط " +
        '{"questions":[{"question":"...","options":["...","...","...","..."],"correct_index":0,"explanation":"...","example":"...","visual":"مفهوم -> تطبيق -> نتيجة"}]}. ' +
        "correct_index رقم من 0 إلى 3.\n\nأسئلة سابقة لتجنب تكرارها:\n" +
        previousForPrompt(used.map(question => ({ question }))).join("\n") + "\n\nنص المحاضرة:\n" + text;
      let result;
      try {
        result = await completeCloudflare([
          { role: "system", content: system }, { role: "user", content: prompt }
        ], { maxTokens: 4096, temperature: 0.5 + attempt * 0.08, timeout: Math.min(40000, remainingTime) });
      } catch (error) {
        if (error instanceof CloudflareError && (error.status === 429 || error.status === 503)) throw error;
        if (attempt === 3) throw error;
        continue;
      }
      const recovered = collectExamBatch(result, requested, used);
      accepted.push(...recovered);
      diagnostics.push({ attempt: attempt + 1, requested, recovered: recovered.length, length: result.length });
    }
    if (accepted.length === count) return res.status(200).json({ questions: accepted });
    console.warn("NVIDIA exam batch incomplete", { count, accepted: accepted.length, diagnostics });
    return res.status(502).json({ error: "تعذر إعداد أسئلة مختلفة مكتملة من هذا الجزء. جرّب عددًا أقل أو محاضرة أغنى بالمحتوى." });
  } catch (error) {
    return res.status(error instanceof CloudflareError ? error.status : 502)
      .json({ error: error instanceof CloudflareError ? error.message : "تعذر إنشاء الأسئلة الآن." });
  }
};
