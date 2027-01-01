/* Shared test doubles for the Efham credit wallet.
   Routes every Supabase call the wallet makes and records debits/refunds so the
   suites can assert that credit amounts always come from the server side. */

const UUID = "11111111-1111-4111-8111-111111111111";

export function makePdfBytes(pageCount = 3, textPer = "Hello world from the efham wallet pricing test document.") {
  const objects = [];
  const add = body => { objects.push(body); return objects.length; };
  const fontId = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const pagesId = add(null);
  const pageIds = [];
  const contentIds = [];
  for (let index = 0; index < pageCount; index++) {
    const content = "BT /F1 12 Tf 72 720 Td (" + String(textPer).replace(/[()\\]/g, "") + ") Tj ET";
    contentIds.push(add("<< /Length " + Buffer.byteLength(content, "latin1") + " >>\nstream\n" + content + "\nendstream"));
    pageIds.push(add(null));
  }
  objects[pagesId - 1] = "<< /Type /Pages /Kids [" + pageIds.map(id => id + " 0 R").join(" ") + "] /Count " + pageCount + " >>";
  pageIds.forEach((pageId, index) => {
    objects[pageId - 1] = "<< /Type /Page /Parent " + pagesId + " 0 R /MediaBox [0 0 612 792] /Contents "
      + contentIds[index] + " 0 R /Resources << /Font << /F1 " + fontId + " 0 R >> >> >>";
  });
  const catalogId = add("<< /Type /Catalog /Pages " + pagesId + " 0 R >>");
  let out = "%PDF-1.4\n";
  const offsets = [];
  for (let index = 0; index < objects.length; index++) {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += (index + 1) + " 0 obj\n" + objects[index] + "\nendobj\n";
  }
  const xrefStart = Buffer.byteLength(out, "latin1");
  out += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets) out += String(offset).padStart(10, "0") + " 00000 n \n";
  out += "trailer\n<< /Size " + (objects.length + 1) + " /Root " + catalogId + " 0 R >>\nstartxref\n" + xrefStart + "\n%%EOF\n";
  return Buffer.from(out, "latin1");
}

export function jsonResponse() {
  let status = 0, payload = null;
  const headers = {};
  return {
    setHeader(key, value) { headers[key] = value; },
    getHeader(key) { return headers[key]; },
    status(value) { status = value; return this; },
    json(value) { payload = value; return this; },
    get statusCode() { return status; },
    get payload() { return payload; }
  };
}

export function createWalletDouble(options = {}) {
  const user = options.user || { id: UUID, email: "student@example.com" };
  const prices = options.prices || {
    ai_tutor: 2, ai_exams: 8, question_generator: 5, pdf_summaries: 6
  };
  const pdfPricing = options.pdfPricing || {
    id: true, base_credits: 2, size_step_mb: 5, size_credits_per_step: 2,
    pages_step: 10, pages_credits_per_step: 1, text_step_chars: 15000,
    text_credits_per_step: 1, ocr_surcharge: 5, ai_analysis_surcharge: 4, max_credits: 35
  };
  const packages = options.packages || [
    { id: 1, package_id: "starter", label_ar: "باقة البداية", credits: 100, price_egp: 49, enabled: true, sort_order: 1 }
  ];
  const documents = options.documents || [];
  const quotes = options.quotes || [];
  const pdfBytes = options.pdfBytes || makePdfBytes(12, "x".repeat(400));
  const state = {
    debits: [], refunds: [], rpcs: [], patches: [], inserts: [], quotes: [...quotes],
    transactions: options.transactions || [],
    creditRows: Object.entries(prices).map(([feature_key, credits]) => ({
      feature_key, credits, enabled: true, label_ar: feature_key
    }))
  };
  const charged = new Map();
  let balance = options.balance ?? 200;

  async function fetchImpl(url, options = {}) {
    const target = String(url);
    const body = options.body ? JSON.parse(options.body) : null;
    if (target.includes("/auth/v1/user")) {
      return user ? Response.json(user) : Response.json({ error: "invalid" }, { status: 401 });
    }
    if (target.includes("/rpc/consume_ai_api_rate_limit")) return Response.json(true);
    if (target.includes("/storage/v1/object/study-pdfs/")) {
      return new Response(pdfBytes, { headers: { "Content-Type": "application/pdf" } });
    }
    if (target.includes("/rest/v1/wallet_pricing_config")) {
      if (options.method === "PATCH") { state.patches.push({ table: "wallet_pricing_config", body }); return Response.json(state.creditRows); }
      return Response.json(state.creditRows);
    }
    if (target.includes("/rest/v1/wallet_pdf_pricing_config")) {
      if (options.method === "PATCH") { state.patches.push({ table: "wallet_pdf_pricing_config", body }); return Response.json([pdfPricing]); }
      return Response.json([pdfPricing]);
    }
    if (target.includes("/rest/v1/wallet_recharge_packages")) return Response.json(packages);
    if (target.includes("/rest/v1/wallet_transactions")) {
      if (options.method === "PATCH") return Response.json([]);
      const query = new URL(target).searchParams;
      const rows = state.transactions.filter(row =>
        (!query.get("kind") || row.kind === query.get("kind").replace("eq.", "")) &&
        (!query.get("status") || row.status === query.get("status").replace("eq.", "")) &&
        (!query.get("reference_id") || row.reference_id === query.get("reference_id").replace("eq.", "")));
      return Response.json(rows.map(row => ({
        id: row.id, user_id: row.user_id, kind: row.kind, status: row.status, amount: row.amount,
        feature_key: row.feature_key, reference_id: row.reference_id, created_at: row.created_at,
        free_delta: row.free_delta ?? 0, paid_delta: row.paid_delta ?? 0, balance_after: row.balance_after ?? 0,
        day_key: row.day_key, description: row.description, metadata: row.metadata
      })));
    }
    if (target.includes("/rest/v1/wallet_recharge_requests")) return Response.json([]);
    if (target.includes("/rest/v1/study_documents")) {
      if (options.method === "PATCH") { state.patches.push({ table: "study_documents", body }); return Response.json(documents); }
      return Response.json(documents);
    }
    if (target.includes("/rest/v1/wallet_quotes")) {
      if (options.method === "PATCH") {
        state.patches.push({ table: "wallet_quotes", body });
        const wanted = new URL(target).searchParams.get("status");
        if (wanted === "eq.pending") for (const row of state.quotes) if (row.status === "pending") row.status = "expired";
        return Response.json(state.quotes);
      }
      if (!options.method || options.method === "GET") {
        const query = new URL(target).searchParams;
        const status = query.get("status");
        return Response.json(state.quotes.filter(row => !status || row.status === status.replace("eq.", "")));
      }
      state.inserts.push({ table: "wallet_quotes", body: body?.[0] ?? body });
      const source = body?.[0] ?? body;
      const row = {
        id: "22222222-2222-4222-8222-222222222222",
        credits: source.credits, tier: source.tier, status: "pending",
        expires_at: new Date(Date.now() + 1800000).toISOString(),
        breakdown: source.breakdown, document_id: source.document_id, user_id: source.user_id
      };
      state.quotes.push(row);
      return Response.json([row]);
    }
    if (target.includes("/rpc/wallet_debit")) {
      state.debits.push(body);
      const key = body.p_user_id + ":" + body.p_reference_id;
      if (charged.has(key)) return Response.json({ debited: false, amount: charged.get(key), balance });
      const row = state.creditRows.find(x => x.feature_key === body.p_feature_key);
      const amount = body.p_amount;
      if (balance < amount) {
        return Response.json({ message: "insufficient_credits: available " + balance + ", required " + amount }, { status: 400 });
      }
      if (row && row.credits !== amount) {
        return Response.json({ message: "price_mismatch" }, { status: 400 });
      }
      charged.set(key, amount);
      balance -= amount;
      return Response.json({ debited: true, amount, balance, free_credits: balance, paid_credits: 0 });
    }
    if (target.includes("/rpc/wallet_refund")) {
      state.refunds.push(body);
      if (!charged.has(body.p_user_id + ":" + body.p_reference_id)) return Response.json({ refunded: false, reason: "no_active_debit" });
      const key = body.p_user_id + ":" + body.p_reference_id;
      if (!charged.has(key)) return Response.json({ refunded: false, reason: "no_active_debit" });
      const released = charged.get(key);
      charged.delete(key);
      balance += released;
      return Response.json({ refunded: true, amount: released, balance });
    }
    if (target.includes("/rpc/wallet_ensure_and_grant_daily")) {
      return Response.json({
        user_id: body.p_user_id, balance, free_credits: balance, paid_credits: 0,
        daily_allowance: 100, free_credit_cap: 200, last_daily_reward_date: "2027-01-01",
        next_refresh_at: "2027-01-02T00:00:00+02:00", today_granted: 0
      });
    }
    if (target.includes("/rpc/wallet_confirm_quote")) {
      state.rpcs.push({ name: "wallet_confirm_quote", body });
      const stored = state.quotes.find(x => x.id === body.p_quote_id);
      if (!stored) return Response.json({ message: "quote_not_found" }, { status: 400 });
      if (stored.status === "confirmed") return Response.json({ quote: stored, debited: false });
      if (stored.status !== "pending") return Response.json({ message: "quote_unavailable" }, { status: 400 });
      const key = body.p_user_id + ":" + stored.id;
      if (balance < stored.credits) return Response.json({ message: "insufficient_credits: available " + balance }, { status: 400 });
      balance -= stored.credits;
      charged.set(key, stored.credits);
      state.debits.push({ p_user_id: body.p_user_id, p_amount: stored.credits, p_feature_key: "pdf_processing", p_reference_id: stored.id });
      stored.status = "confirmed";
      return Response.json({ quote: stored, debited: true, debit: { amount: stored.credits } });
    }
    if (target.includes("/rpc/wallet_create_recharge_request")) {
      state.rpcs.push({ name: "wallet_create_recharge_request", body });
      const pkg = packages.find(p => p.package_id === body.p_package_id);
      if (!pkg) return Response.json({ message: "recharge_package_unavailable" }, { status: 400 });
      return Response.json({ request: { id: "33333333-3333-4333-8333-333333333333", package_id: pkg.package_id, credits: pkg.credits, status: "pending" }, transaction: { id: "44444444-4444-4444-8444-444444444444", kind: "recharge", status: "pending" } });
    }
    if (target.includes("/rpc/wallet_resolve_recharge_request")) {
      state.rpcs.push({ name: "wallet_resolve_recharge_request", body });
      return Response.json({ request: { id: body.p_request_id, status: body.p_approve ? "approved" : "rejected" } });
    }
    throw new Error("Unexpected wallet test request: " + target);
  }

  return {
    fetchImpl, state, user,
    get balance() { return balance; },
    setBalance(value) { balance = value; }
  };
}

/* Response double for the streaming study endpoint (SSE). */
export function streamResponse() {
  const listeners = {};
  const response = {
    statusCode: 200,
    headersSent: false,
    destroyed: false,
    closed: false,
    chunks: [],
    headers: {},
    setHeader(key, value) { this.headers[key] = value; },
    on(event, handler) { (listeners[event] ||= []).push(handler); return this; },
    emit(event) { for (const handler of listeners[event] || []) handler(); return this; },
    write(chunk) { this.headersSent = true; this.chunks.push(Buffer.from(chunk).toString("utf8")); return true; },
    end() { this.closed = true; },
    status(value) { this.statusCode = value; return this; },
    json(value) { this.payload = value; return this; },
    get body() { return this.payload; }
  };
  return response;
}
