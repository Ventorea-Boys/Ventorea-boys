import { env, pipeline } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/+esm";
import * as pdfjsLib from "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs";

const MODELS = {
  "qwen-0.5b": { id: "onnx-community/Qwen2.5-0.5B-Instruct", dtype: "q4", device: "wasm", label: "Qwen 0.5B" },
  "qwen-3b": { id: "opalitestudios/Qwen2.5-3B-Instruct-ONNX", dtype: "q4f16", device: "webgpu", label: "Qwen 3B" }
};
env.useBrowserCache = true;
pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
let generator = null;
let busy = false;

async function getGenerator(id, selectedModel) {
  if (generator) return generator;
  const model = MODELS[selectedModel] || MODELS["qwen-0.5b"];
  self.postMessage({ id, type: "progress", text: "جارٍ تحميل نموذج " + model.label + " محليًا. التحميل الأول يحتاج إنترنت ووقتًا، والنموذج الأكبر يحتاج ذاكرة أكثر..." });
  if (model.device === "webgpu") {
    if (!navigator.gpu) throw new Error("نموذج Qwen 3B يحتاج WebGPU. متصفحك لا يوفر WebGPU حاليًا. اختر Qwen 0.5B للتشغيل على المعالج.");
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error("لم يتم العثور على محول WebGPU متاح. اختر Qwen 0.5B للتشغيل على المعالج.");
    self.postMessage({ id, type: "progress", text: "اكتمل تنزيل ملفات Qwen 3B. جارٍ تجهيز النموذج على معالج الرسوميات..." });
  }
  generator = await pipeline("text-generation", model.id, {
    device: model.device,
    dtype: model.dtype,
    progress_callback: info => {
      const file = info?.file || "model";
      const percent = Number.isFinite(info?.progress) ? Math.round(info.progress) : null;
      const progressText = percent === null ? "تنزيل " + file + "..." : "تنزيل " + file + ": " + percent + "%";
      self.postMessage({ id, type: "progress", text: percent >= 100 ? "اكتمل تنزيل " + file + ". جارٍ تجهيز النموذج..." : progressText });
    }
  });
  return generator;
}

async function extractText(file, id) {
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("لم يتم اختيار ملف PDF.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pages = [];
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const pageText = content.items.map(item => typeof item.str === "string" ? item.str : "").filter(Boolean).join(" ");
    if (pageText.trim()) pages.push(pageText);
    self.postMessage({ id, type: "progress", text: "استخراج نص الصفحة " + pageNumber + " من " + pdf.numPages + "..." });
  }
  await pdf.destroy();
  return pages.join("\n\n").trim();
}

async function summarize(text, language, id, selectedModel) {
  const model = await getGenerator(id, selectedModel);
  const chunks = [];
  const chunkSize = 1800;
  for (let offset = 0; offset < text.length; offset += chunkSize) chunks.push(text.slice(offset, offset + chunkSize));
  const notes = [];
  for (let index = 0; index < chunks.length; index++) {
    self.postMessage({ id, type: "progress", text: "تلخيص الجزء " + (index + 1) + " من " + chunks.length + " محليًا..." });
    const result = await model([
      { role: "system", content: "You are an accurate study assistant. Summarize the supplied PDF section in " + language + ". Preserve key facts, definitions, formulas, dates, and examples. Do not invent information." },
      { role: "user", content: "Create concise, useful study notes from this section:\n\n" + chunks[index] }
    ], { max_new_tokens: 180, do_sample: false });
    const generated = result?.[0]?.generated_text;
    const finalMessage = Array.isArray(generated) ? generated.at(-1) : null;
    const note = typeof finalMessage?.content === "string" ? finalMessage.content.trim() : "";
    if (note) notes.push(note);
  }
  while (notes.length > 4) {
    const reduced = [];
    for (let offset = 0; offset < notes.length; offset += 4) {
      self.postMessage({ id, type: "progress", text: "دمج ملاحظات الأقسام محليًا..." });
      const group = notes.slice(offset, offset + 4);
      const result = await model([
        { role: "system", content: "Condense these study notes into a shorter but complete set of notes in " + language + ". Keep every important fact and do not invent details." },
        { role: "user", content: group.join("\n\n") }
      ], { max_new_tokens: 220, do_sample: false });
      const generated = result?.[0]?.generated_text;
      const finalMessage = Array.isArray(generated) ? generated.at(-1) : null;
      const note = typeof finalMessage?.content === "string" ? finalMessage.content.trim() : "";
      if (note) reduced.push(note);
    }
    if (!reduced.length) throw new Error("تعذر دمج أجزاء الملخص المحلي.");
    notes.splice(0, notes.length, ...reduced);
  }
  self.postMessage({ id, type: "progress", text: "إنشاء الملخص النهائي محليًا..." });
  const finalResult = await model([
    { role: "system", content: "Combine these section notes into one clear, structured study summary in " + language + ". Preserve important details and do not add unsupported claims." },
    { role: "user", content: notes.join("\n\n") }
  ], { max_new_tokens: 320, do_sample: false });
  const generated = finalResult?.[0]?.generated_text;
  const finalMessage = Array.isArray(generated) ? generated.at(-1) : null;
  return typeof finalMessage?.content === "string" ? finalMessage.content.trim() : "";
}

self.onmessage = async event => {
  const { id, type, file, language, modelId } = event.data || {};
  if (busy) {
    self.postMessage({ id, type: "error", error: "هناك عملية تلخيص أخرى قيد التنفيذ." });
    return;
  }
  if (type !== "summarize") return;
  busy = true;
  try {
    self.postMessage({ id, type: "progress", text: "جارٍ قراءة ملف PDF على جهازك..." });
    const text = await extractText(file, id);
    if (!text) throw new Error("لم يتم العثور على نص قابل للاستخراج. الملفات الممسوحة ضوئيًا تحتاج OCR، وهو غير مدعوم حاليًا.");
    const summary = await summarize(text, language || "Arabic", id, modelId);
    if (!summary) throw new Error("لم ينتج النموذج ملخصًا. حاول مرة أخرى.");
    self.postMessage({ id, type: "done", summary });
  } catch (error) {
    self.postMessage({ id, type: "error", error: error?.message || "Local PDF summarization failed." });
  } finally {
    busy = false;
  }
};
