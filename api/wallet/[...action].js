const routes = {
  "summary": { handler: require("../../lib/wallet-actions/summary.js"), methods: ["GET"] },
  "prices": { handler: require("../../lib/wallet-actions/prices.js"), methods: ["GET"] },
  "quote-pdf": { handler: require("../../lib/wallet-actions/quote-pdf.js"), methods: ["POST"] },
  "confirm-pdf-quote": { handler: require("../../lib/wallet-actions/confirm-pdf-quote.js"), methods: ["POST"] },
  "recharge": { handler: require("../../lib/wallet-actions/recharge.js"), methods: ["POST"] },
  "refund": { handler: require("../../lib/wallet-actions/refund.js"), methods: ["POST"] },
  "admin": { handler: require("../../lib/wallet-actions/admin.js"), methods: ["POST"] }
};

// The hosting plan caps the number of serverless functions per deployment, so the whole
// credit wallet runs behind one catch-all route: /api/wallet/<action>.
module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const raw = (req.query || {}).action;
  const segments = Array.isArray(raw) ? raw : [raw].filter(Boolean);
  const action = segments.map(value => String(value).replace(/\.js$/, "")).join("/");
  const route = routes[action];
  if (!route) return res.status(404).json({ error: "خدمة المحفظة غير موجودة." });
  if (!route.methods.includes(req.method)) return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  return route.handler(req, res);
};

// PDF analysis downloads and parses a real document, so this router needs more time
// than the default function duration.
module.exports.config = { maxDuration: 300 };
