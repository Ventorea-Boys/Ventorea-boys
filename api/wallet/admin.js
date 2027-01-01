const wallet = require("../../lib/wallet.cjs");

const PDF_FIELDS = {
  base_credits: [0, 50],
  size_step_mb: [0.1, 100],
  size_credits_per_step: [0, 20],
  pages_step: [1, 200],
  pages_credits_per_step: [0, 20],
  text_step_chars: [1000, 1000000],
  text_credits_per_step: [0, 20],
  ocr_surcharge: [0, 50],
  ai_analysis_surcharge: [0, 50],
  max_credits: [1, 500]
};

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  if (!await wallet.isAdmin(user)) {
    return wallet.json(res, 403, { error: "هذه العملية مخصصة للإدارة فقط." });
  }
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }

  const action = String(body.action || "");
  try {
    if (action === "get_config") {
      const [prices, pdfPricing, packages, requests] = await Promise.all([
        wallet.getFeaturePrices(),
        wallet.getPdfConfig(),
        wallet.select("wallet_recharge_packages", "select=*&order=sort_order.asc"),
        wallet.select("wallet_recharge_requests", "select=*&status=eq.pending&order=created_at.desc&limit=100")
      ]);
      return wallet.json(res, 200, { prices, pdf_pricing: pdfPricing, packages, pending_requests: requests });
    }

    if (action === "set_prices") {
      const entries = Array.isArray(body.prices)
        ? body.prices.map(item => [item?.feature_key, item?.credits])
        : Object.entries(body.prices || {});
      if (!entries.length || entries.length > 20) {
        return wallet.json(res, 400, { error: "أرسل قائمة أسعار صالحة." });
      }
      const current = await wallet.getFeaturePrices();
      for (const [key, value] of entries) {
        const credits = Number(value);
        if (!current[key] || !Number.isInteger(credits) || credits < 0 || credits > 1000) {
          return wallet.json(res, 400, { error: "قيمة سعر غير صالحة للميزة: " + String(key) });
        }
        await wallet.patch("wallet_pricing_config", "feature_key=eq." + encodeURIComponent(key), {
          credits,
          updated_at: new Date().toISOString()
        });
      }
      return wallet.json(res, 200, { success: true, prices: await wallet.getFeaturePrices() });
    }

    if (action === "set_pdf_pricing") {
      const input = body.pdf_pricing && typeof body.pdf_pricing === "object" ? body.pdf_pricing : {};
      const patch = {};
      for (const [key, value] of Object.entries(input)) {
        const bounds = PDF_FIELDS[key];
        if (!bounds) return wallet.json(res, 400, { error: "حقل تسعير PDF غير معروف: " + key });
        const number = Number(value);
        if (!Number.isFinite(number) || number < bounds[0] || number > bounds[1]) {
          return wallet.json(res, 400, { error: "قيمة غير صالحة للحقل: " + key });
        }
        patch[key] = number;
      }
      if (!Object.keys(patch).length) return wallet.json(res, 400, { error: "لم تُرسل أي تعديلات." });
      patch.updated_at = new Date().toISOString();
      await wallet.patch("wallet_pdf_pricing_config", "id=is.true", patch);
      return wallet.json(res, 200, { success: true, pdf_pricing: await wallet.getPdfConfig() });
    }

    if (action === "resolve_recharge") {
      const requestId = String(body.request_id || "");
      if (!wallet.UUID_RE.test(requestId) || typeof body.approve !== "boolean") {
        return wallet.json(res, 400, { error: "بيانات قرار الشحن غير صالحة." });
      }
      const result = await wallet.rpc("wallet_resolve_recharge_request", {
        p_request_id: requestId,
        p_approve: body.approve,
        p_note: String(body.note || "").slice(0, 500)
      });
      await wallet.patch("wallet_recharge_requests", "id=eq." + requestId, { resolved_by: user.id }).catch(() => {});
      return wallet.json(res, 200, { success: true, ...result });
    }

    return wallet.json(res, 400, { error: "إجراء الإدارة غير معروف." });
  } catch (error) {
    console.error("wallet admin failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تنفيذ إجراء الإدارة." });
  }
};
