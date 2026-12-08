// Server-side writes with the Supabase secret key (bypasses login). Used only
// by the Stripe sync, which fills in missing payment details.
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function headers() {
  if (!URL_ || !KEY) throw new Error("Supabase secret key not configured");
  return { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" };
}

export async function adminPatch(table: string, id: string, body: Record<string, unknown>) {
  const r = await fetch(`${URL_}/rest/v1/${table}?id=eq.${id}`, { method: "PATCH", headers: headers(), body: JSON.stringify(body), cache: "no-store" });
  if (!r.ok) throw new Error(`Update ${table} failed: ${await r.text()}`);
}

export async function adminPost(table: string, body: Record<string, unknown>) {
  const r = await fetch(`${URL_}/rest/v1/${table}`, { method: "POST", headers: headers(), body: JSON.stringify(body), cache: "no-store" });
  if (!r.ok) throw new Error(`Insert into ${table} failed: ${await r.text()}`);
}
