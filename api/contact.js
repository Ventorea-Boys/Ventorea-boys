const requestBuckets = new Map();
const REQUEST_WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 3;

function send(res, status, body) {
  return res.status(status).json(body);
}

function getClientKey(req) {
  const raw = req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown";
  const ip = Array.isArray(raw) ? raw[0] : raw;
  return String(ip).trim().slice(0, 128) || "unknown";
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(res, 405, { error: "طريقة الطلب غير مدعومة." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return send(res, 400, { error: "بيانات الرسالة غير صالحة." });
    }
  }

  const name = String(body?.name || "").trim();
  const email = String(body?.email || "").trim();
  const message = String(body?.message || "").trim();
  const honeypot = String(body?.website || "").trim();

  if (honeypot) return send(res, 200, { ok: true });
  if (!name || name.length > 80) {
    return send(res, 400, { error: "اكتب اسمًا من 1 إلى 80 حرفًا." });
  }
  if (!isValidEmail(email)) {
    return send(res, 400, { error: "اكتب بريدًا إلكترونيًا صحيحًا." });
  }
  if (!message || message.length > 5000) {
    return send(res, 400, { error: "اكتب رسالة من 1 إلى 5000 حرف." });
  }

  const now = Date.now();
  const key = getClientKey(req);
  let bucket = requestBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= REQUEST_WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
  }
  if (bucket.count >= MAX_REQUESTS_PER_WINDOW) {
    requestBuckets.set(key, bucket);
    return send(res, 429, { error: "وصلت للحد المؤقت لإرسال الرسائل. جرّب بعد قليل." });
  }
  bucket.count += 1;
  requestBuckets.set(key, bucket);
  if (requestBuckets.size > 3000) {
    for (const [storedKey, storedBucket] of requestBuckets) {
      if (now - storedBucket.startedAt >= REQUEST_WINDOW_MS) requestBuckets.delete(storedKey);
    }
  }

  if (!process.env.RESEND_API_KEY) {
    return send(res, 503, {
      error: "إرسال الرسائل غير مفعّل حاليًا. راسلنا مباشرةً على ventorea.boys.support@gmail.com."
    });
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        from: "Efham Website <website@ventoreastudios.online>",
        to: ["ventorea.boys.support@gmail.com"],
        reply_to: email,
        subject: "رسالة جديدة من إفهم: " + name.slice(0, 80),
        text: "الاسم: " + name + "\nالبريد الإلكتروني: " + email + "\n\nالرسالة:\n" + message
      })
    });

    if (!response.ok) {
      console.error("Resend contact delivery failed with status:", response.status);
      return send(res, 502, {
        error: "تعذر إرسال رسالتك الآن. جرّب مرة أخرى أو راسلنا مباشرةً على ventorea.boys.support@gmail.com."
      });
    }

    return send(res, 200, { ok: true, message: "تم إرسال رسالتك بنجاح. شكرًا لتواصلك." });
  } catch (error) {
    console.error("Contact email request failed:", error?.name || "unknown error");
    return send(res, 502, {
      error: "تعذر إرسال رسالتك الآن. جرّب مرة أخرى أو راسلنا مباشرةً على ventorea.boys.support@gmail.com."
    });
  }
};
