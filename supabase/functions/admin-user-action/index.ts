import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";

const ADMINS = new Set(["yoyo.mohammed.zakarea@gmail.com", "alielbar615@gmail.com"]);
const ORIGINS = new Set(["https://efham.pro", "https://www.efham.pro", "http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:5500"]);
const headers = (origin: string) => ({ "Access-Control-Allow-Origin": origin || "https://www.efham.pro", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Cache-Control": "no-store", "Vary": "Origin", "Content-Type": "application/json" });
const reply = (data: unknown, status: number, origin: string) => new Response(JSON.stringify(data), { status, headers: headers(origin) });

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin") || "";
  if (origin && !ORIGINS.has(origin)) return reply({ error: "Origin not allowed." }, 403, origin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed." }, 405, origin);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply({ error: "Sign in required." }, 401, origin);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Server configuration missing." }, 500, origin);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: auth, error: authErr } = await db.auth.getUser(token);
  if (authErr || !auth.user) return reply({ error: "Invalid session." }, 401, origin);
  if (!ADMINS.has((auth.user.email || "").trim().toLowerCase())) return reply({ error: "Admin access required." }, 403, origin);

  try {
    const body = await req.json();
    const action = String(body.action || "");
    if (action === "history") {
      const { data, error } = await db.from("admin_moderation_logs").select("id,actor_id,target_user_id,action,reason,metadata,created_at").order("created_at", { ascending: false }).limit(200);
      if (error) throw error;
      return reply({ success: true, logs: data || [] }, 200, origin);
    }
    const targetId = String(body.user_id || "");
    const reason = String(body.reason || "").trim().slice(0, 1000);
    if (!targetId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId))
      return reply({ error: "Choose a valid user." }, 400, origin);
    if (targetId === auth.user.id) return reply({ error: "You cannot moderate your own admin account." }, 400, origin);
    if (!["warn", "temp_ban", "permanent_ban", "unban", "deactivate", "reactivate", "delete"].includes(action))
      return reply({ error: "Unsupported action." }, 400, origin);
    if (action !== "delete" && action !== "unban" && !reason) return reply({ error: "A reason is required." }, 400, origin);
    const { data: target, error: targetErr } = await db.auth.admin.getUserById(targetId);
    if (targetErr || !target.user) return reply({ error: "User not found." }, 404, origin);
    if (ADMINS.has((target.user.email || "").trim().toLowerCase())) return reply({ error: "Admin accounts are protected." }, 400, origin);
    const revokeSessions = async () => {
      const { error } = await db.rpc("admin_revoke_user_sessions", { target_user_id: targetId });
      if (error) throw error;
    };

    let metadata: Record<string, unknown> = {};
    if (action === "warn") {
      const message = String(body.message || reason).trim().slice(0, 1000);
      if (message.length < 3) return reply({ error: "Warning message is too short." }, 400, origin);
      const { error } = await db.from("user_warnings").insert({ user_id: targetId, message, created_by: auth.user.id });
      if (error) throw error;
      metadata = { message };
    } else if (action === "temp_ban") {
      const days = Number(body.days);
      if (![1, 3, 7, 14, 30, 90].includes(days)) return reply({ error: "Choose a supported ban duration." }, 400, origin);
      await revokeSessions();
      const { error } = await db.auth.admin.updateUserById(targetId, { ban_duration: `${days * 24}h` });
      if (error) throw error;
      metadata = { days };
    } else if (action === "permanent_ban" || action === "deactivate") {
      await revokeSessions();
      const { error } = await db.auth.admin.updateUserById(targetId, { ban_duration: "876000h" });
      if (error) throw error;
      if (action === "deactivate") {
        const { error: dbErr } = await db.from("user_moderation").upsert({ user_id: targetId, status: "deactivated", reason, updated_by: auth.user.id, updated_at: new Date().toISOString() });
        if (dbErr) throw dbErr;
      }
    } else if (action === "unban" || action === "reactivate") {
      const { error } = await db.auth.admin.updateUserById(targetId, { ban_duration: "none" });
      if (error) throw error;
      if (action === "reactivate") {
        const { error: dbErr } = await db.from("user_moderation").upsert({ user_id: targetId, status: "active", reason: null, updated_by: auth.user.id, updated_at: new Date().toISOString() });
        if (dbErr) throw dbErr;
      }
    } else if (action === "delete") {
      if (body.confirmation !== "DELETE") return reply({ error: "Explicit DELETE confirmation is required." }, 400, origin);
      await revokeSessions();
      const { error } = await db.auth.admin.deleteUser(targetId, false);
      if (error) throw error;
      metadata = { deleted: true };
    }
    const { error: logErr } = await db.from("admin_moderation_logs").insert({ actor_id: auth.user.id, target_user_id: targetId, action, reason: reason || null, metadata });
    if (logErr) throw logErr;
    return reply({ success: true, action }, 200, origin);
  } catch (error) {
    console.error("admin-user-action failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: error instanceof Error ? error.message : "Action failed." }, 500, origin);
  }
});
