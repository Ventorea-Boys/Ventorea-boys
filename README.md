# EFHAM / Ventorea Boys

EFHAM (افهم) is an educational platform for Egyptian students. The existing Neo AI chat widget is being extended with local WebLLM/WebGPU inference.

## Local AI chat

The chat runs in a browser module worker (`ai-worker.js`) and supports Qwen2.5 1.5B and 0.5B Instruct models. It is gated by the existing Supabase sign-in session. Session validation is separate from inference: chat messages and conversation history are not sent to Supabase, Vercel functions, server logs, or analytics. The session conversation stays in page memory and can be cleared with **محادثة جديدة**.

The first model load downloads the WebLLM runtime from jsDelivr and model files from their configured host. WebLLM/browser storage may cache model files, subject to browser storage quotas and eviction. The app service worker caches the local worker and website assets, not the third-party model files. A first download requires internet. Later offline inference depends on the browser retaining the runtime and all model files; this behavior must be verified on supported target devices.

The assistant requires WebGPU and sufficient GPU memory. If WebGPU is unavailable, the UI explains the limitation. The 0.5B model is the lower-memory option. Switching models unloads the current model before loading the alternative. The browser worker is terminated on page navigation.

On the subjects page, the selected document title and any locally available generated summary can be included as prompt context. Separate cloud AI features remain unchanged: PDF summarization sends the PDF to Google Gemini through the Vercel API, question/exam requests use the Supabase `study-assistant` Edge Function, and the developer-only `/test` tool sends its prompts to Gemini.

## Checks

Run the automated tests with Node.js:

```sh
node --test tests/*.test.mjs
```

The tests cover client privacy wiring, login gating, model/worker configuration, worker model lifecycle, conversation reset, service-worker caching, and PDF API authorization/URL limits. Static checks do not prove real model downloads, inference quality, or offline model availability. The repository has no package manifest or configured production build command; Vercel serves the static site and `api/` functions.