import { extractPdfText, summarizeText, askAboutText } from "./study-nvidia.mjs";
import { createStudyResponse } from "./study-response.mjs?v=visual-study-aids-20261224";
import { downloadSummaryReport, printSummaryReport } from "./summary-report.mjs?v=visual-study-aids-20261224";
await window.Auth.ready;
const currentUser = await window.Auth.getCurrentUser();
if (!currentUser) {
  window.location.replace("./login?next=%2Fai-study");
} else {
const el = id => document.getElementById(id);
const view = createStudyResponse(el("result"));
let busy = false, latestSummary = "";
const summaryTitle = () => "ملخص: " + (el("pdf").files[0]?.name || "المحاضرة").replace(/\.pdf$/i, "");
const clearSummaryDownload = () => { latestSummary = ""; el("summaryDownloads").hidden = true; };
const formStatus = message => { el("status").textContent = message; };
const setBusy = value => {
  busy = value;
  el("summary").disabled = el("ask").disabled = el("pdf").disabled = value;
};
el("pdf").addEventListener("change", async () => {
  clearSummaryDownload();
  const file = el("pdf").files[0];
  if (!file || busy) return;
  if (file.size > 500000000) { formStatus("الحد الأقصى للملف 500 ميجابايت."); return; }
  formStatus("");
  setBusy(true);
  view.start("جارٍ قراءة ملف PDF...");
  void window.AdminActivity?.record("pdf_extraction_started");
  try {
    el("text").value = await extractPdfText(file, view.progress);
    void window.AdminActivity?.record("pdf_extraction_completed");
    view.reset("تم استخراج النص. يمكنك الآن طلب ملخص أو طرح سؤال.");
  } catch (error) { void window.AdminActivity?.record("pdf_extraction_failed"); void window.AdminActivity?.record("system_error"); view.fail(error.message); }
  finally { setBusy(false); }
});
async function run(mode) {
  if (busy) return;
  const text = el("text").value.trim(), question = el("question").value.trim();
  if (!text) { formStatus("أضف نص المحاضرة أو ملف PDF أولًا."); return; }
  if (mode === "ask" && !question) { formStatus("اكتب سؤالك أولًا."); return; }
  formStatus("");
  clearSummaryDownload();
  setBusy(true);
  view.start("جارٍ الاتصال بالمساعد...");
  void window.AdminActivity?.record(mode === "summary" ? "summary_started" : "question_asked");
  try {
    const answer = mode === "summary"
      ? await summarizeText(text, view.progress, view.update)
      : await askAboutText(text, question, view.update);
    view.finish(answer);
    if (mode === "summary") void window.AdminActivity?.record("summary_completed");
    if (mode === "summary") {
      latestSummary = answer;
      el("summaryDownloads").hidden = false;
    }
  } catch (error) { void window.AdminActivity?.record(mode === "summary" ? "summary_failed" : "system_error"); void window.AdminActivity?.record("system_error"); view.fail(error.message); }
  finally { setBusy(false); }
}
el("summary").addEventListener("click", () => run("summary"));
el("ask").addEventListener("click", () => run("ask"));

el("downloadSummary").addEventListener("click", () => {
  if (!latestSummary) return;
  if (!downloadSummaryReport(summaryTitle(), latestSummary)) formStatus("تعذر تنزيل الملخص. حاول مرة أخرى.");
  else formStatus("تم تنزيل الملخص بتنسيق HTML؛ يمكنك طباعته أو حفظه بصيغة PDF.");
});
el("printSummary").addEventListener("click", () => {
  if (latestSummary && !printSummaryReport(summaryTitle(), latestSummary)) {
    formStatus("اسمح بفتح نافذة الملخص ثم اختر حفظ كملف PDF.");
  }
});

}
