# EFHAM / Ventorea Boys

EFHAM (افهم) is an educational platform for students, with a local AI assistant powered by WebLLM and WebGPU.

## Local AI support chat

The Neo AI support widget uses a browser module worker (`ai-worker.js`) and Qwen2.5 WebLLM models:
- Qwen2.5 1.5B Instruct
- Qwen2.5 0.5B Instruct

The model downloads from the configured CDN when first loaded. AI inference runs on the student's device through WebGPU. The support chat does not send user prompts to a server-side AI endpoint. Supabase is used only to check the signed-in session for the UI's login gate.

A modern browser with WebGPU support and available GPU memory is required. The first model load requires internet access. Offline model use depends on browser cache behavior and is not guaranteed until verified on the target browser/device.

## Static checks

Run the source-level regression tests with Node.js:

```sh
node --test tests/local-ai-static.test.mjs
```

These tests check the integration wiring and privacy boundaries. They do not prove real WebGPU inference, model downloads, Arabic/English answer quality, or offline model caching.