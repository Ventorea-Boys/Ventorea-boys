const SUPABASE_URL = (process.env.SUPABASE_URL || "https://vxvedvozfyjgyvwutjdr.supabase.co").replace(/\/$/, "");
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";
const ADMIN_EMAILS = new Set(["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const REF_RE = /^[A-Za-z0-9:_-]{8,160}$/;

const DEFAULT_PDF_CONFIG = {
  base_credits: 2,
  size_step_mb: 5,
  size_credits_per_step: 2,
  pages_step: 10,
  pages_credits_per_step: 1,
  text_step_chars: 15000,
  text_credits_per_step: 1,
  ocr_surcharge: 5,
  ai_analysis_surcharge: 4,
  max_credits: 35
};

class WalletError extends Error {
  constructor(message, status = 400, code = "wallet_error") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function serviceKey() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";
  if (!key) throw new WalletError("خدمة المحفظة غير مهيأة حاليًا.", 503, "service_key_missing");
  return key;
}

function json(res, status, body) {
  return res.status(status).json(body);
}

function readBody(req) {
  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); }
    catch { throw new WalletError("صيغة الطلب غير صالحة.", 400, "invalid_json"); }
  }
  return body && typeof body === "object" ? body : {};
}

// Verify the student's Supabase access token without consuming an AI rate-limit slot.
async function authenticate(req, res) {
  const match = /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization || req.headers?.Authorization || ""));
  if (!match) {
    json(res, 401, { error: "سجّل الدخول لاستخدام المحفظة." });
    return null;
  }
  let response;
  try {
    response = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: PUBLISHABLE_KEY, Authorization: "Bearer " + match[1] },
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    json(res, 503, { error: "تعذر التحقق من جلسة الدخول حاليًا." });
    return null;
  }
  if (!response.ok) {
    json(res, 401, { error: "انتهت جلسة الدخول. سجّل الدخول مرة أخرى." });
    return null;
  }
  const user = await response.json().catch(() => null);
  if (!user?.id || !UUID_RE.test(user.id)) {
    json(res, 401, { error: "جلسة الدخول غير صالحة." });
    return null;
  }
  return user;
}

async function isAdmin(user) {
  return !!user && ADMIN_EMAILS.has(String(user.email || "").trim().toLowerCase());
}

async function rpc(name, params = {}) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + encodeURIComponent(name), {
    method: "POST",
    headers: {
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(15000)
  });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* non-JSON error */ }
  if (!response.ok) {
    const raw = typeof data === "string" ? data : (data?.message || data?.error || response.statusText || "Database error");
    if (/insufficient_credits/i.test(raw)) {
      throw new WalletError("رصيدك لا يكفي لإتمام هذه العملية. اشحن رصيدك من صفحة المحفظة.", 402, "insufficient_credits");
    }
    if (/quote_not_found|quote_unavailable/i.test(raw)) {
      throw new WalletError("انتهت صلاحية تسعيرة PDF أو لم تعد متاحة. أعد رفع الملف للحصول على تسعيرة جديدة.", 409, "quote_unavailable");
    }
    if (/recharge_package_unavailable/i.test(raw)) {
      throw new WalletError("باقة الشحن المختارة غير متاحة.", 400, "recharge_package_unavailable");
    }
    if (/recharge_request/i.test(raw)) {
      throw new WalletError("طلب الشحن غير متاح أو تمت معالجته بالفعل.", 409, "recharge_request_unavailable");
    }
    throw new WalletError("تعذر إتمام عملية المحفظة. حاول مرة أخرى.", 502, "wallet_rpc_failed");
  }
  return data;
}

async function select(table, query = "select=*") {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + encodeURIComponent(table) + "?" + query, {
    headers: {
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
      "Cache-Control": "no-store"
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new WalletError("تعذر قراءة بيانات المحفظة.", 502, "wallet_read_failed");
  return await response.json().catch(() => []);
}

async function insert(table, body) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + encodeURIComponent(table), {
    method: "POST",
    headers: {
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
      "Content-Type": "application/json",
      Prefer: "return=representation"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new WalletError("تعذر حفظ بيانات عرض السعر.", 502, "wallet_write_failed");
  const rows = await response.json().catch(() => []);
  return Array.isArray(rows) ? rows[0] : rows;
}

async function patch(table, query, body) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/" + encodeURIComponent(table) + "?" + query, {
    method: "PATCH",
    headers: {
      apikey: serviceKey(),
      Authorization: "Bearer " + serviceKey(),
      "Content-Type": "application/json",
      Prefer: "return=representation"
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new WalletError("تعذر تحديث بيانات المحفظة.", 502, "wallet_write_failed");
  return await response.json().catch(() => []);
}

function ensureDaily(userId) {
  return rpc("wallet_ensure_and_grant_daily", { p_user_id: userId });
}

function debit(userId, amount, featureKey, referenceId, description) {
  return rpc("wallet_debit", {
    p_user_id: userId,
    p_amount: amount,
    p_feature_key: featureKey,
    p_reference_id: referenceId,
    p_description: description
  });
}

function refund(userId, referenceId, reason = "فشل معالجة الذكاء الاصطناعي") {
  return rpc("wallet_refund", {
    p_user_id: userId,
    p_reference_id: referenceId,
    p_reason: reason
  });
}

async function getFeaturePrices() {
  const rows = await select("wallet_pricing_config", "select=*&order=feature_key.asc");
  return Object.fromEntries(rows.map(row => [row.feature_key, row]));
}

async function chargeFeature(userId, featureKey, referenceId, description = "") {
  if (!REF_RE.test(String(referenceId || ""))) {
    throw new WalletError("معرّف العملية غير صالح.", 400, "invalid_reference");
  }
  const prices = await getFeaturePrices();
  const config = prices[featureKey];
  if (!config || !config.enabled) {
    throw new WalletError("هذه الميزة غير متاحة حاليًا.", 503, "feature_disabled");
  }
  const cost = Number(config.credits);
  if (!Number.isInteger(cost) || cost < 0) {
    throw new WalletError("تسعير الميزة غير مهيأ.", 503, "feature_disabled");
  }
  const wallet = await debit(userId, cost, featureKey, referenceId, description || config.label_ar);
  return { cost, wallet };
}

async function getPdfConfig() {
  const rows = await select("wallet_pdf_pricing_config", "select=*&id=is.true&limit=1");
  return rows[0] || DEFAULT_PDF_CONFIG;
}

function calculatePdfQuote(metrics, config = DEFAULT_PDF_CONFIG) {
  const sizeBytes = Math.max(0, Number(metrics.fileSizeBytes) || 0);
  const pages = Math.max(1, Math.floor(Number(metrics.pageCount) || 1));
  const chars = Math.max(0, Math.floor(Number(metrics.textChars) || 0));
  const requiresOcr = !!metrics.requiresOcr;

  const sizeMb = sizeBytes / (1024 * 1024);
  const sizeStep = Math.max(0.1, Number(config.size_step_mb) || 5);
  const pagesStep = Math.max(1, Number(config.pages_step) || 10);
  const textStep = Math.max(1, Number(config.text_step_chars) || 15000);

  const sizeUnits = Math.ceil(sizeMb / sizeStep);
  const pageUnits = Math.ceil(pages / pagesStep);
  const textUnits = Math.ceil(chars / textStep);

  const parts = [
    { key: "base", label: "أساس المعالجة", credits: Number(config.base_credits) || 0 },
    { key: "size", label: "حجم الملف (" + sizeMb.toFixed(1) + " م.ب)", credits: sizeUnits * (Number(config.size_credits_per_step) || 0) },
    { key: "pages", label: "عدد الصفحات (" + pages + ")", credits: pageUnits * (Number(config.pages_credits_per_step) || 0) },
    { key: "text", label: "حجم النص المستخرج (" + chars.toLocaleString("en-US") + " حرف)", credits: textUnits * (Number(config.text_credits_per_step) || 0) }
  ];
  if (requiresOcr) parts.push({ key: "ocr", label: "معالجة صفحات مصوّرة / OCR", credits: Number(config.ocr_surcharge) || 0 });
  if (pages > 20 || chars > 60000) parts.push({ key: "ai_analysis", label: "تحليل ذكاء اصطناعي متعدد الأجزاء", credits: Number(config.ai_analysis_surcharge) || 0 });

  const rawTotal = parts.reduce((sum, part) => sum + part.credits, 0);
  const maxCredits = Math.max(1, Number(config.max_credits) || 35);
  const credits = Math.min(maxCredits, Math.max(1, rawTotal));
  const tier = credits <= 8 ? "small" : credits <= 15 ? "medium" : credits <= 26 ? "large" : "very_large";
  return { credits, tier, sizeMb, pageCount: pages, textChars: chars, requiresOcr, breakdown: parts, capped: rawTotal > maxCredits };
}

module.exports = {
  SUPABASE_URL,
  PUBLISHABLE_KEY,
  ADMIN_EMAILS,
  UUID_RE,
  REF_RE,
  DEFAULT_PDF_CONFIG,
  WalletError,
  serviceKey,
  json,
  readBody,
  authenticate,
  isAdmin,
  rpc,
  select,
  insert,
  patch,
  ensureDaily,
  debit,
  refund,
  getFeaturePrices,
  chargeFeature,
  getPdfConfig,
  calculatePdfQuote
};
