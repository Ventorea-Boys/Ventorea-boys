// Generated from supabase/functions/study-assistant/exam.mjs for the Node runtime.
const BATCH_SIZE = 6;
const EXCERPT_SIZE = 12000;

function normalized(value) {
  return String(value || "").normalize("NFKC").toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function selectExamExcerpt(text, offset, total) {
  const size = Math.min(EXCERPT_SIZE, text.length);
  const batchIndex = Math.floor(offset / BATCH_SIZE);
  const batches = Math.ceil(total / BATCH_SIZE);
  const start = batches > 1 ? Math.floor((text.length - size) * batchIndex / (batches - 1)) : 0;
  let from = start;
  if (from > 0) {
    const boundary = text.indexOf(" ", from);
    if (boundary >= from && boundary - from < 120) from = boundary + 1;
  }
  return text.slice(from, from + size).trim();
}

function previousForPrompt(questions, limit = 48) {
  if (questions.length <= limit) return questions.map(q => q.question);
  return Array.from({ length: limit }, (_, i) =>
    questions[Math.round(i * (questions.length - 1) / (limit - 1))].question);
}

function parseExamBatch(raw, count, previous = []) {
  const text = String(raw || "").trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/, "");
  let data;
  try { data = JSON.parse(text); }
  catch {
    const start = text.indexOf("{"), end = text.lastIndexOf("}");
    if (start < 0 || end <= start) throw new Error("صيغة الأسئلة غير مكتملة.");
    try { data = JSON.parse(text.slice(start, end + 1)); }
    catch { throw new Error("صيغة الأسئلة غير مكتملة."); }
  }
  if (!Array.isArray(data?.questions) || data.questions.length !== count)
    throw new Error("عدد الأسئلة في الدفعة غير مكتمل.");
  const seen = new Set(previous.map(q => normalized(typeof q === "string" ? q : q.question)));
  return data.questions.map(q => {
    const question = typeof q?.question === "string" ? q.question.trim() : "";
    const options = Array.isArray(q?.options) ? q.options.map(x => typeof x === "string" ? x.trim() : "") : [];
    const correctIndex = q?.correct_index;
    const explanation = typeof q?.explanation === "string" ? q.explanation.trim() : "";
    const example = typeof q?.example === "string" ? q.example.trim() : explanation;
    const visual = typeof q?.visual === "string" ? q.visual.trim().slice(0, 280) : "";
    const key = normalized(question);
    if (!key || question.length > 1000 || seen.has(key) || options.length !== 4 ||
        options.some(x => !x || x.length > 500) || new Set(options.map(normalized)).size !== 4 ||
        !Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3 || !explanation)
      throw new Error("وصل سؤال مكرر أو غير مكتمل.");
    seen.add(key);
    const parsed = { question, options, correct_index: correctIndex, explanation: explanation.slice(0, 1500) };
    if (typeof q?.example === "string" || typeof q?.visual === "string") {
      parsed.example = (example || explanation).slice(0, 600);
      parsed.visual = visual;
    }
    return parsed;
  });
}

function publicQuestions(questions) {
  return questions.map(question => {
    const result = { question: question.question, options: question.options };
    if (typeof question.example === "string" || typeof question.visual === "string") {
      result.example = String(question.example || question.explanation || "");
      result.visual = String(question.visual || "");
    }
    return result;
  });
}

function collectExamBatch(raw, count, previous = []) {
  const text = String(raw || "").trim();
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  let candidates = [];
  if (start >= 0 && end > start) {
    try { candidates = JSON.parse(text.slice(start, end + 1))?.questions || []; } catch { /* Recover individual objects below. */ }
  }
  if (!Array.isArray(candidates) || !candidates.length) {
    candidates = [];
    for (const fragment of text.split(/(?<=})\s*,\s*(?=\{)/)) {
      const match = /\{\s*"question"\s*:/.exec(fragment);
      if (!match) continue;
      for (let pos = fragment.indexOf("}", match.index); pos >= 0; pos = fragment.indexOf("}", pos + 1)) {
        try { candidates.push(JSON.parse(fragment.slice(match.index, pos + 1))); break; } catch { /* Continue to the next closing brace. */ }
      }
    }
  }
  const accepted = [];
  for (const candidate of candidates) {
    try {
      const [question] = parseExamBatch(JSON.stringify({ questions: [candidate] }), 1, [...previous, ...accepted]);
      accepted.push(question);
      if (accepted.length === count) break;
    } catch { /* Request only the missing questions. */ }
  }
  return accepted;
}

module.exports = { BATCH_SIZE, EXCERPT_SIZE, normalized, selectExamExcerpt, previousForPrompt, parseExamBatch, publicQuestions, collectExamBatch };
