const PDF_MODULE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.mjs";
const PDF_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.mjs";
const CHUNK_SIZE = 18000;

export async function extractPdfText(file, onProgress = () => {}) {
  if (!file || typeof file.arrayBuffer !== "function") throw new Error("اختر ملف PDF أولًا.");
  const pdfjs = await import(PDF_MODULE);
  pdfjs.GlobalWorkerOptions.workerSrc = PDF_WORKER;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  try {
    for (let n = 1; n <= pdf.numPages; n++) {
      onProgress("قراءة الصفحة " + n + " من " + pdf.numPages + "...");
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => typeof item.str === "string" ? item.str : "").filter(Boolean).join(" "));
    }
  } finally {
    await pdf.destroy();
  }
  const text = pages.join("\n\n").trim();
  if (!text) throw new Error("الملف لا يحتوي على نص قابل للاستخراج. الملفات المصورة تحتاج إلى OCR.");
  if (text.length > 300000) throw new Error("المحاضرة طويلة جدًا. قسّمها إلى ملفات أقصر لتلخيصها.");
  return text;
}

export function splitText(text, size = CHUNK_SIZE) {
  const parts = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      const boundary = text.lastIndexOf(" ", end);
      if (boundary > start + size * 0.8) end = boundary;
    }
    const part = text.slice(start, end).trim();
    if (part) parts.push(part);
    start = end;
    while (start < text.length && /\s/.test(text[start])) start++;
  }
  return parts;
}

export async function readCompletion(response, onText = () => {}, onSources = () => {}) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "تعذر الاتصال بالمساعد.");
  }
  if (!response.body) throw new Error("لم يصل رد من المساعد.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "", answer = "", doneMarker = false;
  const consume = line => {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (payload === "[DONE]") { doneMarker = true; return; }
    if (!payload) return;
    let event;
    try { event = JSON.parse(payload); }
    catch { throw new Error("وصلت استجابة غير مكتملة من المساعد."); }
    if (event.error) throw new Error("تعذر إكمال الرد من المساعد.");
    if (Array.isArray(event.efham_sources)) { onSources(event.efham_sources); return; }
    const delta = event.choices?.[0]?.delta?.content;
    if (typeof delta === "string") { answer += delta; onText(answer); }
  };
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) consume(line.replace(/\r$/, ""));
      if (doneMarker) { await reader.cancel(); break; }
      if (done) break;
    }
    if (buffer) consume(buffer.replace(/\r$/, ""));
  } finally { reader.releaseLock(); }
  if (!answer.trim()) throw new Error("لم ينتج المساعد إجابة نصية. حاول مرة أخرى.");
  if (!doneMarker) throw new Error("انقطع الرد قبل اكتماله. حاول مرة أخرى.");
  return answer.trim();
}

async function getStudyAccessToken(client, forceRefresh = false) {
  let session = null;
  if (!forceRefresh) {
    const { data, error } = await client.auth.getSession();
    if (error) console.warn("Could not read the current study session:", error.message);
    session = data?.session || null;
  }
  const expiresSoon = !session?.expires_at || session.expires_at * 1000 <= Date.now() + 60000;
  if (forceRefresh || !session?.access_token || expiresSoon) {
    const { data, error } = await client.auth.refreshSession();
    if (error || !data?.session?.access_token) {
      throw new Error("انتهت جلسة الدخول. سجّل الدخول مرة أخرى.");
    }
    session = data.session;
  }
  return session.access_token;
}

export async function requestNvidia(mode, text, question = "", onText = () => {}, lesson = null, onSources = () => {}) {
  try {
    const client = window.SupabaseClient;
    if (!client?.auth) throw new Error("سجّل الدخول لاستخدام المساعد الدراسي.");
    await window.Auth?.ready;
    let token = await getStudyAccessToken(client);
    const makeRequest = accessToken => fetch("/api/nvidia-study", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + accessToken
      },
      body: JSON.stringify({ mode, text, question, lesson }), signal: AbortSignal.timeout(285000)
    });
    let response = await makeRequest(token);
    if (response.status === 401) {
      token = await getStudyAccessToken(client, true);
      response = await makeRequest(token);
    }
    return await readCompletion(response, onText, onSources);
  } catch (error) {
    if (error?.name === "TimeoutError" || error?.name === "AbortError")
      throw new Error("انتهت مهلة الرد. حاول مرة أخرى.");
    throw error;
  }
}

export async function summarizeText(text, onProgress = () => {}, onText = () => {}) {
  if (!text.trim() || text.length > 300000) throw new Error("أدخل نصًا لا يتجاوز 300000 حرف.");
  let parts = splitText(text);
  for (let round = 0; parts.length > 1 && round < 8; round++) {
    const notes = [];
    // Run two independent sections at a time. Keep results in source order.
    for (let i = 0; i < parts.length; i += 2) {
      const batch = parts.slice(i, i + 2);
      onProgress("تلخيص الأجزاء " + (i + 1) + " إلى " + (i + batch.length) + " من " + parts.length + "...");
      const batchNotes = await Promise.all(
        batch.map(part => requestNvidia("summary-notes", part))
      );
      notes.push(...batchNotes);
    }
    parts = splitText(notes.join("\n\n"), 14000);
  }
  if (parts.length !== 1) throw new Error("المادة طويلة على عملية التلخيص الحالية. قسّم PDF إلى فصول أصغر ثم أعد المحاولة.");
  onProgress("جارٍ إعداد الملخص النهائي...");
  return requestNvidia("summary-final", parts[0], "", onText);
}

export function selectContext(text, question) {
  if (text.length <= 55000) return text;
  const words = [...new Set(question.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2))];
  const parts = splitText(text, 12000).map((part, index) => ({
    part, index, score: words.reduce((n, word) => n + (part.toLowerCase().includes(word) ? 1 : 0), 0)
  }));
  const selected = parts.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, 4);
  return selected.sort((a, b) => a.index - b.index).map(x => x.part).join("\n\n");
}

export async function askAboutText(text, question, onText = () => {}) {
  if (!question.trim() || question.length > 4000) throw new Error("اكتب سؤالًا لا يتجاوز 4000 حرف.");
  return requestNvidia("ask", selectContext(text, question), question, onText);
}
