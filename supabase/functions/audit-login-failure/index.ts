import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://www.efham.pro",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};

// Per-isolate throttle as a small abuse guard. Supabase Edge Functions may run
// in multiple isolates, so this is not a substitute for platform rate limiting.
const attempts = new Map<string, number[]>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

function maskEmail(value: string): string {
  const [local, domain] = value.split("@");
  const safeLocal = local.length <= 1 ? "*" : local[0] + "***";
  return safeLocal + "@" + domain;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: corsHeaders });

  try {
    const ip = (req.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
    const now = Date.now();
    const recent = (attempts.get(ip) || []).filter(time => now - time < WINDOW_MS);
    if (recent.length >= MAX_ATTEMPTS) {
      return new Response(JSON.stringify({ error: "Rate limit exceeded" }), { status: 429, headers: corsHeaders });
    }
    recent.push(now);
    attempts.set(ip, recent);

    const body = await req.json();
    const email = String(body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return new Response(JSON.stringify({ error: "Invalid email" }), { status: 400, headers: corsHeaders });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return new Response(JSON.stringify({ error: "Audit service unavailable" }), { status: 503, headers: corsHeaders });

    const adminClient = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await adminClient.from("admin_activity_logs").insert({
      user_id: null,
      event_type: "auth_failed",
      attempted_email: maskEmail(email)
    });
    if (error) throw error;
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: corsHeaders });
  } catch {
    return new Response(JSON.stringify({ error: "Could not record audit event" }), { status: 500, headers: corsHeaders });
  }
});
