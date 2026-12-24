import { extractPdfText, summarizeText, askAboutText } from "./study-nvidia.mjs";
import { createStudyResponse } from "./study-response.mjs?v=visual-study-aids-20261224";
import { downloadSummaryReport, printSummaryReport } from "./summary-report.mjs?v=visual-study-aids-20261224";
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
  if (file.size > 50 * 1024 * 1024) { formStatus("الحد الأقصى للملف 50 ميجابايت."); return; }
  formStatus("");
  setBusy(true);
  view.start("جارٍ قراءة ملف PDF...");
  try {
    el("text").value = await extractPdfText(file, view.progress);
    view.reset("تم استخراج النص. يمكنك الآن طلب ملخص أو طرح سؤال.");
  } catch (error) { view.fail(error.message); }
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
  try {
    const answer = mode === "summary"
      ? await summarizeText(text, view.progress, view.update)
      : await askAboutText(text, question, view.update);
    view.finish(answer);
    if (mode === "summary") {
      latestSummary = answer;
      el("summaryDownloads").hidden = false;
    }
  } catch (error) { view.fail(error.message); }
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
