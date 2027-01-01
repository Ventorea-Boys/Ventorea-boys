const wallet = require("../../lib/wallet.cjs");

// Creates a pending recharge request from a server-side package.
// Credit amounts are never accepted from the browser.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }
  const packageId = String(body.package_id || "");
  if (!/^[a-z0-9_-]{3,40}$/.test(packageId)) {
    return wallet.json(res, 400, { error: "اختر باقة شحن صالحة." });
  }
  try {
    const result = await wallet.rpc("wallet_create_recharge_request", {
      p_user_id: user.id,
      p_package_id: packageId
    });
    return wallet.json(res, 201, {
      request: result.request,
      transaction: result.transaction,
      message: "تم تسجيل طلب الشحن بانتظار المراجعة. لن يُضاف الرصيد إلا بعد تأكيد الإدارة."
    });
  } catch (error) {
    console.error("wallet recharge failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تسجيل طلب الشحن." });
  }
};
