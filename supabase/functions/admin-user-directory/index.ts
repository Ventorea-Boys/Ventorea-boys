import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const ADMIN_EMAILS = new Set(["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"]);
const PAGE_SIZE = 1000;
const ALLOWED_ORIGINS = new Set([
  "https://www.efham.pro",
  "https://efham.pro",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:5500"
]);

function headersFor(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin || "https://www.efham.pro",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
    "Vary": "Origin",
    "Content-Type": "application/json"
  };
}
function json(body: unknown, status = 200, origin = "") {
  return new Response(JSON.stringify(body), { status, headers: headersFor(origin) });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || "";
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "المصدر غير مسموح." }, 403, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: headersFor(origin) });
  if (req.method !== "POST") return json({ error: "طريقة الطلب غير مدعومة." }, 405, origin);

  const authorization = req.headers.get("Authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "");
  if (!token || token === authorization) return json({ error: "سجّل الدخول أولًا." }, 401, origin);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ error: "إعدادات الخدمة غير مكتملة." }, 500, origin);

  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: authData, error: authError } = await db.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "جلسة الدخول غير صالحة." }, 401, origin);
  if (!ADMIN_EMAILS.has((authData.user.email || "").trim().toLowerCase()))
    return json({ error: "ليس لديك صلاحية لعرض هذه البيانات." }, 403, origin);

  try {
    const authUsers: any[] = [];
    for (let page = 1; page <= 100; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: PAGE_SIZE });
      if (error) throw error;
      const batch = data.users || [];
      authUsers.push(...batch);
      if (batch.length < PAGE_SIZE) break;
      if (page === 100) throw new Error("User directory is over the supported page limit.");
    }

    const profiles = new Map<string, any>();
    for (let start = 0; ; start += PAGE_SIZE) {
      const { data, error } = await db.from("profiles").select("id,full_name,contact_phone,created_at")
        .range(start, start + PAGE_SIZE - 1);
      if (error) throw error;
      for (const row of data || []) profiles.set(row.id, row);
      if ((data || []).length < PAGE_SIZE) break;
    }

    const storageByUser = new Map<string, number>();
    for (let start = 0; ; start += PAGE_SIZE) {
      const { data, error } = await db.from("study_documents").select("user_id,file_size")
        .range(start, start + PAGE_SIZE - 1);
      if (error) throw error;
      for (const row of data || []) {
        const size = Number(row.file_size);
        if (row.user_id && Number.isFinite(size) && size > 0)
          storageByUser.set(row.user_id, (storageByUser.get(row.user_id) || 0) + size);
      }
      if ((data || []).length < PAGE_SIZE) break;
    }

    const users = authUsers.map((user) => {
      const profile = profiles.get(user.id);
      const metadata = user.user_metadata || {};
      return {
        id: user.id,
        full_name: profile?.full_name || metadata.full_name || metadata.name || user.email?.split("@")[0] || "طالب",
        email: user.email || "",
        phone: profile?.contact_phone || "",
        created_at: user.created_at || profile?.created_at || null,
        storage_used_bytes: storageByUser.get(user.id) || 0
      };
    });
    return json({ users }, 200, origin);
  } catch (error) {
    console.error("admin-user-directory failed", error instanceof Error ? error.message : "unknown");
    return json({ error: "تعذر تحميل قائمة المستخدمين." }, 500, origin);
  }
});
