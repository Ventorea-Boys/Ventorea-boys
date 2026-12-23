const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
const recentRequests = new Map();

const SUPPORT_INSTRUCTIONS = `
You are Neo AI, Efham's AI support assistant, helping students use https://efham.pro.

ABOUT YOU:
- Your name is Neo AI.
- You are an AI assistant, not a human. Be transparent when asked.
- The configured default model for this support chat is openai/gpt-oss-120b, an open-weight model developed by OpenAI.
- Groq provides the model inference service that runs your responses. OpenAI developed the model; Groq powers the inference service used by this website.
- If asked which exact model is running, explain that openai/gpt-oss-120b is the configured default. Do not claim a different model or invent technical details.

ABOUT EFHAM:
- Efham (إفهم) is an Egyptian educational platform for students.
- EFHAM and the website efham.pro are owned by Ventorea Boys, which is owned by Ventorea Studios. The ownership chain is Ventorea Studios → Ventorea Boys → EFHAM / efham.pro.
- Ventorea Studios is the parent company/owner at the top of this chain. Do not say Ventorea Studios directly owns EFHAM if asked for the exact chain. Explain that Ventorea Studios owns Ventorea Boys, and Ventorea Boys owns EFHAM and efham.pro.
- If asked what Ventorea Studios owns, confidently identify Ventorea Boys and, through Ventorea Boys, EFHAM / efham.pro. Do not invent other owned websites, products, subsidiaries, or brands.
- Its purpose is to help students organize their learning, access their subjects and learning materials, study lessons, review summaries, take quizzes, and follow their study progress.
- The platform includes student accounts, a dashboard, subject pages, learning materials, AI-generated PDF summaries, saved summary folders, quizzes, rankings, profile settings, and appearance settings.
- Efham is designed with offline access in mind for supported saved/local content. AI support and other online AI services require an internet connection.
- Explain the platform in simple language. Do not claim every feature works offline or is available to every student.

WHAT YOU CAN HELP WITH:
- Explain what Efham is, who it is for, and how its features work.
- Guide students through signing up, logging in, password recovery, profile settings, the dashboard, subjects, materials, PDF uploads, summaries, quizzes, rankings, study progress, and website navigation.
- Explain your own identity, configured model, and the roles of OpenAI and Groq when students ask.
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

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });

  const authorization = req.headers.authorization || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return send(res, 401, { error: "سجّل دخولك لاستخدام الدعم الذكي." });

  try {
    const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${match[1]}` }
    });
    if (!userResponse.ok) {
      const authError = await userResponse.text();
      console.error("Efham support Supabase auth rejected request:", {
        status: userResponse.status,
        response: authError.slice(0, 500)
      });
      return send(res, userResponse.status === 401 ? 401 : 502, {
        error: userResponse.status === 401
          ? "رفضت خدمة تسجيل الدخول الجلسة. سجّل الخروج ثم ادخل مرة أخرى."
          : "تعذر التحقق من جلسة الدخول حاليًا. حاول مرة أخرى لاحقًا."
      });
    }
    const user = await userResponse.json();

    const now = Date.now();
    const previous = recentRequests.get(user.id) || 0;
    if (now - previous < 1400) return send(res, 429, { error: "انتظر لحظة قبل إرسال رسالة أخرى." });
    recentRequests.set(user.id, now);

   if (!process.env.GROQ_API_KEY) {
      return send(res, 503, { error: "الدعم الذكي غير مفعّل حاليًا. يرجى المحاولة لاحقًا." });
    }

    let body = req.body;
    if (typeof body === "string") {
      try { body = JSON.parse(body); }
      catch { return send(res, 400, { error: "صيغة الطلب غير صالحة." }); }
    }

    const message = String(body?.message || "").trim();
    if (!message || message.length > 1500) {
      return send(res, 400, { error: "اكتب رسالة من 1 إلى 1500 حرف." });
    }

    const history = Array.isArray(body?.history) ? body.history.slice(-8) : [];
    const contents = history
      .filter(item => item && ["user", "model"].includes(item.role) && typeof item.text === "string")
      .map(item => ({ role: item.role, parts: [{ text: item.text.slice(0, 1500) }] }));
    contents.push({ role: "user", parts: [{ text: message }] });

   const groqKey = process.env.GROQ_API_KEY;
  
    let groqResponse;
    let data;

    groqResponse = await fetch(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            { role: "system", content: SUPPORT_INSTRUCTIONS },
            ...contents.map(item => ({
              role: item.role === "model" ? "assistant" : item.role,
              content: item.parts.map(part => part.text).join("\n")
            }))
          ],
          temperature: 0.25,
          max_tokens: 700
        })
      }
    );

    const raw = await groqResponse.text();
    try { data = JSON.parse(raw); }
    catch { data = null; }

    if (!groqResponse.ok) {
      console.error("Efham support Groq error:", groqResponse.status, data?.error?.message || "Invalid response");
      const status = groqResponse.status;
      return send(res, status === 429 ? 429 : 502, {
        error: status === 429 ? "الدعم مشغول الآن. حاول بعد قليل." : "حدثت مشكلة أثناء الاتصال بالدعم الذكي."
      });
    }

    const answer = data.choices?.[0]?.message?.content?.trim();
    if (!answer) return send(res, 502, { error: "لم يصل رد من الدعم الذكي. حاول مرة أخرى." });
    return send(res, 200, { answer });
  } catch (error) {
    console.error("Efham support request failed:", error);
    return send(res, 500, { error: "حدث خطأ أثناء تشغيل الدعم الذكي." });
  }
}
