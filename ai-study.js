import { extractPdfText, summarizeText, askAboutText } from "./study-nvidia.mjs";
import { createStudyResponse } from "./study-response.mjs?v=20261224-mathfix";
const el = id => document.getElementById(id);
const view = createStudyResponse(el("result"));
let busy = false;
const formStatus = message => { el("status").textContent = message; };
const setBusy = value => {
  busy = value;
  el("summary").disabled = el("ask").disabled = el("pdf").disabled = value;
};
el("pdf").addEventListener("change", async () => {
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
  setBusy(true);
  view.start("جارٍ الاتصال بالمساعد...");
  try {
    const answer = mode === "summary"
      ? await summarizeText(text, view.progress, view.update)
      : await askAboutText(text, question, view.update);
    view.finish(answer);
  } catch (error) { view.fail(error.message); }
  finally { setBusy(false); }
}
el("summary").addEventListener("click", () => run("summary"));
el("ask").addEventListener("click", () => run("ask"));
