const MODEL = "@cf/zai-org/glm-4.7-flash";
const ENDPOINT_PATH = "/ai/v1/chat/completions";

class CloudflareError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

function getConfig() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    throw new CloudflareError("خدمة Cloudflare AI غير مفعّلة حاليًا.", 503);
  }
  return {
    endpoint: `https://api.cloudflare.com/client/v4/accounts/${accountId}${ENDPOINT_PATH}`,
    token
  };
}

async function completeCloudflare(messages, { maxTokens = 2048, temperature = 0.4, timeout = 45000 } = {}) {
  const { endpoint, token } = getConfig();
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: MODEL,
        messages,
        stream: false,
        max_completion_tokens: maxTokens,
        temperature
      }),
      signal: AbortSignal.timeout(timeout)
    });
  } catch {
    throw new CloudflareError("تعذر الاتصال بـ Cloudflare AI. حاول مرة أخرى.");
  }
  if (!response.ok) {
    let detail = "";
    try {
      const data = await response.json();
      detail = Array.isArray(data?.errors) ? data.errors.map(x => x.message).filter(Boolean).join(" ") : "";
    } catch {}
    if (response.status === 429) throw new CloudflareError("وصلت خدمة Cloudflare AI إلى حد الاستخدام المؤقت. حاول لاحقًا.", 429);
    if (response.status === 401 || response.status === 403) throw new CloudflareError("رفض Cloudflare AI المفتاح أو صلاحياته.", 503);
    console.error("Cloudflare AI response failed", { status: response.status, detail });
    throw new CloudflareError("تعذر الحصول على رد من Cloudflare AI (HTTP " + response.status + ").");
  }
  let data;
  try { data = await response.json(); }
  catch { throw new CloudflareError("أعادت Cloudflare AI ردًا غير صالح."); }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim() || data?.choices?.[0]?.finish_reason === "length")
    throw new CloudflareError("لم يكتمل رد Cloudflare AI. حاول مرة أخرى.");
  return content.trim();
}

module.exports = { MODEL, CloudflareError, completeCloudflare, getConfig };
