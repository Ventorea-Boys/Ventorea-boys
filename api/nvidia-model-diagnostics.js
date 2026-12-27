import requestGuard from "../lib/request-guard.cjs";
const { authorizeAndLimit } = requestGuard;

export const config = { maxDuration: 300 };

const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const ADMIN_EMAILS = ["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"];

// All entries below are listed by NVIDIA as Free Endpoint models.
const MODELS = [
  "z-ai/glm-5.3-flash",
  "nvidia/nemotron-3-ultra-550b-a55b",
  "nvidia/nemotron-3.5-lightning-30b-a3b",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
  "nvidia/nemotron-3.5-bolt-e4b",
  "nvidia/nemotron-3.5-super-vl-120b-a12b",
  "moonshotai/kimi-k3.1-pro",
  "minimaxai/minimax-m3.1-flash",
  "thinkingmachines/inkling-2-mini",
  "thinkingmachines/inkling-2-small",
  "stepfun-ai/step-5-preview"
];

const MESSAGES = [
  {
    role: "system",
    content: "أنت مساعد دراسي. لخّص المادة بالعربية الفصحى في ثلاث نقاط واضحة، ولا تضف معلومات من خارج النص."
  },
  {
    role: "user",
    content: "المادة: تتكون الخلية من غشاء خلوي وسيتوبلازم ومادة وراثية. ينظم الغشاء دخول المواد وخروجها. تحدث معظم التفاعلات الكيميائية داخل السيتوبلازم. تحمل المادة الوراثية التعليمات اللازمة لعمل الخلية وانقسامها.\n\nاكتب ملخصًا دراسيًا من ثلاث نقاط."
  }
];

function preview(value) {
  return typeof value === "string" ? value.trim().slice(0, 700) : "";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const user = await authorizeAndLimit(req, res, "nvidia-model-diagnostics-v2", 1, 3600);
  if (!user) return;
  if (!ADMIN_EMAILS.includes(String(user.email || "").trim().toLowerCase())) {
    return res.status(404).json({ error: "Not found." });
  }

  const key = process.env.NVIDIA_API_KEY;
  if (!key) return res.status(503).json({ error: "NVIDIA_API_KEY is not configured." });

  const results = [];
  for (const model of MODELS) {
    const started = Date.now();
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({
          model,
          messages: MESSAGES,
          stream: false,
          max_tokens: 160,
          temperature: 0.2
        }),
        signal: AbortSignal.timeout(22000)
      });

      const elapsedMs = Date.now() - started;
      if (!response.ok) {
        results.push({
          model,
          ok: false,
          status: response.status,
          elapsedMs,
          error: response.status === 401 || response.status === 403
            ? "NVIDIA rejected the configured API key or access."
            : response.status === 404
              ? "Model endpoint or model ID not available."
              : response.status === 429
                ? "NVIDIA rate limit reached."
                : "NVIDIA returned an HTTP error."
        });
        continue;
      }

      const data = await response.json();
      const output = data?.choices?.[0]?.message?.content;
      results.push({
        model,
        ok: typeof output === "string" && output.trim().length > 0,
        status: response.status,
        elapsedMs,
        finishReason: data?.choices?.[0]?.finish_reason || null,
        output: preview(output),
        error: typeof output === "string" && output.trim() ? null : "Model returned no text."
      });
    } catch (error) {
      results.push({
        model,
        ok: false,
        elapsedMs: Date.now() - started,
        error: error?.name === "TimeoutError" || error?.name === "AbortError"
          ? "Request timed out after 22 seconds."
          : "Could not connect to NVIDIA."
      });
    }
  }

  return res.status(200).json({
    testedAt: new Date().toISOString(),
    test: "Arabic study-summary prompt",
    modelCount: MODELS.length,
    results
  });
}
