import { getRequestIP } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isLockedOut, LOCK_WINDOW_MINUTES } from "./admin-lockout";

// Each admin area has one shared admin login (its desk email), opened by that area's code. It is never used with a password.


function callerIp(): string {
  try {
    return getRequestIP({ xForwardedFor: true }) ?? "";
  } catch {
    return "";
  }
}

/** True when too many wrong codes were typed recently. */
export async function adminCodeLocked(): Promise<boolean> {
  const since = new Date(Date.now() - LOCK_WINDOW_MINUTES * 60_000).toISOString();
  const ip = callerIp();
  const [mine, all] = await Promise.all([
    supabaseAdmin.from("admin_code_attempts").select("id", { count: "exact", head: true }).eq("ip", ip).gte("created_at", since),
    supabaseAdmin.from("admin_code_attempts").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  if (mine.error || all.error) throw new Error("This page could not load. Please try again.");
  return isLockedOut(mine.count ?? 0, all.count ?? 0);
}

export async function recordAdminCodeFailure(): Promise<void> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
  await supabaseAdmin.from("admin_code_attempts").delete().lt("created_at", cutoff);
  await supabaseAdmin.from("admin_code_attempts").insert({ ip: callerIp() });
}

/** Signs in the shared admin login and returns its session tokens for the browser. */
export async function startAdminSession(group: { id: string; desk_email: string }): Promise<{ access_token: string; refresh_token: string }> {
  const DESK_EMAIL = group.desk_email;
  const created = await supabaseAdmin.auth.admin.createUser({ email: DESK_EMAIL, email_confirm: true });
  if (created.error && created.error.code !== "email_exists") {
    console.error("admin login setup failed", created.error.message);
    throw new Error("Could not open the admin area. Please try again.");
  }
  const link = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: DESK_EMAIL });
  if (link.error || !link.data.user) {
    console.error("admin login link failed", link.error?.message);
    throw new Error("Could not open the admin area. Please try again.");
  }
  const role = await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: link.data.user.id, role: "admin", group_id: group.id }, { onConflict: "user_id,role", ignoreDuplicates: true });
  if (role.error) {
    console.error("admin role setup failed", role.error.message);
    throw new Error("Could not open the admin area. Please try again.");
  }
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Could not open the admin area. Please try again.");
  const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await anon.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
  if (error || !data.session) {
    console.error("admin login verify failed", error?.message);
    throw new Error("Could not open the admin area. Please try again.");
  }
  return { access_token: data.session.access_token, refresh_token: data.session.refresh_token };
}
