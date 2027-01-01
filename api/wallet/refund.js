const wallet = require("../../lib/wallet.cjs");

// Refunds the exact amount of an existing debit for a failed AI operation.
// The browser cannot choose the refund amount.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }
  const referenceId = String(body.reference_id || "");
  if (!wallet.REF_RE.test(referenceId)) {
    return wallet.json(res, 400, { error: "معرّف العملية غير صالح." });
  }
  const reason = String(body.reason || "فشل معالجة الذكاء الاصطناعي").slice(0, 160);
  try {
    const result = await wallet.refund(user.id, referenceId, reason);
    return wallet.json(res, 200, result);
  } catch (error) {
    console.error("wallet refund failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر استرداد الرصيد." });
  }
};
