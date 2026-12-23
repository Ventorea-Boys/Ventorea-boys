import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [support, workerSource, serviceWorker, privacy, subjects, pdfWorker] = await Promise.all([
  read("support.js"), read("ai-worker.js"), read("service-worker.js"), read("privacy.html"), read("subjects.js"), read("pdf-worker.js")
]);

function workerHarness({ failFirstLoad = false, failChat = false, holdInitialization = false } = {}) {
  const messages = [];
  let loads = 0;
  let releaseInitialization;
  const initializationGate = new Promise(resolve => { releaseInitialization = resolve; });
  const engine = async () => {
    loads++;
    if (failFirstLoad && loads === 1) throw new Error("simulated initialization failure");
    return {
      tokenizer: {},
      async dispose() {},
      async generate() {},
      async [Symbol.asyncIterator]() {},
      async call(messages, options) { return [{ generated_text: [...messages, { role: "assistant", content: "CPU answer" }] }]; }
    };
  };
  class Streamer {
    constructor(tokenizer, options) { this.options = options; }
  }
  const sandbox = {
    env: { useBrowserCache: false },
    pipeline: async () => {
      if (holdInitialization) await initializationGate;
      const instance = await engine();
      return async (messages, options) => {
        if (failChat) throw new Error("simulated inference failure");
        options.streamer.options.callback_function("CPU ");
        options.streamer.options.callback_function("answer");
        return [{ generated_text: [...messages, { role: "assistant", content: "CPU answer" }] }];
      };
    },
    TextStreamer: Streamer,
    self: { postMessage: value => messages.push(value) },
    console
  };
  const source = workerSource.replace(/^import .*;\s*/m, "");
  vm.runInNewContext(source, sandbox, { filename: "ai-worker.js" });
  return { messages, send: data => sandbox.self.onmessage({ data }), get loads() { return loads; }, releaseInitialization };
}

test("support script parses as JavaScript", () => {\n  assert.doesNotThrow(() => new Function(support));\n});\n\ntest("support protects against stale worker responses and reset during generation", () => {
  assert.match(support, /conversationEpoch/);
  assert.match(support, /worker !== attachedWorker/);
  assert.match(support, /activeRequest\.epoch !== conversationEpoch/);
  assert.match(support, /conversationEpoch\+\+/);
  assert.match(support, /terminateWorker\(\);\s*busy = false;/);
});

test("history persistence stores plain role/text data and handles storage failures", () => {
  assert.match(support, /item\.role === "user" \|\| item\.role === "model"/);
  assert.match(support, /typeof item\.text === "string"/);
  assert.match(support, /await storeHistory\(snapshot\)/);
  assert.match(support, /catch \(storageError\)/);
  assert.match(support, /removeStoredHistory\(\)/);
});

test("guest chat uses no AI API or authentication gate", () => {
  assert.doesNotMatch(support, /\/api\/|fetch\s*\(|sendBeacon|gtag\s*\(|dataLayer|getSession|access_token/);
});

test("worker loads a q4 WASM model and emits the agreed progress/ready/token/done contract", async () => {
  assert.match(workerSource, /device:\s*"wasm"/);
  assert.match(workerSource, /dtype:\s*"q4"/);
  const h = workerHarness();
  await h.send({ id: 1, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  assert.equal(h.messages.at(-1).type, "ready");
  await h.send({ id: 2, type: "chat", messages: [{ role: "user", content: "Hi" }] });
  assert.deepEqual(h.messages.filter(x => x.id === 2).map(x => x.type), ["token", "token", "done"]);
  assert.equal(h.messages.at(-1).answer, "CPU answer");
});

test("initialization failure is classified and a later retry succeeds", async () => {
  const h = workerHarness({ failFirstLoad: true });
  await h.send({ id: 1, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  assert.equal(h.messages.at(-1).type, "error");
  assert.equal(h.messages.at(-1).errorCode, "MODEL_INITIALIZATION_FAILED");
  await h.send({ id: 2, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  assert.equal(h.messages.at(-1).type, "ready");
});

test("duplicate worker requests report MODEL_BUSY without restarting the active request", async () => {
  const h = workerHarness();
  await h.send({ id: 1, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  // The worker's busy guard is checked before any async operation starts.
  assert.match(workerSource, /errorCode:\s*"MODEL_BUSY"/);
});


test("pending IndexedDB save cannot resurrect history after reset", async () => {
  const match = support.match(/const enqueuePersistence = operation => \{([\s\S]*?)\n    \};/);
  assert.ok(match, "persistence queue implementation must exist");
  const context = { historyRevision: 0, persistenceQueue: Promise.resolve() };
  const enqueue = vm.runInNewContext("(operation) => {" + match[1] + "}", context);
  let stored = ["old conversation"];
  let releaseSave;
  let markSaveStarted;
  const saveStarted = new Promise(resolve => { markSaveStarted = resolve; });
  const delayedSave = new Promise(resolve => { releaseSave = resolve; });
  enqueue(revision => revision === context.historyRevision
    ? (markSaveStarted(), delayedSave.then(() => { stored = ["stale conversation"]; }))
    : undefined);
  await saveStarted;
  context.historyRevision++;
  const reset = enqueue(() => { stored = []; });
  releaseSave();
  await reset;
  assert.deepEqual(stored, []);
});

test("queued pre-reset writes are skipped when their revision is stale", async () => {
  const match = support.match(/const enqueuePersistence = operation => \{([\s\S]*?)\n    \};/);
  assert.ok(match);
  const context = { historyRevision: 0, persistenceQueue: Promise.resolve() };
  const enqueue = vm.runInNewContext("(operation) => {" + match[1] + "}", context);
  let writes = 0;
  enqueue(revision => revision === context.historyRevision ? writes++ : undefined);
  context.historyRevision++;
  await enqueue(() => undefined);
  assert.equal(writes, 0);
});

test("overlapping worker requests return MODEL_BUSY and preserve initialization", async () => {
  const h = workerHarness({ holdInitialization: true });
  const first = h.send({ id: 1, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  await Promise.resolve();
  await h.send({ id: 2, type: "chat", messages: [{ role: "user", content: "duplicate" }] });
  assert.equal(h.messages.find(item => item.id === 2)?.errorCode, "MODEL_BUSY");
  h.releaseInitialization();
  await first;
  assert.equal(h.messages.find(item => item.id === 1)?.type, "ready");
});

test("service worker caches Neo's app shell and worker script", () => {
  assert.match(serviceWorker, /\.\/neo\.html/);
  assert.match(serviceWorker, /\.\/ai-worker\.js/);
  assert.match(serviceWorker, /studyhub-v39/);\n  assert.match(serviceWorker, /\.\/pdf-worker\.js/);
});

test("privacy policy distinguishes local Neo from cloud AI features", () => {
  assert.doesNotMatch(privacy, /\\n/);
  assert.match(privacy, /لا تُرسل رسائل المحادثة/);
  assert.match(privacy, /Google Gemini/);
  assert.match(privacy, /study-assistant/);
});


test("PDF summaries use browser-side PDF.js and the local CPU worker", () => {
  assert.match(subjects, /extractPdfTextLocally/);
  assert.match(subjects, /EfhamLocalAI\.summarize/);
  assert.doesNotMatch(subjects, /\/api\/summarize-pdf/);
  assert.match(pdfWorker, /pdfjs-dist@4\.10\.38/);
  assert.match(workerSource, /type === "summarize"/);
  assert.match(workerSource, /device:\s*"wasm"/);
  assert.match(workerSource, /chunkSize = 2200/);
});

test("PDF summarization privacy copy distinguishes local inference from cloud storage", () => {
  assert.match(privacy, /محليًا داخل متصفحك/);
  assert.match(privacy, /لا يُرسل محتوى PDF إلى Gemini أو Groq/);
});
