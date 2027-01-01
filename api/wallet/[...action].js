const routes = {
  "summary": { handler: require("../../lib/wallet-actions/summary.js"), methods: ["GET"] },
  "prices": { handler: require("../../lib/wallet-actions/prices.js"), methods: ["GET"] },
  "quote-pdf": { handler: require("../../lib/wallet-actions/quote-pdf.js"), methods: ["POST"] },
  "confirm-pdf-quote": { handler: require("../../lib/wallet-actions/confirm-pdf-quote.js"), methods: ["POST"] },
  "recharge": { handler: require("../../lib/wallet-actions/recharge.js"), methods: ["POST"] },\n  "custom-recharge": { handler: require("../../lib/wallet-actions/custom-recharge.js"), methods: ["POST"] },
  "refund": { handler: require("../../lib/wallet-actions/refund.js"), methods: ["POST"] },
  "admin": { handler: require("../../lib/wallet-actions/admin.js"), methods: ["POST"] }
};

function normalizeAction(value) {
  const values = Array.isArray(value) ? value : [value].filter(Boolean);
  return values
    .flatMap(item => String(item).split("/"))
    .map(item => {
      try { return decodeURIComponent(item); }
      catch { return item; }
    })
    .map(item => item.replace(/\\.js$/i, ""))
    .filter(Boolean)
    .join("/");
}

function actionFromUrl(req) {
  const pathname = new URL(req.url || "/", "https://efham.invalid").pathname;
  const prefix = "/api/wallet/";
  if (!pathname.startsWith(prefix)) return "";
  return normalizeAction(pathname.slice(prefix.length));
}

// The hosting plan caps the number of serverless functions per deployment, so the whole
// credit wallet runs behind one catch-all route: /api/wallet/<action>.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");

  const queryAction = normalizeAction((req.query || {}).action);
  const action = queryAction || actionFromUrl(req);
  const route = routes[action];

  if (!route) {
    console.warn("Unknown wallet action", {
      queryAction: queryAction || null,
      requestPath: String(req.url || "").split("?")[0]
    });
    return res.status(404).json({ error: "خدمة المحفظة غير موجودة." });
  }

  if (!route.methods.includes(req.method)) {
    return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  }

  return route.handler(req, res);
};

// PDF analysis downloads and parses a real document, so this router needs more time
// than the default function duration.
module.exports.config = { maxDuration: 300 };
