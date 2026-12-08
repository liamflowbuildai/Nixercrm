// Meta (Facebook) ad spend straight from the Marketing API, read-only.
// Needs META_ACCESS_TOKEN (system-user token with ads_read) and
// META_AD_ACCOUNT_ID ("act_…") in the environment. Without them this does
// nothing and the manual €/day box is used instead. Server-only: the token
// never reaches the browser.

const API_VERSION = process.env.META_API_VERSION || "v27.0";

// The current token is a long-lived user token that expires; set
// META_TOKEN_EXPIRES (YYYY-MM-DD) so the dashboard can warn before it does.
export function metaTokenDaysLeft(): number | null {
  const exp = process.env.META_TOKEN_EXPIRES;
  if (!exp) return null;
  return Math.ceil((new Date(`${exp}T00:00:00`).getTime() - Date.now()) / 86_400_000);
}

export type MetaSpend = {
  connected: boolean;
  error: string | null;
  currency: string | null;
  byMonth: Record<string, number>; // "YYYY-MM" -> spend
};

export async function fetchMetaSpend(sinceYear = new Date().getFullYear() - 1): Promise<MetaSpend> {
  const token = process.env.META_ACCESS_TOKEN;
  let account = process.env.META_AD_ACCOUNT_ID;
  if (!token || !account) return { connected: false, error: null, currency: null, byMonth: {} };
  if (!account.startsWith("act_")) account = `act_${account}`;

  const today = new Date().toISOString().slice(0, 10);
  const params = new URLSearchParams({
    fields: "spend,account_currency",
    time_range: JSON.stringify({ since: `${sinceYear}-01-01`, until: today }),
    time_increment: "monthly",
    level: "account",
    limit: "100",
  });

  try {
    const byMonth: Record<string, number> = {};
    let currency: string | null = null;
    let url: string | null = `https://graph.facebook.com/${API_VERSION}/${account}/insights?${params}`;
    while (url) {
      const res: Response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        next: { revalidate: 3600 }, // refresh at most hourly
      });
      const body = await res.json();
      if (!res.ok || body.error) {
        return {
          connected: true,
          error: body?.error?.message ?? `Meta returned ${res.status}`,
          currency: null,
          byMonth: {},
        };
      }
      for (const row of body.data ?? []) {
        const key = String(row.date_start).slice(0, 7);
        byMonth[key] = (byMonth[key] ?? 0) + Number(row.spend ?? 0);
        currency = row.account_currency ?? currency;
      }
      url = body.paging?.next ?? null;
    }
    return { connected: true, error: null, currency, byMonth };
  } catch (e) {
    return { connected: true, error: e instanceof Error ? e.message : String(e), currency: null, byMonth: {} };
  }
}
