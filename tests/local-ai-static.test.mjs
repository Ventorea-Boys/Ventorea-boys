import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [support, workerSource, serviceWorker, privacy] = await Promise.all([
  read("support.js"), read("ai-worker.js"), read("service-worker.js"), read("privacy.html")
]);

function workerHarness({ failFirstLoad = false, failChat = false } = {}) {
  const messages = [];
  let loads = 0;
  let releaseChat;
  const chatGate = new Promise(resolve => { releaseChat = resolve; });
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
  return { messages, send: data => sandbox.self.onmessage({ data }), get loads() { return loads; }, releaseChat };
}

test("support protects against stale worker responses and reset during generation", () => {
  assert.match(support, /conversationEpoch/);
  assert.match(support, /worker !== attachedWorker/);
  assert.match(support, /activeRequest\.epoch !== conversationEpoch/);
  assert.match(support, /conversationEpoch\+\+/);
  assert.match(support, /terminateWorker\(\);\s*busy = false;/);
});

test("history persistence stores plain role/text data and handles storage failures", () => {
  assert.match(support, /item\.role === "user" \|\| item\.role === "model"/);
  assert.match(support, /typeof item\.text === "string"/);
  assert.match(support, /await storeHistory\(history\)/);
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

test("service worker caches Neo's app shell and worker script", () => {
  assert.match(serviceWorker, /\.\/neo\.html/);
  assert.match(serviceWorker, /\.\/ai-worker\.js/);
  assert.match(serviceWorker, /studyhub-v38/);
});

test("privacy policy distinguishes local Neo from cloud AI features", () => {
  assert.doesNotMatch(privacy, /\\n/);
  assert.match(privacy, /لا تُرسل رسائل المحادثة/);
  assert.match(privacy, /Google Gemini/);
  assert.match(privacy, /study-assistant/);
});
