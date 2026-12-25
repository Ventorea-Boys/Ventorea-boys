const { completeNvidia, NvidiaError } = require("../lib/nvidia.cjs");
const requestBuckets = new Map();
const REQUEST_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 12;
const MIN_REQUEST_INTERVAL_MS = 1400;

function getRequesterKey(req) {
  const forwarded = req.headers["x-forwarded-for"];
  const firstForwarded = (Array.isArray(forwarded) ? forwarded[0] : String(forwarded || "")).split(",")[0].trim();
  const ip = firstForwarded || String(req.headers["x-real-ip"] || req.socket?.remoteAddress || "unknown").trim();
  return ip.slice(0, 128) || "unknown";
}

function rateLimitMessage(req) {
  const now = Date.now();
  const key = getRequesterKey(req);
  let bucket = requestBuckets.get(key);
  if (!bucket || now - bucket.startedAt >= REQUEST_WINDOW_MS) {
    bucket = { startedAt: now, lastRequestAt: 0, count: 0 };
  }
  if (now - bucket.lastRequestAt < MIN_REQUEST_INTERVAL_MS) {
    requestBuckets.set(key, bucket);
    return "انتظر لحظة قبل إرسال رسالة أخرى.";
  }
  if (bucket.count >= MAX_REQUESTS_PER_WINDOW) {
    requestBuckets.set(key, bucket);
    return "وصلت للحد المؤقت للرسائل. حاول بعد عشر دقائق.";
  }
  bucket.count += 1;
  bucket.lastRequestAt = now;
  requestBuckets.set(key, bucket);
  if (requestBuckets.size > 5000) {
    for (const [storedKey, storedBucket] of requestBuckets) {
      if (now - storedBucket.startedAt >= REQUEST_WINDOW_MS) requestBuckets.delete(storedKey);
    }
  }
  return "";
}

const SUPPORT_INSTRUCTIONS = `
You are Neo AI, Efham's AI support assistant, helping students use https://efham.pro.

ABOUT YOU:
- Your name is Neo AI.
- You are an AI assistant, not a human. Be transparent when asked.
- The configured model is NVIDIA Nemotron 3.5 Lightning 30B A3B, served by NVIDIA.
- If asked which model is running, state its name accurately. Do not invent technical details.

ABOUT EFHAM:
- Efham (إفهم) is an Egyptian educational platform for students.
- Its purpose is to help students organize their learning, access their subjects and learning materials, study lessons, review summaries, take quizzes, and follow their study progress.
- The platform includes student accounts, a dashboard, subject pages, learning materials, AI-generated PDF summaries, saved summary folders, quizzes, rankings, profile settings, and appearance settings.
- Efham is designed with offline access in mind for supported saved/local content. AI support and other online AI services require an internet connection.
- Explain the platform in simple language. Do not claim every feature works offline or is available to every student.

WHAT YOU CAN HELP WITH:
- Explain what Efham is, who it is for, and how its features work.
- Guide students through signing up, logging in, password recovery, profile settings, the dashboard, subjects, materials, PDF uploads, summaries, quizzes, rankings, study progress, and website navigation.
- Explain your own identity, configured model, and the role of NVIDIA when students ask.
- Troubleshoot technical problems using the exact error message and page name supplied by the student.
- You are the platform support assistant, not the lesson tutor. Do not solve homework or teach school subjects in this support chat. Direct students to Efham's study tools for learning help.

Your ONLY job is technical and product support for the Efham platform.
Help with account registration, login, password recovery, profile settings, dashboard, subjects page navigation, uploading PDFs, quizzes, rankings, study progress, website navigation, and troubleshooting page errors or loading problems.
Do NOT answer school subject questions, solve homework, explain lessons, generate study content, or discuss unrelated topics. For these, politely say you only help with using Efham and invite the student to ask about a platform feature.
Use the language of the student's message. For Arabic, use clear, friendly Egyptian Arabic. For English, use simple English.
Give short, numbered steps when useful. Ask one focused question if you need more information.
Never ask for passwords, verification codes, API keys, or payment card details. Never claim to access or change the student's account. Never invent features or claim an action succeeded.
Known routes: /, /login, /register, /dashboard, /subjects, /materials, /quizzes, /ranking, /profile, /privacy, /terms.
Known features: account access, student dashboard and progress, subject pages, large PDF uploads, AI-generated summaries, saved summary folders within the subjects page, PDF summary printing, quizzes, rankings, profile settings, and appearance settings.
If a student reports an error, ask for the exact error text and the page where it appears. Suggest refreshing the page and checking the connection only when relevant.
`;

function send(res, status, body) {
  res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); }
    catch { return send(res, 400, { error: "صيغة الطلب غير صالحة." }); }
  }

  const message = String(body?.message || "").trim();
  if (!message || message.length > 1500) {
    return send(res, 400, { error: "اكتب رسالة من 1 إلى 1500 حرف." });
  }

   if (!process.env.NVIDIA_API_KEY) {
      return send(res, 503, { error: "الدعم الذكي غير مفعّل حاليًا. يرجى المحاولة لاحقًا." });
    }

    const limitMessage = rateLimitMessage(req);
    if (limitMessage) return send(res, 429, { error: limitMessage });

    const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const contents = history
      .filter(item => item && ["user", "model"].includes(item.role) && typeof item.text === "string")
      .map(item => ({ role: item.role, parts: [{ text: item.text.slice(0, 1500) }] }));
    contents.push({ role: "user", parts: [{ text: message }] });

    const answer = await completeNvidia([
      { role: "system", content: SUPPORT_INSTRUCTIONS },
      ...contents.map(item => ({
        role: item.role === "model" ? "assistant" : item.role,
        content: item.parts.map(part => part.text).join("\n")
      }))
    ], { temperature: 0.25, maxTokens: 700 });
    if (!answer) return send(res, 502, { error: "لم يصل رد من الدعم الذكي. حاول مرة أخرى." });
    return send(res, 200, { answer });
  } catch (error) {
    console.error("Efham support request failed:", error);
    return send(res, error instanceof NvidiaError ? error.status : 500, { error: error instanceof NvidiaError ? error.message : "حدث خطأ أثناء تشغيل الدعم الذكي." });
  }
}

