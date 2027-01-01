const wallet = require("../../lib/wallet.cjs");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  try {
    const uid = "user_id=eq." + user.id;
    const [balance, transactions, requests, debits, prices, packages, pdfPricing] = await Promise.all([
      wallet.ensureDaily(user.id),
      wallet.select("wallet_transactions", "select=*&" + uid + "&order=created_at.desc&order=id.desc&limit=60"),
      wallet.select("wallet_recharge_requests", "select=*&" + uid + "&order=created_at.desc&limit=20"),
      wallet.select("wallet_transactions", "select=feature_key,amount&" + uid + "&kind=eq.debit&status=eq.completed&limit=1000"),
      wallet.getFeaturePrices(),
      wallet.select("wallet_recharge_packages", "select=*&enabled=is.true&order=sort_order.asc"),
      wallet.getPdfConfig()
    ]);
    const spending = {};
    for (const row of debits || []) {
      const key = row.feature_key || "other";
      spending[key] = (spending[key] || 0) + Number(row.amount || 0);
    }
    return wallet.json(res, 200, {
      wallet: balance,
      transactions,
      spending_breakdown: spending,
      recharge_requests: requests,
      prices,
      packages,
      pdf_pricing: pdfPricing
    });
  } catch (error) {
    console.error("wallet summary failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تحميل بيانات المحفظة." });
  }
};
