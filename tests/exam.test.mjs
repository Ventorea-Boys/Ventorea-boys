import test from "node:test";
import assert from "node:assert/strict";
import { BATCH_SIZE, EXCERPT_SIZE, collectExamBatch, normalized, parseExamBatch, previousForPrompt, publicQuestions, selectExamExcerpt } from "../supabase/functions/study-assistant/exam.mjs";
import examHandler from "../api/nvidia-exam.js";

const question = n => ({
  question: "ما المقصود بالمفهوم " + n + "؟",
  options: ["أول", "ثان", "ثالث", "رابع"],
  correct_index: n % 4,
  explanation: "ورد في نص المحاضرة."
});

test("exam batches cover long text and remain bounded", () => {
  const text = "مادة دراسية ".repeat(3000);
  const first = selectExamExcerpt(text, 0, 200);
  const last = selectExamExcerpt(text, 198, 200);
  assert.ok(first.length <= EXCERPT_SIZE && last.length <= EXCERPT_SIZE);
  assert.equal(last, text.slice(-EXCERPT_SIZE).replace(/^\S+\s/, "").trim());
  assert.equal(selectExamExcerpt("نص قصير", 0, 1), "نص قصير");
  assert.equal(BATCH_SIZE, 6);
});

test("validates counts, duplicate questions, options and answer indexes", () => {
  const raw = JSON.stringify({ questions: [question(1), question(2)] });
  assert.equal(parseExamBatch("~~~\n" + raw + "\n~~~", 2).length, 2);
  assert.throws(() => parseExamBatch(raw, 3));
  assert.throws(() => parseExamBatch(raw, 2, [question(1)]));
  assert.throws(() => parseExamBatch(JSON.stringify({ questions: [{ ...question(1), options: ["أ", "أ", "ج", "د"] }] }), 1));
  assert.throws(() => parseExamBatch(JSON.stringify({ questions: [{ ...question(1), correct_index: 4 }] }), 1));
  assert.equal(normalized("مُصطلح!"), normalized("مصطلح"));
  assert.deepEqual(Object.keys(publicQuestions([question(1)])[0]).sort(), ["options", "question"]);
});

test("avoids an unbounded list of prior questions in prompts", () => {
  const previous = Array.from({ length: 200 }, (_, i) => question(i));
  const selected = previousForPrompt(previous);
  assert.equal(selected.length, 48);
  assert.equal(selected[0], previous[0].question);
  assert.equal(selected.at(-1), previous.at(-1).question);
});

test("recovers complete questions from partially malformed JSON", () => {
  const raw = '{"questions":[{"question":"broken","options":[invalid]},' + JSON.stringify(question(2)) + ']}';
  const recovered = collectExamBatch(raw, 2);
  assert.equal(recovered.length, 1);
  assert.equal(recovered[0].question, question(2).question);
});

test("exam endpoint retries malformed output and returns a validated batch", async () => {
  const originalFetch = globalThis.fetch;
  const originalAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const originalKey = process.env.CLOUDFLARE_API_TOKEN;
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
  process.env.CLOUDFLARE_API_TOKEN = "test-only";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  let calls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) return Response.json({ id: "test-user" });
    if (String(url).includes("/rpc/consume_ai_api_rate_limit")) return Response.json(true);
    if (String(url).includes("/rest/v1/wallet_pricing_config")) return Response.json([{ feature_key: "ai_exams", credits: 8, enabled: true, label_ar: "اختبار" }]);
    if (String(url).includes("/rpc/wallet_debit")) return Response.json({ debited: true, amount: 8, balance: 92 });
    if (String(url).includes("/rpc/wallet_refund")) return Response.json({ refunded: true, amount: 8, balance: 100 });
    const content = ++calls === 1 ? "غير مكتمل" : JSON.stringify({ questions: [question(1)] });
    return Response.json({ choices: [{ message: { content }, finish_reason: "stop" }] });
  };
  let status, payload;
  const response = { setHeader() {}, status(n) { status = n; return this; }, json(value) { payload = value; return this; } };
  try {
    await examHandler({ method: "POST", headers: { authorization: "Bearer test-jwt" }, body: { text: "نص المحاضرة", count: 1, previousQuestions: [] } }, response);
    assert.equal(status, 200);
    assert.equal(calls, 2);
    assert.equal(payload.questions[0].correct_index, 1);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = originalAccountId;
    if (originalKey === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = originalKey;
    if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
  }
});

test("exam endpoint keeps valid questions and retries only missing ones", async () => {
  const originalFetch = globalThis.fetch;
  const originalAccountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const originalKey = process.env.CLOUDFLARE_API_TOKEN;
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
  process.env.CLOUDFLARE_API_TOKEN = "test-only";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  let calls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes("/auth/v1/user")) return Response.json({ id: "test-user" });
    if (String(url).includes("/rpc/consume_ai_api_rate_limit")) return Response.json(true);
    if (String(url).includes("/rest/v1/wallet_pricing_config")) return Response.json([{ feature_key: "ai_exams", credits: 8, enabled: true, label_ar: "اختبار" }]);
    if (String(url).includes("/rpc/wallet_debit")) return Response.json({ debited: true, amount: 8, balance: 92 });
    if (String(url).includes("/rpc/wallet_refund")) return Response.json({ refunded: true, amount: 8, balance: 100 });
    const questions = ++calls === 1 ? [question(1), question(2)] : [question(3)];
    return Response.json({ choices: [{ message: { content: JSON.stringify({ questions }) }, finish_reason: "stop" }] });
  };
  let status, payload;
  const response = { setHeader() {}, status(n) { status = n; return this; }, json(value) { payload = value; return this; } };
  try {
    await examHandler({ method: "POST", headers: { authorization: "Bearer test-jwt" }, body: { text: "Lesson", count: 2, previousQuestions: [question(1).question] } }, response);
    assert.equal(status, 200);
    assert.equal(calls, 2);
    assert.deepEqual(payload.questions.map(q => q.question), [question(2).question, question(3).question]);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalAccountId === undefined) delete process.env.CLOUDFLARE_ACCOUNT_ID;
    else process.env.CLOUDFLARE_ACCOUNT_ID = originalAccountId;
    if (originalKey === undefined) delete process.env.CLOUDFLARE_API_TOKEN;
    else process.env.CLOUDFLARE_API_TOKEN = originalKey;
    if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
  }
});
