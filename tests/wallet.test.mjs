import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createWalletDouble, jsonResponse, makePdfBytes, streamResponse } from "./helpers/billing.mjs";

const require = createRequire(import.meta.url);
const walletLib = require("../lib/wallet.cjs");
const summaryHandler = require("../lib/wallet-actions/summary.js");
const pricesHandler = require("../lib/wallet-actions/prices.js");
const quoteHandler = require("../lib/wallet-actions/quote-pdf.js");
const confirmHandler = require("../lib/wallet-actions/confirm-pdf-quote.js");
const rechargeHandler = require("../lib/wallet-actions/recharge.js");
const refundHandler = require("../lib/wallet-actions/refund.js");
const adminHandler = require("../lib/wallet-actions/admin.js");
const examHandler = require("../api/nvidia-exam.js");
import studyHandlerModule from "../api/nvidia-study.js";
const studyHandler = studyHandlerModule;

const DOC_ID = "55555555-5555-4555-8555-555555555555";
const QUOTE_ID = "22222222-2222-4222-8222-222222222222";
const ADMIN = { id: "11111111-1111-4111-8111-111111111111", email: "yoyo.mohammed.zakarea@gmail.com" };

function run(handler, { method = "GET", body, user = true, headers } = {}, double) {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  globalThis.fetch = double ? double.fetchImpl : async (url, options = {}) => {
    if (String(url).includes("/auth/v1/user")) return user ? Response.json(user) : Response.json({ message: "invalid JWT" }, { status: 401 });
    if (String(url).includes("/rpc/consume_ai_api_rate_limit")) return Response.json(true);
    if (String(url).includes("api.cloudflare.com")) return Response.json({ choices: [{ message: { content: "" }, finish_reason: "stop" }] });
    throw new Error("Unexpected test request: " + url);
  };
  const response = jsonResponse();
  const request = {
    method,
    headers: headers || (user ? { authorization: "Bearer test-jwt" } : {}),
    body: body === undefined ? "" : body
  };
  return handler(request, response)
    .then(() => response)
    .finally(() => {
      globalThis.fetch = previousFetch;
      if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
    });
}

function withWalletEnv(double, extraFetch, runTests) {
  const previousFetch = globalThis.fetch;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const previousAccount = process.env.CLOUDFLARE_ACCOUNT_ID;
  const previousToken = process.env.CLOUDFLARE_API_TOKEN;
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  process.env.CLOUDFLARE_ACCOUNT_ID = "test-account";
  process.env.CLOUDFLARE_API_TOKEN = "test-token";
  globalThis.fetch = async (url, options = {}) => {
    const target = String(url);
    if (target.includes("/auth/v1/user")) return double.user ? Response.json(double.user) : Response.json({ message: "invalid JWT" }, { status: 401 });
    if (target.includes("/rpc/consume_ai_api_rate_limit")) return Response.json(true);
    if (target.includes("api.cloudflare.com") && extraFetch) return extraFetch(target, options);
    return double.fetchImpl(url, options);
  };
  return runTests().finally(() => {
    globalThis.fetch = previousFetch;
    for (const [key, value] of [["SUPABASE_SERVICE_ROLE_KEY", previousKey], ["CLOUDFLARE_ACCOUNT_ID", previousAccount], ["CLOUDFLARE_API_TOKEN", previousToken]]) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

test("PDF quote formula is dynamic, tiered and capped by server config", () => {
  const config = walletLib.DEFAULT_PDF_CONFIG;
  const small = walletLib.calculatePdfQuote({ fileSizeBytes: 900_000, pageCount: 6, textChars: 4_000, requiresOcr: false }, config);
  const medium = walletLib.calculatePdfQuote({ fileSizeBytes: 6_000_000, pageCount: 14, textChars: 26_000, requiresOcr: false }, config);
  const large = walletLib.calculatePdfQuote({ fileSizeBytes: 18_000_000, pageCount: 45, textChars: 90_000, requiresOcr: false }, config);
  const veryLarge = walletLib.calculatePdfQuote({ fileSizeBytes: 45_000_000, pageCount: 220, textChars: 300_000, requiresOcr: true }, config);

  assert.ok(small.credits < medium.credits && medium.credits < large.credits && large.credits < veryLarge.credits);
  assert.equal(small.tier, "small");
  assert.equal(medium.tier, "medium");
  assert.equal(large.tier, "large");
  assert.equal(veryLarge.tier, "very_large");
  assert.ok(veryLarge.capped, "the biggest document must be capped");
  assert.ok(veryLarge.credits <= config.max_credits);
  const ocrKeys = veryLarge.breakdown.map(part => part.key);
  assert.ok(ocrKeys.includes("base") && ocrKeys.includes("size") && ocrKeys.includes("pages") && ocrKeys.includes("text") && ocrKeys.includes("ocr") && ocrKeys.includes("ai_analysis"));
  // Administrators can retune the same document by changing the stored config only.
  const retuned = walletLib.calculatePdfQuote({ fileSizeBytes: 900_000, pageCount: 6, textChars: 4_000 }, { ...config, base_credits: 10, size_credits_per_step: 0, pages_credits_per_step: 0, text_credits_per_step: 0 });
  assert.equal(retuned.credits, 10);
});

test("wallet endpoints reject anonymous callers", async () => {
  const double = createWalletDouble();
  for (const [handler, method, body] of [
    [summaryHandler, "GET"], [pricesHandler, "GET"],
    [quoteHandler, "POST", { document_id: DOC_ID }],
    [confirmHandler, "POST", { quote_id: QUOTE_ID }],
    [rechargeHandler, "POST", { package_id: "starter" }],
    [refundHandler, "POST", { reference_id: "op-123456789" }],
    [adminHandler, "POST", { action: "get_config" }]
  ]) {
    const response = await run(handler, { method, body, user: null }, double);
    assert.equal(response.statusCode, 401, handler.name || "handler");
    assert.match(response.payload.error, /سجّل الدخول/);
  }
});

test("summary exposes balance, daily allowance, next refresh, history and spending", async () => {
  const double = createWalletDouble({
    transactions: [
      { id: "a", kind: "daily_reward", status: "completed", amount: 100, feature_key: null, created_at: "2027-01-01T00:05:00Z" },
      { id: "b", kind: "debit", status: "completed", amount: 8, feature_key: "ai_exams", created_at: "2027-01-01T01:05:00Z" },
      { id: "c", kind: "refund", status: "completed", amount: 6, feature_key: "pdf_summaries", created_at: "2027-01-01T02:05:00Z" },
      { id: "d", kind: "recharge", status: "pending", amount: 100, feature_key: "recharge", created_at: "2027-01-01T03:05:00Z" }
    ]
  });
  const response = await run(summaryHandler, {}, double);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.wallet.daily_allowance, 100);
  assert.equal(response.payload.wallet.free_credit_cap, 200);
  assert.equal(response.payload.wallet.next_refresh_at, "2027-01-02T00:00:00+02:00");
  assert.equal(response.payload.transactions.length, 4);
  assert.deepEqual(response.payload.spending_breakdown, { ai_exams: 8 });
  assert.equal(response.payload.prices.ai_exams.credits, 8);
  assert.equal(response.payload.packages[0].package_id, "starter");
  assert.equal(response.payload.pdf_pricing.max_credits, 35);
});

test("quote-pdf prices the stored file on the server and never trusts the client", async () => {
  const pdfBytes = makePdfBytes(14, "محتوى المحاضرة الدراسية " + "أ".repeat(500));
  const double = createWalletDouble({
    documents: [{ id: DOC_ID, title: "lecture.pdf", file_size: pdfBytes.length, storage_path: "u/lecture.pdf" }],
    pdfBytes
  });
  const response = await run(quoteHandler, { method: "POST", body: { document_id: DOC_ID, credits: 1, tier: "small" } }, double);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.already_paid, false);
  assert.ok(["small", "medium", "large", "very_large"].includes(response.payload.quote.tier));
  assert.equal(response.payload.quote.metrics.page_count, 14, "page count must come from the stored file");
  assert.ok(response.payload.quote.credits > 1, "the client-sent price of 1 credit must be ignored");
  const inserted = double.state.inserts.find(entry => entry.table === "wallet_quotes");
  assert.equal(inserted.body.credits, response.payload.quote.credits, "the inserted quote must carry the server-computed price");
  assert.equal(inserted.body.tier, response.payload.quote.tier);

  const bad = await run(quoteHandler, { method: "POST", body: { document_id: "not-a-uuid" } }, double);
  assert.equal(bad.statusCode, 400);
});

test("a confirmed quote is reused instead of charging the same document twice", async () => {
  const pdfBytes = makePdfBytes(4, "x".repeat(400));
  const double = createWalletDouble({
    documents: [{ id: DOC_ID, title: "lecture.pdf", file_size: pdfBytes.length, storage_path: "u/lecture.pdf" }],
    quotes: [{ id: QUOTE_ID, credits: 7, document_id: DOC_ID, status: "confirmed", tier: "small", breakdown: { parts: [{ label: "أساس", credits: 7 }] } }],
    pdfBytes
  });
  const response = await run(quoteHandler, { method: "POST", body: { document_id: DOC_ID } }, double);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.already_paid, true);
  assert.equal(response.payload.quote.id, QUOTE_ID);
  assert.equal(double.state.inserts.length, 0, "no new quote may be created for a paid document");
});

test("confirm-pdf-quote debits the stored quote and refunds automatically when processing fails", async () => {
  const double = createWalletDouble({
    documents: [], // the lecture row is missing, so extraction cannot succeed
    quotes: [{ id: QUOTE_ID, credits: 12, document_id: DOC_ID, status: "pending", tier: "medium" }]
  });
  const response = await run(confirmHandler, { method: "POST", body: { quote_id: QUOTE_ID, credits: 1 } }, double);
  assert.equal(response.payload.debit_undefined, undefined);
  assert.ok([404, 502].includes(response.statusCode), "processing failure must not look successful");
  assert.equal(response.payload.refunded, true);
  assert.deepEqual(double.state.rpcs.map(x => x.name), ["wallet_confirm_quote"]);
  assert.equal(double.state.debits.at(-1).p_amount, 12, "the stored quote price is what gets charged");
  assert.equal(double.balance, 200, "the automatic refund must return the credits");
  assert.deepEqual(double.state.refunds.map(x => x.p_reference_id), [QUOTE_ID]);
  assert.equal(double.state.patches.some(patch => patch.table === "wallet_quotes" && patch.body.status === "failed"), true);

  const invalid = await run(confirmHandler, { method: "POST", body: { quote_id: "nope" } }, double);
  assert.equal(invalid.statusCode, 400);
});

test("recharge accepts only a server package id and stays pending until an admin approves it", async () => {
  const double = createWalletDouble();
  const response = await run(rechargeHandler, { method: "POST", body: { package_id: "starter", credits: 100000, price_egp: 1 } }, double);
  assert.equal(response.statusCode, 201);
  assert.equal(response.payload.request.credits, 100);
  assert.equal(response.payload.request.status, "pending");
  assert.deepEqual(Object.keys(double.state.rpcs[0].body).sort(), ["p_package_id", "p_user_id"]);

  const bogus = await run(rechargeHandler, { method: "POST", body: { package_id: "unlimited-credits" } }, double);
  assert.equal(bogus.statusCode, 400);
});

test("refund takes an operation id only, never an amount", async () => {
  const double = createWalletDouble();
  const response = await run(refundHandler, { method: "POST", body: { reference_id: "op-123456789", amount: 5000 } }, double);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(Object.keys(double.state.refunds[0]).sort(), ["p_reason", "p_reference_id", "p_user_id"]);

  const tooSmall = await run(refundHandler, { method: "POST", body: { reference_id: "x" } }, double);
  assert.equal(tooSmall.statusCode, 400);
});

test("admin pricing controls are gated, bounded and stored in the database", async () => {
  const studentDouble = createWalletDouble();
  const forbidden = await run(adminHandler, { method: "POST", body: { action: "get_config" }, user: studentDouble.user }, studentDouble);
  assert.equal(forbidden.statusCode, 403);

  const adminDouble = createWalletDouble({ user: ADMIN });
  const config = await run(adminHandler, { method: "POST", body: { action: "get_config" }, user: ADMIN }, adminDouble);
  assert.equal(config.statusCode, 200);
  assert.equal(config.payload.prices.ai_tutor.credits, 2);
  assert.equal(config.payload.pdf_pricing.max_credits, 35);

  const saved = await run(adminHandler, { method: "POST", body: { action: "set_prices", prices: { ai_exams: 15 } }, user: ADMIN }, adminDouble);
  assert.equal(saved.statusCode, 200);
  const patch = adminDouble.state.patches.find(entry => entry.table === "wallet_pricing_config");
  assert.equal(patch.body.credits, 15);

  const unknownFeature = await run(adminHandler, { method: "POST", body: { action: "set_prices", prices: { free_forever: 0 } }, user: ADMIN }, adminDouble);
  assert.equal(unknownFeature.statusCode, 400);
  const tooBig = await run(adminHandler, { method: "POST", body: { action: "set_prices", prices: { ai_exams: 5000 } }, user: ADMIN }, adminDouble);
  assert.equal(tooBig.statusCode, 400);
  const unknownPdfField = await run(adminHandler, { method: "POST", body: { action: "set_pdf_pricing", pdf_pricing: { base_credits: 3, free_credits: 99 } }, user: ADMIN }, adminDouble);
  assert.equal(unknownPdfField.statusCode, 400);

  const resolved = await run(adminHandler, {
    method: "POST",
    body: { action: "resolve_recharge", request_id: "33333333-3333-4333-8333-333333333333", approve: true },
    user: ADMIN
  }, adminDouble);
  assert.equal(resolved.statusCode, 200);
  assert.equal(adminDouble.state.rpcs.at(-1).name, "wallet_resolve_recharge_request");
});

test("exam generation is charged once per operation and refunded when the batch fails", async () => {
  const double = createWalletDouble({ balance: 200 });
  const operationId = "op-exam-00000001";
  let cloudflareCalls = 0;
  const response = jsonResponse();
  await withWalletEnv(double, async () => {
    cloudflareCalls++;
    return Response.json({ choices: [{ message: { content: "غير مكتمل", finish_reason: "stop" } }] });
  }, async () => examHandler({
    method: "POST", headers: { authorization: "Bearer test-jwt" },
    body: { text: "نص المحاضرة", count: 1, previousQuestions: [], operation_id: operationId }
  }, response));
  assert.equal(response.statusCode, 502, "an incomplete batch must fail");
  assert.ok(cloudflareCalls >= 1);
  assert.equal(double.state.debits.length, 1);
  assert.equal(double.state.debits[0].p_amount, 8, "ai_exams price comes from the database config");
  assert.equal(double.state.debits[0].p_feature_key, "ai_exams");
  assert.equal(double.state.debits[0].p_reference_id, operationId);
  assert.deepEqual(double.state.refunds.map(r => r.p_reference_id), [operationId]);
  assert.equal(double.balance, 200, "a failed exam generation must return the credits");
});

test("the question generator uses its own configurable price", async () => {
  const double = createWalletDouble({ balance: 200 });
  const response = jsonResponse();
  await withWalletEnv(double, async () => Response.json({ choices: [{ message: { content: "غير مكتمل", finish_reason: "stop" } }] }),
    async () => examHandler({
      method: "POST", headers: { authorization: "Bearer test-jwt" },
      body: { text: "نص المحاضرة", count: 1, previousQuestions: [], purpose: "question_generator", operation_id: "op-questions-1" }
    }, response));
  assert.equal(double.state.debits[0].p_feature_key, "question_generator");
  assert.equal(double.state.debits[0].p_amount, 5);
});

test("insufficient credits stop the AI feature before any model call", async () => {
  const double = createWalletDouble({ balance: 1 });
  const unexpected = [];
  const response = jsonResponse();
  await withWalletEnv(double, async url => {
    unexpected.push(url);
    return Response.json({ choices: [{ message: { content: "" } }] });
  }, async () => examHandler({
    method: "POST", headers: { authorization: "Bearer test-jwt" },
    body: { text: "نص المحاضرة", count: 1, previousQuestions: [], operation_id: "op-broke-000001" }
  }, response));
  assert.equal(response.statusCode, 402);
  assert.match(response.payload.error, /رصيدك لا يكفي/);
  assert.deepEqual(unexpected, [], "no AI work may run without enough credits");
  assert.deepEqual(double.state.refunds, []);
});

test("the wallet never lets the browser name a credit amount", async () => {
  const files = [
    "wallet.js", "wallet-client.js", "subjects.js",
    "lib/wallet-actions/summary.js", "lib/wallet-actions/prices.js", "lib/wallet-actions/quote-pdf.js",
    "lib/wallet-actions/confirm-pdf-quote.js", "lib/wallet-actions/recharge.js", "lib/wallet-actions/refund.js", "lib/wallet-actions/admin.js"
  ];
  for (const file of files) {
    assert.ok(existsSync(new URL("../" + file, import.meta.url)), "missing wallet file: " + file);
  }
  const browser = readFileSync(new URL("../wallet.js", import.meta.url), "utf8")
    + readFileSync(new URL("../wallet-client.js", import.meta.url), "utf8")
    + readFileSync(new URL("../subjects.js", import.meta.url), "utf8");
  assert.doesNotMatch(browser, /body:\s*\{[^}]*credits:/, "the browser must never post a credit amount");
  assert.doesNotMatch(browser, /NVIDIA_API_KEY/);
  const server = files.filter(file => file.startsWith("lib/")).map(file => readFileSync(new URL("../" + file, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(server, /body\.credits|body\.amount|req\.body\.credits/, "server code must not read client credit amounts");
});

test("the wallet page and its assets are precached with a bumped service worker", () => {
  const serviceWorker = readFileSync(new URL("../service-worker.js", import.meta.url), "utf8");
  assert.match(serviceWorker, /const CACHE_VERSION="studyhub-wallet-v83-offline"/);
  assert.match(serviceWorker, /\["wallet",\s*"wallet\.html"\]/);
  const precached = JSON.parse(serviceWorker.match(/const APP_FILES = (\[[\s\S]*?\]);/)[1]);
  for (const entry of ["./wallet.html", "./wallet.js?v=wallet-credits-20270101", "./wallet-client.js?v=wallet-credits-20270101"]) {
    assert.ok(precached.includes(entry), "not precached: " + entry);
  }
  const html = readFileSync(new URL("../wallet.html", import.meta.url), "utf8");
  for (const id of ["walletBalance", "walletDaily", "walletNext", "walletTransactions", "walletPackages", "walletSpending", "walletRequests"]) {
    assert.ok(html.includes('id="' + id + '"'), "missing wallet control: " + id);
  }
  for (const page of ["dashboard.html", "subjects.html", "quizzes.html", "ranking.html", "profile.html"]) {
    assert.match(readFileSync(new URL("../" + page, import.meta.url), "utf8"), /href="\.\/wallet"/, page + " must link to the wallet");
  }
});

test("database migration encodes the daily rules and server-only ledger", () => {
  const migration = readFileSync(new URL("../supabase/migrations/20270101000000_efham_credit_wallet.sql", import.meta.url), "utf8");
  assert.match(migration, /least\(100, 200 - v_wallet\.free_credits\)/, "daily reward must be 100 capped at a 200 free balance");
  assert.match(migration, /last_daily_reward_date is distinct from v_today/);
  assert.match(migration, /create unique index if not exists wallet_transactions_daily_unique[\s\S]*?where kind = 'daily_reward'/);
  assert.match(migration, /security definer/);
  assert.match(migration, /revoke all on function/);
  assert.match(migration, /grant execute on function[\s\S]*?to service_role/);
  const refundFix = readFileSync(new URL("../supabase/migrations/20270101010000_efham_wallet_refunded_debit.sql", import.meta.url), "utf8");
  assert.match(refundFix, /and kind = 'debit' and status = 'completed'/);
  assert.match(refundFix, /set status = 'refunded'/);
});

test("the tutor is charged from the database price and refunded when the model fails", async () => {
  const double = createWalletDouble({ balance: 200 });
  const response = streamResponse();
  await withWalletEnv(double, async () => Response.json({ error: "up" }, { status: 503 }),
    async () => studyHandler({
      method: "POST", headers: { authorization: "Bearer test-jwt" },
      body: { mode: "ask", text: "نص المحاضرة", question: "ما definition؟", operation_id: "op-tutor-0000001" }
    }, response));
  assert.equal(response.statusCode, 502, "an upstream failure is reported as a gateway error");
  assert.equal(double.state.debits[0].p_feature_key, "ai_tutor");
  assert.equal(double.state.debits[0].p_amount, 2);
  assert.deepEqual(double.state.refunds.map(r => r.p_reference_id), ["op-tutor-0000001"]);
  assert.equal(double.balance, 200, "a failed tutor answer must return the credits");
});

test("a completed tutor answer keeps exactly one deduction per operation id", async () => {
  const double = createWalletDouble({ balance: 200 });
  const sse = new Response('data: {"choices":[{"delta":{"content":"إجابة"}}]}\n\ndata: [DONE]\n\n', { headers: { "Content-Type": "text/event-stream" } });
  const first = streamResponse();
  await withWalletEnv(double, async () => sse, async () => studyHandler({
    method: "POST", headers: { authorization: "Bearer test-jwt" },
    body: { mode: "ask", text: "نص المحاضرة", question: "سؤال", operation_id: "op-tutor-0000002" }
  }, first));
  assert.ok(first.chunks.join("").includes("إجابة"));
  assert.deepEqual(double.state.refunds, []);
  assert.equal(double.balance, 198);
  // A retry with the same operation id (streamed twice, client resend, ...) must not charge twice.
  const second = streamResponse();
  await withWalletEnv(double, async () => new Response('data: {"choices":[{"delta":{"content":"إجابة"}}]}\n\ndata: [DONE]\n\n'),
    async () => studyHandler({
      method: "POST", headers: { authorization: "Bearer test-jwt" },
      body: { mode: "ask", text: "نص المحاضرة", question: "سؤال", operation_id: "op-tutor-0000002" }
    }, second));
  assert.equal(double.state.debits.length, 2, "the second call still attempts the charge");
  assert.equal(double.balance, 198, "but only one deduction is applied for one operation id");
});

test("summary modes use the configurable PDF summary price", async () => {
  const double = createWalletDouble({ balance: 200 });
  const response = streamResponse();
  await withWalletEnv(double, async () => new Response('data: {"choices":[{"delta":{"content":"ملخص"}}]}\n\ndata: [DONE]\n\n'),
    async () => studyHandler({
      method: "POST", headers: { authorization: "Bearer test-jwt" },
      body: { mode: "summary-final", text: "نص المحاضرة", operation_id: "op-summary-00001" }
    }, response));
  assert.equal(double.state.debits[0].p_feature_key, "pdf_summaries");
  assert.equal(double.state.debits[0].p_amount, 6);
});

test("public price list documents the daily allowance and free cap", async () => {
  const double = createWalletDouble();
  const response = await run(pricesHandler, {}, double);
  assert.equal(response.statusCode, 200);
  assert.equal(response.payload.daily_allowance, 100);
  assert.equal(response.payload.free_credit_cap, 200);
  assert.equal(response.payload.prices.question_generator.credits, 5);
  assert.equal(response.payload.pdf_pricing.max_credits, 35);
});

test("continuation batches of the same exam are not charged again", async () => {
  const double = createWalletDouble({ balance: 200 });
  const response = jsonResponse();
  const previous = Array.from({ length: 6 }, (_, index) => "سؤال سابق " + index);
  await withWalletEnv(double, async () => Response.json({
    choices: [{
      message: { content: JSON.stringify({ questions: [{ question: "سؤال جديد", options: ["أ", "ب", "ج", "د"], correct_index: 0, explanation: "شرح", visual: "أ -> ب" }] }) },
      finish_reason: "stop"
    }]
  }), async () => examHandler({
    method: "POST", headers: { authorization: "Bearer test-jwt" },
    body: { text: "نص المحاضرة", count: 1, previousQuestions: previous }
  }, response));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(double.state.debits, [], "a later batch of an already paid exam must not deduct credits");
  assert.equal(double.balance, 200);
});

test("the wallet runs behind one router so the host's function budget stays intact", async () => {
  assert.ok(existsSync(new URL("../api/wallet/[...action].js", import.meta.url)));
  assert.equal(readdirSync(new URL("../api/wallet", import.meta.url)).length, 1);
  const router = require("../api/wallet/[...action].js");
  const double = createWalletDouble();
  const missing = await run(router, { method: "GET", body: undefined, headers: { authorization: "Bearer test-jwt" } }, double);
  assert.equal(missing.statusCode, 404, "an unknown action must not reach the ledger");
  const wrongMethod = jsonResponse();
  process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role";
  const previousFetch = globalThis.fetch;
  globalThis.fetch = double.fetchImpl;
  await router({ method: "POST", headers: { authorization: "Bearer test-jwt" }, query: { action: ["summary"] }, body: "" }, wrongMethod);
  globalThis.fetch = previousFetch;
  assert.equal(wrongMethod.statusCode, 405);

  const summary = jsonResponse();
  const previousFetch2 = globalThis.fetch;
  globalThis.fetch = double.fetchImpl;
  await router({ method: "GET", headers: { authorization: "Bearer test-jwt" }, query: { action: ["summary"] } }, summary);
  globalThis.fetch = previousFetch2;
  assert.equal(summary.statusCode, 200);
  assert.equal(summary.payload.wallet.free_credit_cap, 200);

  const browser = readFileSync(new URL("../wallet-client.js", import.meta.url), "utf8");
  assert.match(browser, /\/api\/wallet\//, "the browser client must call the wallet router");
});
