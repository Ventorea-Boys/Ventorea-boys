import { extractPdfText, summarizeText, askAboutText } from "./study-nvidia.mjs";
const el = id => document.getElementById(id);
let busy = false;
const progress = text => { el("status").textContent = text; };
const show = text => { el("result").textContent = text; };
el("pdf").addEventListener("change", async () => {
  const file = el("pdf").files[0];
  if (!file) return;
  if (file.size > 50 * 1024 * 1024) { progress("الحد الأقصى للملف 50 ميجابايت."); return; }
  busy = true;
  el("summary").disabled = el("ask").disabled = true;
  try { el("text").value = await extractPdfText(file, progress); progress("تم استخراج النص."); }
  catch (error) { progress(error.message); }
  finally { busy = false; el("summary").disabled = el("ask").disabled = false; }
});
async function run(mode) {
  if (busy) return;
  const text = el("text").value.trim(), question = el("question").value.trim();
  if (!text) { progress("أضف نص المحاضرة أو ملف PDF أولًا."); return; }
  if (mode === "ask" && !question) { progress("اكتب سؤالك أولًا."); return; }
  busy = true;
  el("summary").disabled = el("ask").disabled = true;
  show(""); progress("جارٍ الاتصال بالمساعد...");
  try {
    const answer = mode === "summary"
      ? await summarizeText(text, progress, show)
      : await askAboutText(text, question, show);
    show(answer); progress("اكتمل الرد.");
  } catch (error) { progress(error.message); }
  finally { busy = false; el("summary").disabled = el("ask").disabled = false; }
}
el("summary").addEventListener("click", () => run("summary"));
el("ask").addEventListener("click", () => run("ask"));
