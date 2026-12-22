import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [support, workerSource, serviceWorker, privacy] = await Promise.all([
  read("support.js"),
  read("ai-worker.js"),
  read("service-worker.js"),
  read("privacy.html")
]);

function createWorkerHarness({ createEngine } = {}) {
  const messages = [];
  const engines = [];
  const factory = createEngine || (async model => {
    const engine = {
      model,
      unloadCalls: 0,
      async unload() { this.unloadCalls++; },
      chat: {
        completions: {
          async create() {
            return (async function* () {
              yield { choices: [{ delta: { content: "Local " } }] };
              yield { choices: [{ delta: { content: "answer." } }] };
            })();
          }
        }
      }
    };
    engines.push(engine);
    return engine;
  });
  const sandbox = {
    __webllm: { CreateMLCEngine: factory },
    self: { postMessage: message => messages.push(message) },
    console
  };
  const source = workerSource.replace(
    /^import \{ CreateMLCEngine \} from .+;\s*/m,
    "const { CreateMLCEngine } = globalThis.__webllm;\n"
  );
  vm.runInNewContext(source, sandbox, { filename: "ai-worker.js" });
  return {
    engines,
    messages,
    send: data => sandbox.self.onmessage({ data })
  };
}

test("support chat does not call an AI server or analytics", () => {
  assert.doesNotMatch(support, /\/api\/|fetch\s*\(|sendBeacon|gtag\s*\(|dataLayer/);
  assert.doesNotMatch(workerSource, /fetch\s*\(|sendBeacon|gtag\s*\(|dataLayer/);
});

test("support chat is available to guests without authentication", () => {
  assert.doesNotMatch(support, /getSession|access_token|LoginRequired|سجّل دخولك أولًا/);
  assert.doesNotMatch(support, /SUPABASE_URL|SUPABASE_KEY/);
});

test("both supported Qwen models stream responses from the local worker", () => {
  assert.match(support, /Qwen2\.5-1\.5B-Instruct-q4f32_1-MLC/);
  assert.match(support, /Qwen2\.5-0\.5B-Instruct-q4f32_1-MLC/);
  assert.match(workerSource, /stream:\s*true/);
  assert.match(workerSource, /for await \(const chunk of stream\)/);
});

test("conversation reset clears turns and the selected lesson can provide local context", () => {
  assert.match(support, /history = \[\]/);
  assert.match(support, /resetButton\.addEventListener/);
  assert.match(support, /EfhamStudyContext/);
  assert.match(support, /workerRequest\("unload"/);
  assert.match(support, /addEventListener\("pagehide"/);
});

test("service worker caches the local AI worker", () => {
  assert.match(serviceWorker, /\.\/ai-worker\.js/);
  assert.match(serviceWorker, /studyhub-v36/);
});

test("privacy policy separates local chat from cloud AI features and contains real HTML line breaks", () => {
  assert.doesNotMatch(privacy, /\\n/);
  assert.match(privacy, /لا تُرسل رسائل المحادثة/);
  assert.match(privacy, /Google Gemini/);
  assert.match(privacy, /study-assistant/);
});

test("model switching unloads the old engine; chat streams and explicit unload releases the current engine", async () => {
  const harness = createWorkerHarness();
  await harness.send({ id: 1, type: "load", model: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC" });
  assert.equal(harness.messages.at(-1).type, "ready");
  await harness.send({ id: 2, type: "load", model: "Qwen2.5-0.5B-Instruct-q4f32_1-MLC" });
  assert.equal(harness.engines[0].unloadCalls, 1);
  assert.equal(harness.messages.at(-1).model, "Qwen2.5-0.5B-Instruct-q4f32_1-MLC");

  await harness.send({ id: 3, type: "chat", messages: [] });
  assert.deepEqual(
    harness.messages.filter(message => message.id === 3).map(message => message.type),
    ["token", "token", "done"]
  );
  assert.equal(harness.messages.find(message => message.id === 3 && message.type === "done").answer, "Local answer.");

  await harness.send({ id: 4, type: "unload" });
  assert.equal(harness.engines[1].unloadCalls, 1);
  assert.equal(harness.messages.at(-1).type, "unloaded");
});

test("worker reports load failures and accepts a later retry", async () => {
  let shouldFail = true;
  const harness = createWorkerHarness({
    async createEngine(model) {
      if (shouldFail) throw new Error("model download failed");
      return {
        model,
        async unload() {},
        chat: { completions: { async create() { return (async function* () {})(); } } }
      };
    }
  });

  await harness.send({ id: 1, type: "load", model: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC" });
  assert.equal(harness.messages.at(-1).type, "error");
  assert.match(harness.messages.at(-1).error, /download failed/);

  shouldFail = false;
  await harness.send({ id: 2, type: "load", model: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC" });
  assert.equal(harness.messages.at(-1).type, "ready");
});

test("worker rejects duplicate generation and unloads the model after an inference error", async () => {
  let releaseGeneration;
  const generationPaused = new Promise(resolve => { releaseGeneration = resolve; });
  let createdEngine;
  const harness = createWorkerHarness({
    async createEngine(model) {
      createdEngine = {
        model,
        unloadCalls: 0,
        async unload() { this.unloadCalls++; },
        chat: {
          completions: {
            async create() {
              await generationPaused;
              return (async function* () { throw new Error("GPU device lost"); })();
            }
          }
        }
      };
      return createdEngine;
    }
  });
  await harness.send({ id: 1, type: "load", model: "Qwen2.5-1.5B-Instruct-q4f32_1-MLC" });

  const firstRequest = harness.send({ id: 2, type: "chat", messages: [] });
  await harness.send({ id: 3, type: "chat", messages: [] });
  assert.equal(harness.messages.find(message => message.id === 3)?.type, "error");

  releaseGeneration();
  await firstRequest;
  assert.equal(createdEngine.unloadCalls, 1);
  assert.equal(harness.messages.find(message => message.id === 2)?.type, "error");
});
