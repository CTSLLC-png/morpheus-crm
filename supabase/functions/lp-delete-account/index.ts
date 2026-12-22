// =============================================================================
// Legacy Path: lp-delete-account (Supabase Edge Function, Deno)
//
// POST /functions/v1/lp-delete-account
//   Headers: Authorization: Bearer <Supabase user access token>
//   Body:    { "confirm": "DELETE" }
//   200 ->   { deleted: true }
//   401 ->   missing/invalid JWT      403 -> not a Legacy Path customer account
//
// Lets a customer delete their own account from the phone app (Apple 5.1.1(v)
// and Google Play both require this). Only the caller's own account can be
// deleted: the user id comes from the verified token, never from the request.
//
// Purchase records stay, because tax law requires them. lp_purchases.user_id
// blocks removing the auth row, so buyers are soft-deleted: Supabase scrambles
// the email and closes the sign-in, and the purchase row keeps a valid key.
//
// Staff, trainer and participant accounts are refused: they hold records from
// other Nguzo modules and are closed by an administrator.
//
// Deploy with JWT verification ON. Env is provided by Supabase.
// =============================================================================

import { createClient } from "npm:@supabase/supabase-js@2";

const env = (name: string): string => {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing required env var ${name}`);
  return v;
};

const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), {
  auth: { persistSession: false, autoRefreshToken: false },
});

const json = (body: unknown, status: number): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// No CORS headers on purpose: only the phone app calls this, not web pages.
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return json({ error: "unauthorized" }, 401);

  const { data, error } = await admin.auth.getUser(token);
  if (error || !data?.user) return json({ error: "unauthorized" }, 401);
  const user = data.user;

  const body = await req.json().catch(() => null);
  if (body?.confirm !== "DELETE") return json({ error: "confirmation_required" }, 400);
  if (user.app_metadata?.role !== "lp_customer") return json({ error: "not_a_customer_account" }, 403);

  try {
    // Plans reference intakes, so plans go first.
    for (const table of ["lp_plans", "lp_intakes", "lp_family_members", "lp_attribution", "lp_profiles"]) {
      const { error: e } = await admin.from(table).delete().eq("user_id", user.id);
      if (e) throw new Error(`${table}: ${e.message}`);
    }
    const { count, error: pe } = await admin
      .from("lp_purchases")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id);
    if (pe || count === null) throw new Error(`lp_purchases: ${pe?.message ?? "no count"}`);

    const { error: de } = await admin.auth.admin.deleteUser(user.id, count > 0);
    if (de) throw de;
    return json({ deleted: true }, 200);
  } catch (err) {
    console.error("lp-delete-account failed", {
      userId: user.id,
      message: err instanceof Error ? err.message : String(err),
    });
    return json({ error: "delete_failed" }, 500);
  }
});
