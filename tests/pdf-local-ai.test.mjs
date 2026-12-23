import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [subjects, worker, serviceWorker, privacy] = await Promise.all([
  read("subjects.js"),
  read("pdf-ai-worker.js"),
  read("service-worker.js"),
  read("privacy.html")
]);

test("page and service worker scripts parse", () => {
  for (const [name, source] of [["subjects.js", subjects], ["service-worker.js", serviceWorker]]) {
    assert.doesNotThrow(() => new vm.Script(source, { filename: name }));
  }
  assert.doesNotThrow(() => new vm.Script(worker.replace(/^import .*;\\s*/gm, ""), { filename: "pdf-ai-worker.js" }));
});

test("PDF summary runs through a dedicated local worker, not the Vercel AI endpoint", () => {
  assert.match(subjects, /pdf-ai-worker\\.js/);
  assert.match(subjects, /summarizePdfLocally/);
  assert.match(subjects, /pdfModelSelect/);
  assert.match(subjects, /efham-pdf-model/);
  assert.match(subjects, /modelId:localStorage/);
  assert.doesNotMatch(subjects, /\\/api\\/summarize-pdf/);
  assert.match(worker, /device:\\s*"wasm"/);
  assert.match(worker, /"qwen-3b":\\s*\\{ id: "opalitestudios\\/Qwen2\\.5-3B-Instruct-ONNX", dtype: "q4f16"/);
  assert.match(worker, /"qwen-0\\.5b":\\s*\\{ id: "onnx-community\\/Qwen2\\.5-0\\.5B-Instruct", dtype: "q4"/);
  assert.match(worker, /جارٍ تحميل نموذج/);
  assert.match(worker, /model\\.label/);
  assert.doesNotMatch(worker, /نحو 2\\.2 جيجابايت/);
});

test("PDF extraction happens in browser with PDF.js and chunked local inference", () => {
  assert.match(worker, /pdfjs-dist@4\\.10\\.38/);
  assert.match(worker, /getTextContent\\(\\)/);
  assert.match(worker, /chunkSize = 1800/);
  assert.match(worker, /model\\(\\[/);
});

test("service worker caches the PDF worker and pinned browser runtimes", () => {
  assert.match(serviceWorker, /studyhub-v33/);
  assert.match(serviceWorker, /pdf-ai-worker\\.js/);
  assert.match(serviceWorker, /pdfjs-dist@4\\.10\\.38/);
  assert.match(serviceWorker, /transformers@3\\.7\\.2/);
});

test("privacy policy distinguishes local AI inference from Supabase file storage", () => {
  assert.match(privacy, /معالجة ملفات PDF/);
  assert.match(privacy, /لا يُرسل محتوى الملف إلى Gemini أو Groq/);
});
