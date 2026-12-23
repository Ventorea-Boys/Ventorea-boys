import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const [support, aiWorker, pdfWorker, subjects, serviceWorker, privacy] = await Promise.all([
  read("support.js"),
  read("ai-worker.js"),
  read("pdf-worker.js"),
  read("subjects.js"),
  read("service-worker.js"),
  read("privacy.html")
]);

test("browser scripts parse as JavaScript", () => {
  for (const [name, source] of [["support.js", support], ["subjects.js", subjects], ["service-worker.js", serviceWorker]]) {
    assert.doesNotThrow(() => new vm.Script(source, { filename: name }));
  }
  for (const [name, source] of [["ai-worker.js", aiWorker], ["pdf-worker.js", pdfWorker]]) {
    const withoutImports = source.replace(/^import .*;\s*/gm, "");
    assert.doesNotThrow(() => new vm.Script(withoutImports, { filename: name }));
  }
});

test("PDF text extraction runs in a dedicated browser worker with PDF.js", () => {
  assert.match(subjects, /extractPdfTextLocally/);
  assert.match(subjects, /new Worker\(new URL\("\.\/pdf-worker\.js"/);
  assert.match(pdfWorker, /pdfjs-dist@4\.10\.38/);
  assert.match(pdfWorker, /getTextContent\(\)/);
});

test("PDF summaries use the shared local CPU model and no summarization API", () => {
  assert.match(subjects, /EfhamLocalAI\.summarize/);
  assert.doesNotMatch(subjects, /\/api\/summarize-pdf/);
  assert.match(support, /summarize: async/);
  assert.match(support, /workerRequest\("summarize"/);
  assert.match(aiWorker, /type === "summarize"/);
  assert.match(aiWorker, /device:\s*"wasm"/);
  assert.match(aiWorker, /dtype:\s*"q4"/);
  assert.match(aiWorker, /chunkSize = 2200/);
});

test("PDF selection keeps the newly selected file available for local processing", () => {
  assert.match(subjects, /selectedLocalFile=file/);
  assert.match(subjects, /new File\(\[pdfBlob\]/);
  assert.match(subjects, /createSignedUrl/);
});

test("service worker caches the local PDF worker and pinned PDF.js runtime", () => {
  assert.match(serviceWorker, /studyhub-v39/);
  assert.match(serviceWorker, /\.\/pdf-worker\.js/);
  assert.match(serviceWorker, /pdfjs-dist@4\.10\.38/);
});

test("privacy policy explains local PDF inference and cloud file storage", () => {
  assert.match(privacy, /محليًا داخل متصفحك/);
  assert.match(privacy, /لا يُرسل محتوى PDF إلى Gemini أو Groq/);
});
