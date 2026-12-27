const MODEL = "zai-org/GLM-5.3-Flash";
const ENDPOINT = "https://router.huggingface.co/v1/chat/completions";

class ProviderError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

async function completeHuggingFace(messages, { maxTokens = 2048, temperature = 0.4, timeout = 45000 } = {}) {
  const key = process.env.HF_TOKEN;
  if (!key) throw new ProviderError("خدمة المساعد غير مفعّلة. أضف HF_TOKEN إلى إعدادات الخادم.", 503);
  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL, messages, stream: false, max_tokens: maxTokens, temperature, reasoning_effort: "low"
      }),
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new ProviderError("تعذر الاتصال بخدمة Hugging Face. حاول مرة أخرى.");
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Hugging Face response failed", { status: response.status, detail: detail.slice(0, 500) });
    if (response.status === 429) throw new ProviderError("خدمة المساعد مشغولة أو رصيد Inference Providers غير كافٍ.", 429);
    if (response.status === 401 || response.status === 403)
      throw new ProviderError("رفض Hugging Face المفتاح أو صلاحية استخدام Inference Providers.", 503);
    throw new ProviderError("تعذر الحصول على رد من Hugging Face (HTTP " + response.status + ").");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new ProviderError("أعادت Hugging Face ردًا غير صالح."); }
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim() || choice?.finish_reason === "length")
    throw new ProviderError("لم يكتمل رد GLM. حاول مرة أخرى.");
  return content.trim();
}

module.exports = { MODEL, ProviderError, completeHuggingFace };
