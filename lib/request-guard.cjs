const SUPABASE_URL = (process.env.SUPABASE_URL || "https://vxvedvozfyjgyvwutjdr.supabase.co").replace(/\/$/, "");
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";

async function authorizeAndLimit(req, res, endpoint, limit, windowSeconds = 600) {
  const header = req.headers?.authorization || req.headers?.Authorization || "";
  const match = /^Bearer\s+(.+)$/i.exec(String(header));
  if (!match) {
    res.status(401).json({ error: "سجّل الدخول لاستخدام المساعد الذكي." });
    return null;
  }

  let userResponse;
  try {
    userResponse = await fetch(SUPABASE_URL + "/auth/v1/user", {
      headers: { apikey: PUBLISHABLE_KEY, Authorization: "Bearer " + match[1] },
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    res.status(503).json({ error: "تعذر التحقق من جلسة الدخول حاليًا." });
    return null;
  }
  if (!userResponse.ok) {
    res.status(401).json({ error: "انتهت جلسة الدخول. سجّل الدخول مرة أخرى." });
    return null;
  }

  const user = await userResponse.json().catch(() => null);
  if (!user?.id) {
    res.status(401).json({ error: "جلسة الدخول غير صالحة." });
    return null;
  }
  if (!SERVICE_ROLE_KEY) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY for API rate limiting.");
    res.status(503).json({ error: "خدمة المساعد غير مهيأة حاليًا." });
    return null;
  }

  let rateResponse;
  try {
    rateResponse = await fetch(SUPABASE_URL + "/rest/v1/rpc/consume_ai_api_rate_limit", {
      method: "POST",
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: "Bearer " + SERVICE_ROLE_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        p_user_id: user.id,
        p_endpoint: endpoint,
        p_limit: limit,
        p_window_seconds: windowSeconds
      }),
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    res.status(503).json({ error: "تعذر التحقق من حد الاستخدام حاليًا." });
    return null;
  }
  if (!rateResponse.ok) {
    console.error("Rate limit RPC failed", { endpoint, status: rateResponse.status });
    res.status(503).json({ error: "خدمة تحديد الاستخدام غير متاحة حاليًا." });
    return null;
  }
  const allowed = await rateResponse.json().catch(() => false);
  if (allowed !== true) {
    res.setHeader("Retry-After", String(windowSeconds));
    res.status(429).json({ error: "وصلت إلى الحد المؤقت لاستخدام المساعد. حاول بعد قليل." });
    return null;
  }
  return user;
}

module.exports = { authorizeAndLimit };
