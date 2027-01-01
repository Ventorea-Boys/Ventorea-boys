import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { extractText, getDocumentProxy } from "https://esm.sh/unpdf@1.2.2";
import { BATCH_SIZE, selectExamExcerpt, parseExamBatch, publicQuestions } from "./exam.mjs";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const SITE = "https://www.efham.pro";

async function generateBatch(text: string, count: number, previous: any[], total: number, authHeader: string, billing: any = {}) {
  const response = await fetch(SITE + "/api/nvidia-exam", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: authHeader },
    body: JSON.stringify({
      text: selectExamExcerpt(text, previous.length, total),
      count, previousQuestions: previous.map(q => q.question),
      // The wallet charges once per operation id and refunds it automatically
      // when a batch fails, so every batch of one exam shares the same id.
      purpose: billing.purpose || "ai_exams", operation_id: billing.operation_id || ""
    }),
    signal: AbortSignal.timeout(135000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !Array.isArray(data.questions))
    throw new Error(data.error || "تعذر إنشاء دفعة الأسئلة من NVIDIA.");
  return parseExamBatch(JSON.stringify({ questions: data.questions }), count, previous);
}

function progress(attempt: any, questions: any[]) {
  const total = Number(attempt.question_count);
  const complete = questions.length === total;
  return json({
    attempt_id: attempt.id, title: attempt.title, total, generated_count: questions.length,
    complete, ...(complete ? { questions: publicQuestions(questions) } : {})
  });
}

async function readLegacyPdf(db: any, doc: any) {
  if (Number(doc.file_size) > 20 * 1024 * 1024)
    throw new Error("أعد تحميل الصفحة لاستخدام معالجة ملفات PDF الكبيرة الجديدة.");
  const { data: pdfFile, error } = await db.storage.from("study-pdfs").download(doc.storage_path);
  if (error || !pdfFile) throw new Error("تعذر تنزيل ملف المحاضرة.");
  const pdf = await getDocumentProxy(new Uint8Array(await pdfFile.arrayBuffer()));
  try {
    const result = await extractText(pdf, { mergePages: true });
    if (typeof result.text !== "string" || !result.text.trim())
      throw new Error("الملف لا يحتوي على نص قابل للاستخراج. ملفات PDF المصورة تحتاج OCR.");
    return result.text.slice(0, 60000);
  } finally { await pdf.destroy(); }
}

async function legacyStudy(mode: string, text: string, question: string, authHeader: string, operationId = "") {
  const response = await fetch(SITE + "/api/nvidia-study", {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: authHeader },
    body: JSON.stringify({ mode, text, question, operation_id: operationId }), signal: AbortSignal.timeout(105000)
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "تعذر الاتصال بـ NVIDIA.");
  }
  const raw = await response.text();
  let answer = "", done = false;
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (payload === "[DONE]") { done = true; continue; }
    if (!payload) continue;
    const event = JSON.parse(payload);
    if (typeof event.choices?.[0]?.delta?.content === "string") answer += event.choices[0].delta.content;
  }
  if (!done || !answer.trim()) throw new Error("لم يكتمل رد NVIDIA. حاول مرة أخرى.");
  return answer.trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "طريقة الطلب غير مدعومة." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "سجّل الدخول أولًا." }, 401);
  const db = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data: authData, error: authError } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (authError || !authData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401);
  const userId = authData.user.id;

  try {
    const body = await req.json();
    const mode = String(body.mode || "");
    if (mode === "exam-cancel") {
      const attemptId = String(body.attempt_id || "");
      const { data: attempt, error } = await db.from("exam_attempts").select("id,title,question_count")
        .eq("id", attemptId).eq("user_id", userId).eq("status", "in_progress").single();
      if (error || !attempt) return json({ error: "محاولة الاختبار غير متاحة." }, 404);
      const { data: key, error: keyError } = await db.from("exam_answer_keys").select("questions")
        .eq("attempt_id", attemptId).eq("user_id", userId).single();
      if (keyError || !key || !Array.isArray(key.questions))
        return json({ error: "تعذر تحميل الاختبار." }, 500);
      if (key.questions.length === Number(attempt.question_count)) return progress(attempt, key.questions);
      // The student never saw a complete exam, so give the credits back. The wallet
      // service refuses a second refund for the same operation id.
      const cancelOperation = /^[A-Za-z0-9:_-]{8,160}$/.test(String(body.operation_id || "")) ? String(body.operation_id) : "";
      if (cancelOperation) {
        await fetch(url + "/rest/v1/rpc/wallet_refund", {
          method: "POST",
          headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey, "Content-Type": "application/json" },
          body: JSON.stringify({ p_user_id: userId, p_reference_id: cancelOperation, p_reason: "إلغاء إنشاء الاختبار" })
        }).catch(() => {});
      }
      const { error: deleteKeyError } = await db.from("exam_answer_keys").delete()
        .eq("attempt_id", attemptId).eq("user_id", userId);
      if (deleteKeyError) return json({ error: "تعذر إلغاء إنشاء الاختبار." }, 500);
      const { error: deleteError } = await db.from("exam_attempts").delete().eq("id", attemptId).eq("user_id", userId);
      if (deleteError) return json({ error: "تعذر إلغاء إنشاء الاختبار." }, 500);
      return json({ cancelled: true });
    }
    if (mode === "submit" || mode === "abandon") {
      const attemptId = String(body.attempt_id || "");
      const { data: attempt, error: attemptError } = await db.from("exam_attempts").select("*").eq("id", attemptId).eq("user_id", userId).eq("status", "in_progress").single();
      if (attemptError || !attempt) return json({ error: "الاختبار غير متاح أو تم إغلاقه بالفعل." }, 409);
      const { data: keyRow, error: keyError } = await db.from("exam_answer_keys").select("questions").eq("attempt_id", attemptId).eq("user_id", userId).single();
      if (keyError || !keyRow) return json({ error: "تعذر العثور على مفتاح إجابات الاختبار." }, 500);
      const questions = Array.isArray(keyRow.questions) ? keyRow.questions : [];
      if (questions.length !== Number(attempt.question_count)) {
        if (mode !== "abandon") return json({ error: "لم يكتمل إنشاء الاختبار بعد." }, 409);
        await db.from("exam_answer_keys").delete().eq("attempt_id", attemptId).eq("user_id", userId);
        await db.from("exam_attempts").delete().eq("id", attemptId).eq("user_id", userId);
        return json({ success: true, cancelled: true });
      }
      let correct = 0, percentage = 0, status = "abandoned";
      let feedback: any[] = [];
      if (mode === "submit") {
        const answers = Array.isArray(body.answers) ? body.answers : [];
        correct = questions.reduce((sum: number, q: any, index: number) => sum + (Number.isInteger(answers[index]) && answers[index] >= 0 && answers[index] <= 3 && answers[index] === q.correct_index ? 1 : 0), 0);
        percentage = Math.round(correct / Math.max(1, questions.length) * 100);
        status = "completed";
        feedback = questions.map((q: any, index: number) => {
          const selected = Number.isInteger(body.answers?.[index]) ? body.answers[index] : -1;
          const correctIndex = Number(q.correct_index);
          const options = Array.isArray(q.options) ? q.options.map(String) : [];
          return { question: String(q.question || ""), options, selected_index: selected, correct_index: correctIndex, is_correct: selected === correctIndex, correct_answer: options[correctIndex] || "الإجابة الصحيحة غير متاحة", explanation: String(q.explanation || "لم يتوفر تفسير لهذا السؤال."), ...((typeof q.example === "string" || typeof q.visual === "string") ? { example: String(q.example || q.explanation || ""), visual: String(q.visual || "") } : {}) };
        });
      }
      await db.from("exam_attempts").update({ status, correct_count: mode === "submit" ? correct : 0, answered_count: mode === "submit" ? questions.length : 0, score_percentage: percentage, finished_at: new Date().toISOString() }).eq("id", attemptId).eq("user_id", userId);
      await db.from("quiz_results").insert({ user_id: userId, quiz_id: attemptId, subject_id: attempt.document_id, title: mode === "abandon" ? attempt.title + " (منسحب)" : attempt.title, score: mode === "submit" ? correct : 0, total: attempt.question_count, percentage, completed_at: new Date().toISOString() });
      const { data: ranking } = await db.from("student_rankings").select("level_points").eq("user_id", userId).maybeSingle();
      const oldPoints = Number(ranking?.level_points || 0);
      const nextPoints = mode === "submit" ? (percentage >= 60 ? oldPoints + 1 : oldPoints) : Math.max(0, oldPoints - 1);
      await db.from("student_rankings").update({ level_points: nextPoints, level: 1 + Math.floor(nextPoints / 5), updated_at: new Date().toISOString() }).eq("user_id", userId);
      await db.from("exam_answer_keys").delete().eq("attempt_id", attemptId);
      return json({ success: true, score: percentage, correct, total: questions.length, status, feedback: mode === "submit" ? feedback : [] });
    }

    if (mode === "exam" || mode === "exam-continue") {
      const text = typeof body.text === "string" ? body.text.trim() : "";
      if (!text || text.length > 300000) return json({ error: "تعذر قراءة نص المحاضرة أو تجاوز الحجم 300000 حرف. أعد تحميل الصفحة." }, 400);
      let attempt: any = null, previous: any[] = [], doc: any = null;
      let total: number;
      if (mode === "exam") {
        total = Number(body.question_count);
        if (!Number.isInteger(total) || total < 1 || total > 200)
          return json({ error: "عدد الأسئلة يجب أن يكون بين 1 و200." }, 400);
        const { data, error } = await db.from("study_documents").select("id,title")
          .eq("id", String(body.document_id || "")).eq("user_id", userId).single();
        if (error || !data) return json({ error: "المحاضرة غير موجودة في حسابك." }, 404);
        doc = data;
      } else {
        const { data, error } = await db.from("exam_attempts").select("id,document_id,title,question_count")
          .eq("id", String(body.attempt_id || "")).eq("user_id", userId).eq("status", "in_progress").single();
        if (error || !data) return json({ error: "محاولة الاختبار غير متاحة." }, 404);
        attempt = data;
        total = Number(attempt.question_count);
        const { data: key, error: keyError } = await db.from("exam_answer_keys").select("questions")
          .eq("attempt_id", attempt.id).eq("user_id", userId).single();
        if (keyError || !key || !Array.isArray(key.questions))
          return json({ error: "تعذر تحميل دفعة الاختبار السابقة." }, 500);
        previous = key.questions;
        const offset = Number(body.offset);
        if (!Number.isInteger(offset) || offset < 0 || offset > previous.length)
          return json({ error: "ترتيب دفعة الاختبار غير صالح." }, 400);
        if (offset < previous.length || previous.length >= total) return progress(attempt, previous);
      }
      const count = Math.min(BATCH_SIZE, total - previous.length);
      const billing = {
        purpose: String(body.purpose || "") === "question_generator" ? "question_generator" : "ai_exams",
        operation_id: /^[A-Za-z0-9:_-]{8,160}$/.test(String(body.operation_id || "")) ? String(body.operation_id) : ""
      };
      const batch = await generateBatch(text, count, previous, total, auth, billing);
      const questions = [...previous, ...batch];
      if (!attempt) {
        const title = "اختبار: " + String(doc.title || "المحاضرة").replace(/\.pdf$/i, "");
        const { data, error } = await db.from("exam_attempts")
          .insert({ user_id: userId, document_id: doc.id, title, question_count: total, status: "in_progress" })
          .select("id,title,question_count").single();
        if (error || !data) return json({ error: "تعذر بدء محاولة الاختبار." }, 500);
        attempt = data;
        const { error: keyError } = await db.from("exam_answer_keys")
          .insert({ attempt_id: attempt.id, user_id: userId, questions });
        if (keyError) {
          await db.from("exam_attempts").delete().eq("id", attempt.id).eq("user_id", userId);
          return json({ error: "تعذر حفظ الاختبار." }, 500);
        }
      } else {
        const { error } = await db.from("exam_answer_keys").update({ questions })
          .eq("attempt_id", attempt.id).eq("user_id", userId);
        if (error) return json({ error: "تعذر حفظ دفعة الاختبار." }, 500);
      }
      return progress(attempt, questions);
    }
    if (mode === "summary" || mode === "ask") {
      const { data: doc, error } = await db.from("study_documents").select("*")
        .eq("id", String(body.document_id || "")).eq("user_id", userId).single();
      if (error || !doc) return json({ error: "المحاضرة غير موجودة في حسابك." }, 404);
      const question = String(body.question || "").slice(0, 4000);
      if (mode === "ask" && !question.trim()) return json({ error: "اكتب سؤالك أولًا." }, 400);
      const text = await readLegacyPdf(db, doc);
      const operationId = /^[A-Za-z0-9:_-]{8,160}$/.test(String(body.operation_id || "")) ? String(body.operation_id) : "";
      const result = await legacyStudy(mode, text, question, auth, operationId);
      if (mode === "summary") await db.from("study_documents")
        .update({ summary: result, status: "ready", updated_at: new Date().toISOString() }).eq("id", doc.id);
      return json({ result });
    }
    return json({ error: "نوع الطلب غير معروف." }, 400);
  } catch (error) {
    console.error("study-assistant request failed", error instanceof Error ? error.message : "unknown");
    return json({ error: error instanceof Error ? error.message : "حدث خطأ أثناء معالجة الطلب." }, 502);
  }
});

