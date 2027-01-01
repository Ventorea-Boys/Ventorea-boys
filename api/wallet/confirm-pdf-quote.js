const wallet = require("../../lib/wallet.cjs");
const { downloadStudyPdf, inspectPdf } = require("../../lib/pdf-analysis.cjs");

// Charge the exact server-calculated quote, then perform PDF extraction.
// Any processing failure triggers an automatic, idempotent refund.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }

  const quoteId = String(body.quote_id || "");
  if (!wallet.UUID_RE.test(quoteId)) {
    return wallet.json(res, 400, { error: "تسعيرة PDF غير صالحة." });
  }
  try {
    const confirmed = await wallet.rpc("wallet_confirm_quote", {
      p_user_id: user.id,
      p_quote_id: quoteId
    });
    const quote = confirmed.quote;
    try {
      const docs = await wallet.select(
        "study_documents",
        "select=id,storage_path,extracted_text&id=eq." + quote.document_id + "&user_id=eq." + user.id + "&limit=1"
      );
      const doc = docs[0];
      if (!doc || !doc.storage_path) throw new wallet.WalletError("المحاضرة غير متاحة للمعالجة.", 404, "document_not_found");

      let text = typeof doc.extracted_text === "string" ? doc.extracted_text.trim() : "";
      if (!text) {
        const bytes = await downloadStudyPdf(doc.storage_path);
        const info = await inspectPdf(bytes);
        text = info.text.trim();
        if (!text) throw new wallet.WalletError("الملف لا يحتوي على نص قابل للاستخراج. الملفات المصوّرة تحتاج OCR.", 400, "no_extractable_text");
        await wallet.patch(
          "study_documents",
          "id=eq." + doc.id + "&user_id=eq." + user.id,
          { extracted_text: text.slice(0, 300000), status: "ready", updated_at: new Date().toISOString() }
        );
      }
      return wallet.json(res, 200, {
        success: true,
        quote_id: quote.id,
        document_id: doc.id,
        credits: quote.credits,
        debited: !!confirmed.debited,
        extracted_chars: text.length
      });
    } catch (processingError) {
      let refunded = false;
      try {
        const result = await wallet.refund(user.id, quote.id, "فشل معالجة ملف PDF بعد الخصم");
        refunded = !!result?.refunded;
      } catch (refundError) {
        console.error("wallet pdf refund failed", refundError?.message || refundError);
      }
      try {
        await wallet.patch("wallet_quotes", "id=eq." + quote.id, { status: "failed" });
      } catch { /* keep the refund visible even if the quote status update fails */ }
      return wallet.json(res, processingError.status || 502, {
        error: processingError.message || "تعذر معالجة ملف PDF.",
        refunded
      });
    }
  } catch (error) {
    console.error("wallet confirm-pdf-quote failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تأكيد معالجة PDF." });
  }
};
