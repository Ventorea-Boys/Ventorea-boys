const { getDocumentProxy, extractText } = require("unpdf");
const wallet = require("./wallet.cjs");

const MAX_PDF_BYTES = 50 * 1024 * 1024; // matches subjects.js upload limit
const MAX_EXTRACTED_CHARS = 300000; // matches study-nvidia.mjs limits

async function downloadStudyPdf(storagePath) {
  if (!storagePath || typeof storagePath !== "string" || storagePath.length > 500) {
    throw new wallet.WalletError("مسار ملف المحاضرة غير صالح.", 400, "invalid_storage_path");
  }
  const safePath = storagePath.replace(/^\/+/, "").split("/").map(encodeURIComponent).join("/");
  const key = wallet.serviceKey();
  let response;
  try {
    response = await fetch(wallet.SUPABASE_URL + "/storage/v1/object/study-pdfs/" + safePath, {
      headers: { apikey: key, Authorization: "Bearer " + key },
      signal: AbortSignal.timeout(60000)
    });
  } catch {
    throw new wallet.WalletError("تعذر تنزيل ملف المحاضرة من التخزين.", 502, "pdf_download_failed");
  }
  if (!response.ok) {
    throw new wallet.WalletError("تعذر تنزيل ملف المحاضرة من التخزين.", 502, "pdf_download_failed");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.byteLength || bytes.byteLength > MAX_PDF_BYTES) {
    throw new wallet.WalletError("حجم ملف PDF غير مدعوم للمعالجة.", 400, "pdf_too_large");
  }
  return bytes;
}

async function inspectPdf(bytes) {
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes);
  } catch {
    throw new wallet.WalletError("ملف PDF تالف أو غير قابل للقراءة.", 400, "invalid_pdf");
  }
  try {
    const pageCount = Math.max(1, Math.floor(Number(pdf.numPages) || 1));
    let text = "";
    try {
      const result = await extractText(pdf, { mergePages: true });
      if (typeof result?.text === "string") text = result.text;
    } catch {
      // Scanned or unusual PDFs can fail text extraction; price them as OCR work.
      text = "";
    }
    const textChars = text.length;
    return {
      pageCount,
      textChars,
      text: text.slice(0, MAX_EXTRACTED_CHARS),
      requiresOcr: textChars < pageCount * 40
    };
  } finally {
    await pdf.destroy?.();
  }
}

module.exports = { downloadStudyPdf, inspectPdf, MAX_PDF_BYTES, MAX_EXTRACTED_CHARS };
