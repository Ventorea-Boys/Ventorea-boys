const MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const ENDPOINT = "https://integrate.api.nvidia.com/v1/chat/completions";

class NvidiaError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

async function completeNvidia(messages, { maxTokens = 2048, temperature = 0.4, timeout = 45000 } = {}) {
  const key = process.env.NVIDIA_API_KEY;
  if (!key) throw new NvidiaError("خدمة NVIDIA غير مفعّلة حاليًا.", 503);
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, messages, stream: false, max_tokens: maxTokens, temperature,
        chat_template_kwargs: { enable_thinking: false }
      }),
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new NvidiaError("تعذر الاتصال بـ NVIDIA. حاول مرة أخرى.");
  }
  if (!response.ok) {
    if (response.status === 429) throw new NvidiaError("خدمة NVIDIA مشغولة الآن. حاول بعد قليل.", 429);
    throw new NvidiaError("تعذر الحصول على رد من NVIDIA (HTTP " + response.status + ").");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new NvidiaError("أعادت NVIDIA ردًا غير صالح."); }
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim() || choice?.finish_reason === "length")
    throw new NvidiaError("لم يكتمل رد NVIDIA. حاول مرة أخرى.");
  return content.trim();
}

module.exports = { MODEL, NvidiaError, completeNvidia };

