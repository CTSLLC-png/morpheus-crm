// =============================================================================
// Legacy Path: create-checkout (Supabase Edge Function, Deno)
//
// POST /functions/v1/create-checkout
//   Headers: Authorization: Bearer <Supabase user access token>
//   Body:    none (or {}), since the price is fixed server-side
//   200 ->   { url: string, sessionId: string, promo: string | null, amountCents: number }
//   401 ->   missing/invalid JWT
//   409 ->   { error: "already_purchased" } (the user already has lifetime access)
//
// Creates a Stripe Checkout Session (mode=payment) for the lifetime-access
// price, LIST_PRICE_CENTS below ($5 since Dec 9, 2026). The DB is NOT written
// here; stripe-webhook is the only writer of lp_purchases, so access is granted
// only on a verified Stripe event.
//
// PRICE: STRIPE_PRICE_ID identifies the Legacy Path product (and its Managed
// Payments tax code). If that price's amount equals LIST_PRICE_CENTS it is used
// as is; otherwise the session charges LIST_PRICE_CENTS on the same product
// with inline price_data. So the price is set here, in code, and a $5 Stripe
// price can be swapped in later (set STRIPE_PRICE_ID and EXPECTED_PRICE_CENTS
// to 500) without another code change.
//
// SALES: a sale in SALES below whose window contains the current server time
// replaces the list price with the sale amount (same Stripe product, so the
// Managed Payments tax code still applies). The window is checked on the
// server, so a sale turns itself off when it ends even if the site still shows
// the banner. Sessions are tagged metadata.promo = <code> for reporting.
//
// Required env (supabase secrets set ...):
//   STRIPE_SECRET_KEY        restricted key rk_test_... / rk_live_... (Checkout Sessions write;
//                            Prices, Payment Intents, Charges read)
//   STRIPE_PRICE_ID          price_... (one-time USD price on the Legacy Path product;
//                            currently the original $20.00 price, used to find the product)
//   CHECKOUT_SUCCESS_URL     e.g. https://legacy.morpheuscr.com/purchase/success
//   CHECKOUT_CANCEL_URL      e.g. https://legacy.morpheuscr.com/purchase/cancel
//   ALLOWED_ORIGINS          comma-separated, e.g. https://legacy.morpheuscr.com
// Optional:
//   MANAGED_PAYMENTS         defaults to "true". Stripe Managed Payments = Stripe is
//                            merchant of record: it calculates, collects, files and
//                            remits sales tax in every state, handles fraud and
//                            disputes, and emails receipts. Must be activated at
//                            dashboard.stripe.com/settings/managed-payments, and the
//                            product needs an eligible tax code (we use
//                            txcd_10103000, SaaS - personal use; confirm with a CPA).
//   ALLOW_PROMOTION_CODES    "true" to show the promo-code box (beta comps)
//   EXPECTED_PRICE_CENTS     amount of STRIPE_PRICE_ID; defaults to 2000; guards against a
//                            mis-set price id. It is NOT the amount charged.
//   SALES_DISABLED           "true" to switch every sale off immediately
// Provided automatically by Supabase:
//   SUPABASE_URL, SUPABASE_ANON_KEY
// =============================================================================

import Stripe from "npm:stripe@22.6.2";
import { createClient } from "npm:@supabase/supabase-js@2";

const APP_TAG = "legacy-path";
const ORG_ID = "ctsllc";

// ── Sales ────────────────────────────────────────────────────────────────────
// Keep in step with LP_SALES in src/legacy/sale.js and public/legacy/sale.js.
interface Sale {
  code: string;        // tag written to Stripe metadata and shown on checkout
  label: string;       // customer-facing name
  amountCents: number; // sale price in cents
  startsAt: string;    // ISO instant, inclusive
  endsAt: string;      // ISO instant, exclusive
}

// The everyday lifetime-access price, in cents. Keep in step with
// LIST_PRICE_CENTS in src/legacy/sale.js and public/legacy/sale.js.
const LIST_PRICE_CENTS = 500;

// No sale is scheduled. (Cyber Monday, Nov 30, 2026, ran at $5 and has ended.)
const SALES: Sale[] = [];

const SALES_DISABLED = Deno.env.get("SALES_DISABLED") === "true";

function activeSale(now = Date.now()): Sale | null {
  if (SALES_DISABLED) return null;
  return SALES.find((s) => now >= Date.parse(s.startsAt) && now < Date.parse(s.endsAt)) ?? null;
}

function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing required env var ${name}`);
  return value;
}

const STRIPE_SECRET_KEY = requireEnv("STRIPE_SECRET_KEY");
const STRIPE_PRICE_ID = requireEnv("STRIPE_PRICE_ID");
const CHECKOUT_SUCCESS_URL = requireEnv("CHECKOUT_SUCCESS_URL");
const CHECKOUT_CANCEL_URL = requireEnv("CHECKOUT_CANCEL_URL");
const SUPABASE_URL = requireEnv("SUPABASE_URL");
const SUPABASE_ANON_KEY = requireEnv("SUPABASE_ANON_KEY");
const ALLOWED_ORIGINS = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);
const ALLOW_PROMOTION_CODES = Deno.env.get("ALLOW_PROMOTION_CODES") === "true";
const EXPECTED_PRICE_CENTS = Number(Deno.env.get("EXPECTED_PRICE_CENTS") ?? "2000");
const MANAGED_PAYMENTS = (Deno.env.get("MANAGED_PAYMENTS") ?? "true") !== "false";

// Pinned API version. Managed Payments needs 2025-03-31.basil or later.
// Keep this equal to the webhook endpoint's API version in the Dashboard.
const stripe = new Stripe(STRIPE_SECRET_KEY, {
  apiVersion: "2026-08-26.dahlia",
  httpClient: Stripe.createFetchHttpClient(),
  appInfo: { name: "legacy-path-create-checkout" },
});

function corsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin !== null && ALLOWED_ORIGINS.includes(origin);
  return {
    "Access-Control-Allow-Origin": allowed ? origin : ALLOWED_ORIGINS[0] ?? "",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...corsHeaders(origin) },
  });
}

/** Adds the Stripe session placeholder to the success URL so the app can show a receipt. */
function withSessionPlaceholder(url: string): string {
  const u = new URL(url);
  // Stripe replaces the literal {CHECKOUT_SESSION_ID}; do not URL-encode it.
  const sep = u.search ? "&" : "?";
  return `${u.toString()}${sep}session_id={CHECKOUT_SESSION_ID}`;
}

let verifiedProductId: string | null = null;

/** Checks the base price once and returns its product id (reused for sale prices). */
async function assertPriceIsExpected(): Promise<string> {
  if (verifiedProductId) return verifiedProductId;
  const price = await stripe.prices.retrieve(STRIPE_PRICE_ID);
  if (!price.active) throw new Error("STRIPE_PRICE_ID is not active");
  if (price.type !== "one_time") throw new Error("STRIPE_PRICE_ID must be a one-time price");
  if (price.currency !== "usd") throw new Error("STRIPE_PRICE_ID must be USD");
  if (price.unit_amount !== EXPECTED_PRICE_CENTS) {
    throw new Error(
      `STRIPE_PRICE_ID amount ${price.unit_amount} does not match EXPECTED_PRICE_CENTS ${EXPECTED_PRICE_CENTS}`,
    );
  }
  const productId = typeof price.product === "string" ? price.product : price.product.id;
  verifiedProductId = productId;
  return productId;
}

const dollars = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

Deno.serve(async (req: Request): Promise<Response> => {
  const origin = req.headers.get("Origin");

  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") {
    return json({ error: "method_not_allowed" }, 405, origin);
  }
  if (origin !== null && ALLOWED_ORIGINS.length > 0 && !ALLOWED_ORIGINS.includes(origin)) {
    return json({ error: "origin_not_allowed" }, 403, origin);
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return json({ error: "unauthorized" }, 401, origin);

  const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) {
    return json({ error: "unauthorized" }, 401, origin);
  }
  const user = userData.user;

  try {
    const { data: alreadyPaid, error: accessError } = await supabase.rpc("has_access", {
      uid: user.id,
    });
    if (accessError) throw accessError;
    if (alreadyPaid === true) {
      return json({ error: "already_purchased" }, 409, origin);
    }

    const productId = await assertPriceIsExpected();
    const sale = activeSale();

    const amountCents = sale?.amountCents ?? LIST_PRICE_CENTS;

    const metadata: Stripe.MetadataParam = {
      app: APP_TAG,
      org_id: ORG_ID,
      user_id: user.id,
      list_price_cents: String(LIST_PRICE_CENTS),
      ...(sale ? { promo: sale.code } : {}),
    };

    const lineItem: Stripe.Checkout.SessionCreateParams.LineItem =
      amountCents === EXPECTED_PRICE_CENTS
        ? { price: STRIPE_PRICE_ID, quantity: 1 }
        : {
          price_data: { currency: "usd", product: productId, unit_amount: amountCents },
          quantity: 1,
        };

    const session = await stripe.checkout.sessions.create(
      {
        mode: "payment",
        ...(MANAGED_PAYMENTS ? { managed_payments: { enabled: true } } : {}),
        integration_identifier: "legacy_path_web_rqvhzkmt",
        line_items: [lineItem],
        client_reference_id: user.id,
        customer_email: user.email ?? undefined,
        customer_creation: "always",
        // A sale price and a promo code would stack; keep them exclusive.
        allow_promotion_codes: sale ? false : ALLOW_PROMOTION_CODES,
        ...(sale
          ? {
            custom_text: {
              submit: {
                message: `${sale.label} sale (${sale.code}): lifetime access for ${
                  dollars(sale.amountCents)
                } instead of ${dollars(LIST_PRICE_CENTS)}. Today only.`,
              },
            },
          }
          : {}),
        success_url: withSessionPlaceholder(CHECKOUT_SUCCESS_URL),
        cancel_url: CHECKOUT_CANCEL_URL,
        metadata,
        payment_intent_data: { metadata },
      },
      {
        idempotencyKey: `${APP_TAG}:checkout:${user.id}:${sale?.code ?? "list"}:${
          Math.floor(Date.now() / 60_000)
        }`,
      },
    );

    if (!session.url) throw new Error("Stripe did not return a Checkout URL");
    return json(
      {
        url: session.url,
        sessionId: session.id,
        promo: sale?.code ?? null,
        amountCents,
      },
      200,
      origin,
    );
  } catch (err) {
    console.error("create-checkout failed", {
      userId: user.id,
      message: err instanceof Error ? err.message : String(err),
    });
    return json({ error: "checkout_unavailable" }, 500, origin);
  }
});
