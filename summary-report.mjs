import { renderStudyMarkdown } from "./study-response.mjs?v=visual-study-aids-20261224";

const styles = [
"@page{size:A4;margin:18mm}*{box-sizing:border-box}body{margin:0;color:#17233b;background:#f2f5fb;font-family:Tahoma,Arial,sans-serif;line-height:1.9}",
".sheet{max-width:850px;min-height:100vh;margin:24px auto;padding:54px 62px;background:#fff;box-shadow:0 18px 60px #152b5017}",
".hero{position:relative;overflow:hidden;padding:30px 34px;border-radius:20px;background:linear-gradient(130deg,#10284b,#234e87 65%,#207f8c);color:#fff}",
".hero:after{content:\"\";position:absolute;width:200px;height:200px;border:1px solid #ffffff38;border-radius:50%;top:-105px;left:-45px;box-shadow:0 0 0 28px #ffffff0d,0 0 0 60px #ffffff09}",
".brand{font-weight:700;letter-spacing:.03em;color:#d6f5ff}.brand-mark{display:inline-grid;place-items:center;width:34px;height:34px;margin-inline-end:7px;border-radius:11px;background:#fff;color:#1a5d83}",
".hero h1{position:relative;z-index:1;margin:20px 0 6px;font-size:28px;line-height:1.5}.date{color:#d6e6fa;font-size:13px}.content{padding:22px 8px 8px}",
".content h2,.content h3,.content h4{color:#194e78;line-height:1.55;margin:1.45em 0 .55em;break-after:avoid}.content h2{font-size:22px;border-right:4px solid #37a3a0;padding-right:12px}.content h3{font-size:18px}",
+".content p{margin:.65em 0}.content ul,.content ol{padding-inline-start:1.5em}.content li{padding-inline-start:4px;margin:.35em 0}.content strong{color:#123d66}",
+".content blockquote{margin:1em 0;padding:12px 18px;border-right:4px solid #42a6a1;background:#edf8f7;border-radius:8px}",
+".content table{width:100%;border-collapse:collapse;margin:18px 0;font-size:14px}.content th,.content td{border:1px solid #dce4ef;padding:9px 11px;text-align:right}.content th{background:#edf4fc;color:#214b78}.content tr:nth-child(even) td{background:#fafcff}",
+".content pre{padding:14px;background:#f3f6fa;border-radius:10px;white-space:pre-wrap;direction:ltr;text-align:left}.content code{font-family:Consolas,monospace}.content hr{border:0;border-top:1px solid #dbe5f1;margin:24px 0}",
+".flow-figure{margin:18px 0;padding:14px;border:1px solid #dbe5f1;border-radius:14px;background:#f7f9fd}.study-response-flow-figure figcaption{margin:0 0 11px;color:#64748b;font-size:13px;font-weight:700}.study-response-flow{display:flex;direction:rtl;align-items:stretch;justify-content:center;gap:8px;flex-wrap:wrap}.study-response-flow-node{display:flex;align-items:center;justify-content:center;gap:8px;flex:1 1 125px;min-height:62px;padding:11px 14px;border:1px solid #dbe5f1;border-radius:12px;background:#fff;font-weight:700;text-align:center}.study-response-flow-step{display:grid;place-items:center;flex:0 0 24px;width:24px;height:24px;border-radius:50%;background:#3478f6;color:#fff;font-size:12px}.study-response-flow-arrow{align-self:center;color:#3478f6;font-size:1.5rem;font-weight:800}.footer{margin-top:40px;padding-top:14px;border-top:1px solid #e4eaf2;color:#70809a;font-size:12px;text-align:center}.study-response-math-block{overflow-wrap:anywhere;text-align:center;margin:1em 0}",
+"@media(max-width:700px){.sheet{margin:0;padding:18px;box-shadow:none}.hero{padding:24px 20px}.hero h1{font-size:23px}.study-response-flow{display:grid;grid-template-columns:1fr;gap:6px}.study-response-flow-node{min-height:0}.study-response-flow-arrow{justify-self:center;font-size:0}.study-response-flow-arrow::before{content:"↓";font-size:1.15rem}}@media print{body{background:#fff}.sheet{max-width:none;min-height:0;margin:0;padding:0;box-shadow:none}.hero{print-color-adjust:exact;-webkit-print-color-adjust:exact}.content h2,.content h3{break-after:avoid}.content table,.content blockquote,.study-response-flow-figure{break-inside:avoid}.footer{margin-top:24px}}"
+].join("");
+
+function escapeHtml(value) {
+  return String(value).replace(/[&<>"']/g, character => ({
+    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
+  })[character]);
+}
+
+function safeFilename(title) {
+  const stem = String(title || "ملخص إفهم").replace(/\.pdf$/i, "")
+    .replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 90);
+  return stem || "ملخص-إفهم";
+}
+
+function renderBody(body) {
+  const content = document.createElement("main");
+  renderStudyMarkdown(String(body || ""), content);
+  return content.innerHTML;
+}
+
+function buildReport(title, content) {
+  const safeTitle = escapeHtml(title);
+  const date = new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });
+  return '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">' +
+    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + safeTitle +
+    '</title><style>' + styles + '</style></head><body><article class="sheet">' +
+    '<header class="hero"><div class="brand"><span class="brand-mark">إ</span>إفهم · ملخص دراسي</div>' +
+    '<h1>' + safeTitle + '</h1><div class="date">ملخص منظم للمراجعة · ' + date +
+    '</div></header><main class="content">' + content +
+    '</main><footer class="footer">إفهم · خطوة أوضح لفهم الدرس</footer></article></body></html>';
+}
+
+export function downloadSummaryReport(title, body) {
+  try {
+    const blob = new Blob(["\uFEFF", buildReport(title, renderBody(body))], { type: "text/html;charset=utf-8" });
+    const url = URL.createObjectURL(blob);
+    const link = document.createElement("a");
+    link.href = url; link.download = safeFilename(title) + ".html"; link.hidden = true;
+    document.body.append(link); link.click(); link.remove();
+    setTimeout(() => URL.revokeObjectURL(url), 1500);
+    return true;
+  } catch { return false; }
+}
+
+export function printSummaryReport(title, body) {
+  const popup = window.open("", "_blank", "width=900,height=700");
+  if (!popup) return false;
+  try {
+    popup.onload = () => { popup.focus(); popup.print(); };
+    popup.document.open(); popup.document.write(buildReport(title, renderBody(body))); popup.document.close();
+    return true;
+  } catch { popup.close(); return false; }
+}

