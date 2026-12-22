import { CreateMLCEngine } from "https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/+esm";

let engine = null;
let activeModel = null;
let busy = false;

const MODELS = {
  "Qwen2.5-1.5B-Instruct-q4f32_1-MLC": "Qwen2.5 1.5B Instruct",
  "Qwen2.5-0.5B-Instruct-q4f32_1-MLC": "Qwen2.5 0.5B Instruct"
};

self.onmessage = async (event) => {
  const { id, type, model, messages } = event.data || {};
  try {
    if (type === "load") {
      if (!MODELS[model]) throw new Error("Unsupported model selected.");
      if (busy) throw new Error("The AI is currently processing a request.");
      if (engine && activeModel === model) {
        self.postMessage({ id, type: "ready", model });
        return;
      }
      engine = null;
      activeModel = null;
      self.postMessage({ id, type: "progress", text: "Starting model download…" });
      engine = await CreateMLCEngine(model, {
        initProgressCallback: (progress) => {
          self.postMessage({
            id,
            type: "progress",
            text: progress?.text || "Loading AI model…",
            progress: Number.isFinite(progress?.progress) ? progress.progress : null
          });
        }
      });
      activeModel = model;
      self.postMessage({ id, type: "ready", model });
      return;
    }

    if (type === "chat") {
      if (!engine) throw new Error("Load an AI model before sending a message.");
      if (busy) throw new Error("The AI is currently processing a request.");
      busy = true;
      const stream = await engine.chat.completions.create({
        messages,
        temperature: 0.35,
        max_tokens: 700,
        stream: true
      });
      let answer = "";
      for await (const chunk of stream) {
        const token = chunk.choices?.[0]?.delta?.content || "";
        if (token) {
          answer += token;
          self.postMessage({ id, type: "token", token });
        }
      }
      self.postMessage({ id, type: "done", answer });
      busy = false;
    }
  } catch (error) {
    busy = false;
    self.postMessage({ id, type: "error", error: error?.message || "Local AI failed." });
  }
};
