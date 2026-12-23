import { env, pipeline, TextStreamer } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/+esm";

const MODEL_ID = "onnx-community/Qwen2.5-0.5B-Instruct";
const LEGACY_MODEL_IDS = new Set([
  "Qwen2.5-1.5B-Instruct-q4f32_1-MLC",
  "Qwen2.5-0.5B-Instruct-q4f32_1-MLC",
  MODEL_ID
]);

let generator = null;
let activeModel = null;
let busy = false;

env.useBrowserCache = true;

function sendProgress(id, info) {
  const status = info?.status || "";
  const file = info?.file || "AI model";
  const progress = Number.isFinite(info?.progress) ? info.progress / 100 : null;
  const text = status === "progress"
    ? `Downloading ${file}…`
    : status === "done"
      ? `Loaded ${file}`
      : status === "initiate"
        ? `Preparing ${file}…`
        : status === "ready"
          ? "Preparing CPU inference…"
          : "Loading the local AI model…";

  self.postMessage({ id, type: "progress", text, progress });
}

async function releaseGenerator() {
  const previous = generator;
  generator = null;
  activeModel = null;
  if (previous && typeof previous.dispose === "function") {
    await previous.dispose();
  }
}

self.onmessage = async (event) => {
  const { id, type, model, messages } = event.data || {};

  if (busy) {
    self.postMessage({ id, type: "error", errorCode: "MODEL_BUSY", error: "The AI is currently processing a request." });
    return;
  }

  busy = true;
  try {
    if (type === "load") {
      if (!LEGACY_MODEL_IDS.has(model)) {
        throw new Error("Unsupported model selected. Neo uses Qwen2.5 0.5B on CPU.");
      }

      if (generator && activeModel === model) {
        self.postMessage({ id, type: "ready", model });
        return;
      }

      await releaseGenerator();
      self.postMessage({ id, type: "progress", text: "Preparing CPU model download…", progress: 0 });

      generator = await pipeline("text-generation", MODEL_ID, {
        device: "wasm",
        dtype: "q4",
        progress_callback: (info) => sendProgress(id, info)
      });

      activeModel = model;
      self.postMessage({ id, type: "ready", model });
      return;
    }

    if (type === "chat") {
      if (!generator) throw new Error("Load Neo's local AI model before sending a message.");
      if (!Array.isArray(messages) || messages.length === 0) {
        throw new Error("The conversation is empty.");
      }

      let answer = "";
      const streamer = new TextStreamer(generator.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (text) => {
          if (!text) return;
          answer += text;
          self.postMessage({ id, type: "token", token: text });
        }
      });

      const result = await generator(messages, {
        max_new_tokens: 128,
        do_sample: false,
        streamer
      });

      if (!answer) {
        const generated = result?.[0]?.generated_text;
        const finalMessage = Array.isArray(generated) ? generated.at(-1) : null;
        answer = typeof finalMessage?.content === "string"
          ? finalMessage.content
          : typeof generated === "string"
            ? generated
            : "";
      }

      self.postMessage({ id, type: "done", answer });
      return;
    }

    if (type === "summarize") {
      if (!generator) throw new Error("Load the local model before summarizing a PDF.");
      const sourceText = String(event.data?.text || "").trim();
      if (!sourceText) throw new Error("The PDF contains no extractable text.");
      const chunks = [];
      const chunkSize = 2200;
      for (let offset = 0; offset < sourceText.length; offset += chunkSize) chunks.push(sourceText.slice(offset, offset + chunkSize));
      const summaries = [];
      for (let index = 0; index < chunks.length; index++) {
        self.postMessage({ id, type: "progress", text: "تلخيص الجزء " + (index + 1) + " من " + chunks.length + " محليًا...", progress: index / (chunks.length + 1) });
        const result = await generator([
          { role: "system", content: "You are an accurate study-note summarizer. Preserve key facts, definitions, dates, formulas, and examples. Do not invent information. Reply in the same language as the source." },
          { role: "user", content: "Summarize this section into clear, concise study notes.\n\n" + chunks[index] }
        ], { max_new_tokens: 180, do_sample: false });
        const generated = result?.[0]?.generated_text;
        const finalMessage = Array.isArray(generated) ? generated.at(-1) : null;
        const summary = typeof finalMessage?.content === "string" ? finalMessage.content : "";
        if (summary.trim()) summaries.push(summary.trim());
      }
      self.postMessage({ id, type: "progress", text: "إنشاء الملخص النهائي محليًا...", progress: chunks.length / (chunks.length + 1) });
      const finalResult = await generator([
        { role: "system", content: "You are an educational assistant. Combine the supplied section notes into one coherent, well-structured study summary. Preserve important facts and do not add unsupported claims. Use the same language as the notes." },
        { role: "user", content: summaries.join("\n\n").slice(0, 9000) }
      ], { max_new_tokens: 320, do_sample: false });
      const finalGenerated = finalResult?.[0]?.generated_text;
      const finalMessage = Array.isArray(finalGenerated) ? finalGenerated.at(-1) : null;
      const answer = typeof finalMessage?.content === "string" ? finalMessage.content.trim() : "";
      self.postMessage({ id, type: "done", answer });
      return;
    }

    if (type === "unload") {
      await releaseGenerator();
      self.postMessage({ id, type: "unloaded" });
      return;
    }

    throw new Error("Unknown AI worker request.");
  } catch (error) {
    if (type === "load" || type === "chat" || type === "unload") {
      try {
        await releaseGenerator();
      } catch (disposeError) {
        console.error("Could not release the Transformers.js pipeline:", disposeError);
      }
    }
    self.postMessage({ id, type: "error", errorCode: type === "load" ? "MODEL_INITIALIZATION_FAILED" : "GENERATION_FAILED", error: error?.message || "Local CPU AI failed." });
  } finally {
    busy = false;
  }
};
