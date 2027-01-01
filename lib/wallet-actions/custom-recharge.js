const wallet = require("../wallet.cjs");

// Manual custom-credit request. No payment is collected or marked as paid.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }

  const credits = Number(body.credits);
  if (!Number.isInteger(credits) || credits < 1 || credits > 5000) {
    return wallet.json(res, 400, { error: "أدخل عددًا صحيحًا من 1 إلى 5000 رصيد." });
  }

  try {
    const result = await wallet.rpc("wallet_create_custom_recharge_request", {
      p_user_id: user.id,
      p_credits: credits
    });
    return wallet.json(res, 201, {
      request: result.request,
      transaction: result.transaction,
      message: "تم إرسال طلب الرصيد المخصص إلى الإدارة. لا يوجد دفع إلكتروني حاليًا، ولن يُخصم أي مبلغ. يُضاف الرصيد فقط بعد موافقة الإدارة."
    });
  } catch (error) {
    console.error("wallet custom request failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر إرسال طلب الرصيد المخصص." });
  }
};
