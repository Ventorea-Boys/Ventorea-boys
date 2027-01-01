const wallet = require("../../lib/wallet.cjs");
const { downloadStudyPdf, inspectPdf } = require("../../lib/pdf-analysis.cjs");

// Server-side PDF analysis and dynamic credit quote. File metrics come only
// from the stored file, never from the browser.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return wallet.json(res, 405, { error: "طريقة الطلب غير مدعومة." });
  const user = await wallet.authenticate(req, res);
  if (!user) return;
  let body;
  try { body = wallet.readBody(req); }
  catch (error) { return wallet.json(res, 400, { error: error.message }); }

  const documentId = String(body.document_id || "");
  if (!wallet.UUID_RE.test(documentId)) {
    return wallet.json(res, 400, { error: "اختر محاضرة PDF صالحة." });
  }
  try {
    const docs = await wallet.select(
      "study_documents",
      "select=id,title,file_size,storage_path&id=eq." + documentId + "&user_id=eq." + user.id + "&limit=1"
    );
    const doc = docs[0];
    if (!doc || !doc.storage_path) {
      return wallet.json(res, 404, { error: "المحاضرة غير موجودة في حسابك." });
    }
    const bytes = await downloadStudyPdf(doc.storage_path);
    const metrics = await inspectPdf(bytes);
    const config = await wallet.getPdfConfig();
    const prices = await wallet.getFeaturePrices();
    const quoteMetrics = {
      ...metrics,
      fileSizeBytes: Number(doc.file_size) || bytes.byteLength
    };
    const calculated = wallet.calculatePdfQuote(quoteMetrics, config);

    // A document is only paid for processing once. Later AI features on the same
    // file reuse the confirmed quote instead of charging the student again.
    const paidQuotes = await wallet.select(
      "wallet_quotes",
      "select=*&user_id=eq." + user.id + "&document_id=eq." + documentId + "&status=eq.confirmed&order=confirmed_at.desc&limit=1"
    );
    if (paidQuotes[0]) {
      return wallet.json(res, 200, {
        already_paid: true,
        prices,
        quote: {
          id: paidQuotes[0].id,
          document_id: documentId,
          document_title: doc.title,
          credits: paidQuotes[0].credits,
          tier: paidQuotes[0].tier,
          breakdown: paidQuotes[0].breakdown?.parts || [],
          metrics: {
            file_size_bytes: paidQuotes[0].breakdown?.file_size_bytes ?? (Number(doc.file_size) || 0),
            page_count: paidQuotes[0].breakdown?.page_count || 0,
            text_chars: paidQuotes[0].breakdown?.text_chars || 0,
            requires_ocr: !!paidQuotes[0].breakdown?.requires_ocr
          },
          expires_at: paidQuotes[0].expires_at,
          status: paidQuotes[0].status
        }
      });
    }

    // A fresh pending quote supersedes any older pending quote for this document.
    await wallet.patch(
      "wallet_quotes",
      "user_id=eq." + user.id + "&document_id=eq." + documentId + "&status=eq.pending",
      { status: "expired" }
    );

    const row = await wallet.insert("wallet_quotes", {
      user_id: user.id,
      document_id: documentId,
      credits: calculated.credits,
      tier: calculated.tier,
      breakdown: {
        parts: calculated.breakdown,
        file_size_bytes: quoteMetrics.fileSizeBytes,
        page_count: calculated.pageCount,
        text_chars: calculated.textChars,
        requires_ocr: calculated.requiresOcr,
        capped: calculated.capped
      }
    });

    return wallet.json(res, 200, {
      already_paid: false,
      prices,
      quote: {
        id: row.id,
        document_id: documentId,
        document_title: doc.title,
        credits: row.credits,
        tier: row.tier,
        breakdown: calculated.breakdown,
        metrics: {
          file_size_bytes: quoteMetrics.fileSizeBytes,
          page_count: calculated.pageCount,
          text_chars: calculated.textChars,
          requires_ocr: calculated.requiresOcr
        },
        expires_at: row.expires_at,
        status: row.status
      }
    });
  } catch (error) {
    console.error("wallet quote-pdf failed", error?.message || error);
    return wallet.json(res, error.status || 502, { error: error.message || "تعذر تحليل ملف PDF وتسعيره." });
  }
};
