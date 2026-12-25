const SUPABASE_URL = (process.env.SUPABASE_URL || "https://vxvedvozfyjgyvwutjdr.supabase.co").replace(/\/$/, "");
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || "";

module.exports = async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const secret = process.env.CRON_SECRET;
  const authorization = req.headers.authorization || "";
  if (!secret || authorization !== "Bearer " + secret) return res.status(401).json({ error: "Unauthorized" });
  if (!SERVICE_ROLE_KEY) {
    console.error("Missing SUPABASE_SERVICE_ROLE_KEY for section ranking cron.");
    return res.status(503).json({ error: "Cron is not configured." });
  }
  try {
    const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/refresh_study_section_rankings", {
      method: "POST",
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: "Bearer " + SERVICE_ROLE_KEY,
        "Content-Type": "application/json"
      },
      body: "{}",
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      console.error("Section ranking refresh failed", { status: response.status });
      return res.status(502).json({ error: "Ranking refresh failed." });
    }
    return res.status(200).json({ success: true, refreshedAt: new Date().toISOString() });
  } catch {
    return res.status(502).json({ error: "Ranking refresh failed." });
  }
};
