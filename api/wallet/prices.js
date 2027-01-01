const wallet = require("../../lib/wallet.cjs");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  try {
    const [prices, packages, pdfPricing] = await Promise.all([
      wallet.getFeaturePrices(),
      wallet.select("wallet_recharge_packages", "select=*&enabled=is.true&order=sort_order.asc"),
      wallet.getPdfConfig()
    ]);
    return wallet.json(res, 200, {
      prices,
      packages,
      pdf_pricing: pdfPricing,
      daily_allowance: 100,
      free_credit_cap: 200
    });
  } catch (error) {
    console.error("wallet prices failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تحميل الأسعار." });
  }
};
