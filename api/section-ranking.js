const SUPABASE_URL = (process.env.SUPABASE_URL || "https://vxvedvozfyjgyvwutjdr.supabase.co").replace(/\/$/, "");
const PUBLISHABLE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY || "sb_publishable_zRfjGQZLDcNwgVIJuB61xQ_BVfZlb6";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  if (req.method !== "GET") return res.status(405).json({ error: "طريقة الطلب غير مدعومة." });
  try {
    const response = await fetch(
      SUPABASE_URL + "/rest/v1/study_section_rankings?select=section_key,section_title,student_count,usage_count,updated_at&order=usage_count.desc,student_count.desc&limit=30",
      { headers: { apikey: PUBLISHABLE_KEY, Authorization: "Bearer " + PUBLISHABLE_KEY }, signal: AbortSignal.timeout(8000) }
    );
    if (!response.ok) {
      console.error("Section ranking read failed", { status: response.status });
      return res.status(503).json({ error: "التصنيف غير متاح حاليًا." });
    }
    const rows = await response.json();
    return res.status(200).json({ rankings: rows, updatedAt: rows[0]?.updated_at || null });
  } catch {
    return res.status(503).json({ error: "تعذر تحميل التصنيف حاليًا." });
  }
};
