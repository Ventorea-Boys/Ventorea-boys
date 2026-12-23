# EFHAM / Ventorea Boys

EFHAM (افهم) is an educational platform for Egyptian students. Neo AI uses local Transformers.js inference with ONNX Runtime Web and the WASM CPU backend.

## Local AI chat

Neo runs in a browser module worker (ai-worker.js) with the quantized onnx-community/Qwen2.5-0.5B-Instruct model. It is available to visitors without an account. Prompts and conversation text are processed locally and are not sent to an AI API. Conversation history is stored in IndexedDB as plain role/text entries and can be cleared with محادثة جديدة.

The first visit needs internet access to download the pinned Transformers.js runtime and model assets. The service worker caches the pinned runtime from jsDelivr. Transformers.js browser caching stores model assets separately, subject to browser quota, eviction, and storage policy. This is best-effort offline support, not a guarantee. A disconnected-browser restart test is still required before describing Neo as fully offline.

The worker requests device wasm and dtype q4. The current UI exposes the 0.5B CPU model only. A real browser test is still required to confirm model compatibility, inference quality, memory use, and speed on target devices.

On the subjects page, the selected document title and any locally available generated summary can be included as prompt context. PDF summarization runs locally in the browser: PDF.js extracts text on-device, then the shared Transformers.js CPU/WASM worker summarizes chunks with Qwen2.5-0.5B. Newly uploaded PDFs are still stored in Supabase, and previously stored PDFs are downloaded to the browser before local processing. PDF contents are not sent to the Gemini or Groq summarization APIs. Question/exam requests still use the Supabase study-assistant Edge Function, and the developer-only /test tool still sends prompts to Gemini.

## Tests

Run the automated tests with Node.js:

```sh
node --test tests/*.test.mjs
```

The local AI regression tests cover the worker message contract, CPU/WASM configuration, initialization retry, stale-response/reset guards, IndexedDB persistence wiring, guest access, and service-worker cache configuration. These are automated source/worker-harness checks. They do not replace real browser tests for model initialization, generation, reset during generation, quota failures, multiple tabs, or offline restart.

The repository has no package manifest or configured production build command. Vercel serves the static site and api/ functions.