import requestGuard from "../lib/request-guard.cjs";

const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";
const MODELS = [
  { id: "z-ai/glm-5.3-flash", label: "GLM 5.3 Flash", baseline: true },
  { id: "nvidia/nemotron-3-ultra-550b-a55b", label: "Nemotron 3 Ultra 550B" },
  { id: "nvidia/llama-3.3-nemotron-super-49b-v1.5", label: "Llama 3.3 Nemotron Super 49B", deprecated: true },
  { id: "mistralai/mistral-nemotron", label: "Mistral Nemotron" }
];

const { authorizeAndLimit } = requestGuard;

// Four short, sequential probes fit within this function budget.
export const config = { maxDuration: 240 };

function reply(res, status, body) {
  return res.status(status).json(body);
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") return reply(res, 405, { error: "Method not allowed." });

  const user = await authorizeAndLimit(req, res, "nvidia-model-test", 1, 900);
  if (!user) return;
  const adminEmails = new Set(["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"]);
  if (!adminEmails.has(String(user.email || "").trim().toLowerCase())) {
    return reply(res, 403, { error: "Admin access required." });
  }

  const key = process.env.NVIDIA_API_KEY;
  if (!key) return reply(res, 503, { error: "NVIDIA_API_KEY is not configured." });

  const results = [];
  for (const item of MODELS) {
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
          model: item.id,
          stream: false,
          max_tokens: 96,
          temperature: 0.2,
          messages: [
            { role: "system", content: "أجب بالعربية الفصحى بإيجاز ووضوح." },
            { role: "user", content: "اكتب ملخصًا دراسيًا قصيرًا من جملتين عن أهمية تنظيم الوقت في المذاكرة." }
          ]
        }),
        signal: AbortSignal.timeout(45000)
      });

      const raw = await response.text();
      let data = null;
      try { data = JSON.parse(raw); } catch {}
      const answer = data?.choices?.[0]?.message?.content;
      results.push({
        model: item.id,
        label: item.label,
        baseline: Boolean(item.baseline),
        deprecated: Boolean(item.deprecated),
        ok: response.ok && typeof answer === "string" && answer.trim().length > 0,
        status: response.status,
        elapsedMs: Date.now() - started,
        responseModel: data?.model || null,
        answer: typeof answer === "string" ? answer.slice(0, 500) : null,
        error: response.ok ? (answer ? null : "The API returned no text content.") :
          (data?.detail || data?.error?.message || raw || "NVIDIA request failed").toString().slice(0, 350)
      });
    } catch (error) {
      results.push({
        model: item.id,
        label: item.label,
        baseline: Boolean(item.baseline),
        deprecated: Boolean(item.deprecated),
        ok: false,
        status: null,
        elapsedMs: Date.now() - started,
        responseModel: null,
        answer: null,
        error: error?.name === "TimeoutError" || error?.name === "AbortError"
          ? "Timed out after 45 seconds."
          : (error?.message || "Network request failed").slice(0, 250)
      });
    }
  }

  return reply(res, 200, {
    testedAt: new Date().toISOString(),
    note: "Each model received the same short Arabic prompt. This is a connectivity and basic Arabic-output test, not a full summary-quality evaluation.",
    results
  });
}
