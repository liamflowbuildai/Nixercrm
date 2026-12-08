import { createClient } from "@/lib/supabase/server";
import { fetchMetaSpend, metaTokenDaysLeft } from "./meta";
import { syncStripe } from "./stripe";
import type { AdSpend, DirectorPay, MaintenancePayment, Project, SalesMonth } from "./types";

export async function loadCrmData() {
  const first = await loadOnce();
  // Stripe payments that came in update the matching clients (inbound only).
  const stripe = await syncStripe(first.projects, first.maintenancePayments);
  const data = stripe.applied.length ? await loadOnce() : first;
  return { ...data, stripe };
}

async function loadOnce() {
  const supabase = await createClient();
  const [{ data }, { data: monthRows }, { data: adRows }, { data: payRows }, { data: wageRows }] = await Promise.all([
    supabase
      .from("projects")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase.from("sales_call_months").select("*"),
    supabase.from("ad_spend").select("*"),
    supabase.from("maintenance_payments").select("*"),
    supabase.from("director_pay").select("*"),
  ]);
  const meta = await fetchMetaSpend();

  // Meta's real spend replaces any typed-in figure for that month; the typed
  // €/day stays as the estimate for the rest of the current month.
  const manual = (adRows ?? []) as AdSpend[];
  const adSpend: AdSpend[] = manual.filter((r) => !(r.month.slice(0, 7) in meta.byMonth));
  for (const [key, spend] of Object.entries(meta.byMonth)) {
    const typed = manual.find((r) => r.month.startsWith(key));
    adSpend.push({
      id: typed?.id ?? `meta-${key}`,
      month: `${key}-01`,
      daily_budget: typed?.daily_budget ?? null,
      actual_total: Math.round(spend * 100) / 100,
      updated_at: new Date().toISOString(),
      source: "meta",
    });
  }

  const projects = ((data ?? []) as Project[]).map((p) => ({
    ...p,
    client_type: p.client_type ?? "website",
  }));
  const months = (monthRows ?? []) as SalesMonth[];

  return {
    projects,
    months,
    adSpend,
    meta: { connected: meta.connected, error: meta.error, currency: meta.currency, daysLeft: metaTokenDaysLeft() },
    maintenancePayments: (payRows ?? []) as MaintenancePayment[],
    directorPay: (wageRows ?? []) as DirectorPay[],
    websiteProjects: projects.filter((p) => p.client_type !== "sales_system"),
    salesProjects: projects.filter((p) => p.client_type === "sales_system"),
  };
}
