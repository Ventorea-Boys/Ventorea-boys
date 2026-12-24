const { completeNvidia, NvidiaError, MODEL } = require("../lib/nvidia.cjs");
const ALLOWED_EMAIL = "yoyo.mohammed.zakarea@gmail.com";
const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6";
const recentRequests = new Map();

const WEBSITE_CONTEXT = `
You are Neo, the private development assistant for Efham (افهم), an Arabic educational platform.
Ownership: Ventorea Studios owns Ventorea Boys, and Ventorea Boys owns Efham.
Website: https://efham.pro
Use Modern Standard Arabic (الفصحى) by default. The website interface is Arabic and RTL.

Current repository: Ventorea-Boys/Ventorea-boys.
Frontend: HTML, CSS, vanilla JavaScript. Hosting: Vercel.
Backend services: Supabase Auth, PostgreSQL, Storage, and Edge Functions.
Supabase project ID: vxvedvozfyjgyvwutjdr, URL: https://vxvedvozfyjgyvwutjdr.supabase.co.
The browser uses a Supabase publishable key. Never request or reveal service-role keys, database passwords, OAuth client secrets, or NVIDIA API keys.

Known website routes:
- / : public landing page.
- /login and /register : account access.
- /dashboard : student dashboard and study statistics.
- /subjects : upload PDF lectures, choose a lecture, request a summary, ask AI questions, and generate an exam.
- /quizzes : quizzes.
- /ranking : public student rankings and progression.
- /profile : student profile.
- /privacy and /terms : policy pages.

Current learning flow:
1. A signed-in student uploads a PDF lecture.
2. PDFs are stored in the private Supabase Storage bucket study-pdfs.
3. Metadata is stored in public.study_documents.
4. The study-assistant Supabase Edge Function handles AI requests.
5. Students request summaries, ask questions, and generate exams from a selected lecture.
6. Exam attempts and results use Supabase tables, including exam_attempts and quiz_results.
7. Student ranking/progression uses student_rankings. Never trust scores sent by a browser. Server-side code must validate answers and calculate scores.
8. Answer keys must stay private on the server. Never return answer keys to the browser before submission.

Known data tables include profiles, quiz_results, student_rankings, study_documents, and exam_attempts. RLS is enabled. The study-pdfs bucket is private.

Intended commercial plan: students receive a trial, then the intended subscription price is 60 EGP for 3 months. Trial duration and payment integration still require confirmation.

Important limitations:
- Treat this context as a snapshot, not a live inspection of the repository or database.
- Do not claim to have read source files, checked database state, or executed changes unless tools actually did so.
- If asked about implementation details not listed here, say they need repository inspection.
- Do not invent features, routes, policies, prices, trial duration, or database columns.
- This /test tool is an isolated development playground. Do not modify student records or production data.
`;

function send(res, status, body) {
  res.status(status).json(body);
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") return send(res, 405, { error: "Method not allowed." });

  const authorization = req.headers.authorization || "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match) return send(res, 401, { error: "سجّل الدخول أولاً." });

  try {
    const userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${match[1]}` }
    });
    if (!userResponse.ok) return send(res, 401, { error: "انتهت جلسة الدخول. سجّل الدخول مرة أخرى." });
    const user = await userResponse.json();
    if ((user.email || "").toLowerCase() !== ALLOWED_EMAIL) {
      return send(res, 403, { error: "هذا القسم مخصص لحساب المطوّر المصرّح به فقط." });
    }

    const now = Date.now();
    const previous = recentRequests.get(user.id) || 0;
    if (now - previous < 1800) return send(res, 429, { error: "انتظر لحظة قبل إرسال طلب آخر." });
    recentRequests.set(user.id, now);

    if (!process.env.NVIDIA_API_KEY) {
      return send(res, 503, { error: "لم يتم إعداد NVIDIA_API_KEY في Vercel Environment Variables." });
    }

    let requestBody = req.body;
    if (typeof requestBody === "string") {
      try { requestBody = JSON.parse(requestBody); }
      catch { return send(res, 400, { error: "صيغة الطلب غير صالحة." }); }
    }
    const message = String(requestBody?.message || "").trim();
    if (!message || message.length > 6000) {
      return send(res, 400, { error: "اكتب رسالة من 1 إلى 6000 حرف." });
    }

    const answer = await completeNvidia([
      { role: "system", content: WEBSITE_CONTEXT + "\n\nYour name is Neo. Answer using only the supplied context. Format answers in clear Markdown and label unknowns." },
      { role: "user", content: message }
    ], { temperature: 0.25, maxTokens: 1800 });
    return send(res, 200, { answer, model: MODEL });
  } catch (error) {
    console.error("Private /test API error:", error);
    return send(res, error instanceof NvidiaError ? error.status : 500, { error: error instanceof NvidiaError ? error.message : "حدث خطأ داخلي أثناء الاتصال بالمساعد." });
  }
}

