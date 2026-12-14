const ALLOWED_EMAIL = "yoyo.mohammed.zakarea@gmail.com";
const SUPABASE_URL = "https://vxvedvozfyjgyvwutjdr.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVQfZlb6";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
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
The browser uses a Supabase publishable key. Never request or reveal service-role keys, database passwords, OAuth client secrets, or Gemini API keys.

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

export default async function handler(req, res) {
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

    if (!process.env.GEMINI_API_KEY) {
      return send(res, 503, { error: "لم يتم إعداد GEMINI_API_KEY في Vercel Environment Variables." });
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

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": process.env.GEMINI_API_KEY
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: WEBSITE_CONTEXT + "\n\nYour name is Neo. You are in a private test environment. Answer questions about this website using only the supplied context. Format answers clearly in Markdown, using short paragraphs, headings, and bullet lists when useful. Clearly label assumptions and unknowns. Never claim you inspected live source code." }]
          },
          contents: [{ role: "user", parts: [{ text: message }] }],
          generationConfig: { temperature: 0.25, maxOutputTokens: 1800 }
        })
      }
    );

    const geminiText = await geminiResponse.text();
    let data;
    try { data = JSON.parse(geminiText); }
    catch {
      console.error("Gemini returned a non-JSON response:", geminiText.slice(0, 500));
      return send(res, 502, { error: "أعاد Gemini استجابة غير مفهومة. حاول مرة أخرى لاحقًا." });
    }
    if (!geminiResponse.ok) {
      const detail = data?.error?.message || "Gemini API request failed.";
      return send(res, geminiResponse.status === 429 ? 429 : 502, { error: detail });
    }
    const answer = (data.candidates?.[0]?.content?.parts || [])
      .map(part => part.text || "")
      .join("\n")
      .trim();
    if (!answer) return send(res, 502, { error: "لم يُرجع Gemini إجابة نصية." });
    return send(res, 200, { answer, model: MODEL });
  } catch (error) {
    console.error("Private /test API error:", error);
    return send(res, 500, { error: "حدث خطأ داخلي أثناء الاتصال بالمساعد." });
  }
}
