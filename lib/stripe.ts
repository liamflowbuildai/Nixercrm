// Stripe → CRM, inbound only. Reads paid invoices/payments with a restricted
// key and updates the matching client. It never creates or sends anything to
// clients (see the invoice rule: every invoice is made only when Liam asks).
// Writes use the Supabase secret key and only fill in what's missing, so
// running it again changes nothing.
import { adminPatch, adminPost } from "./admin";
import { stageIndex, type ProjectStage } from "./stages";
import type { MaintenancePayment, Project } from "./types";

const KEY = process.env.STRIPE_SECRET_KEY;

// Stripe customer name → CRM client (where the names differ). Lowercase.
const ALIASES: Array<{ customer: string; client: string }> = [
  { customer: "cloughreagh", client: "darragh" },
  { customer: "jj hussey", client: "jj b" },
  { customer: "lisa warren", client: "connaught" },
  { customer: "clarke", client: "clarke" },
  { customer: "smith & associates", client: "smith" },
];

// Stripe customers on hold: postponed to the end of the year (not lost, not
// being chased now). Their open invoices are left out of "owed" and checks.
const IGNORE = ["pink lady", "irish credit management"];

type StripeInvoice = {
  id: string;
  number: string | null;
  customer_name: string | null;
  customer_email: string | null;
  status: string;
  billing_reason: string | null;
  amount_paid: number;
  total: number;
  currency: string;
  description: string | null;
  hosted_invoice_url: string | null;
  created: number;
  status_transitions: { paid_at: number | null };
  lines: { data: Array<{ description: string | null; period?: { start: number; end: number } }> };
};

type StripeCharge = {
  id: string;
  created: number;
  amount: number;
  status: string;
  refunded: boolean;
  balance_transaction: { fee: number } | null;
};

export type StripeIssue = { kind: "unmatched" | "unknown-type"; text: string; amount: number; date: string; url?: string };

export type StripeSummary = {
  connected: boolean;
  error: string | null;
  pending: number;
  available: number;
  nextPayout: { amount: number; date: string } | null;
  feesByMonth: Record<string, number>; // "YYYY-MM" -> €
  openInvoices: Array<{ client: string; number: string | null; amount: number; url: string | null; ignored: boolean }>;
  issues: StripeIssue[];
  applied: string[]; // what this sync changed
};

const day = (t: number) => new Date(t * 1000).toISOString().slice(0, 10);
const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();

async function stripeGet<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${KEY}` },
    // Always live: an invoice marked paid in Stripe must leave "owed" and
    // update the pipeline on the very next page load.
    cache: "no-store",
  });
  const body = await res.json();
  if (!res.ok || body.error) throw new Error(body?.error?.message ?? `Stripe ${res.status}`);
  return body as T;
}

function findClient(inv: StripeInvoice, projects: Project[]): Project | null {
  const name = lc(inv.customer_name);
  const email = lc(inv.customer_email);
  if (email) {
    const byEmail = projects.find((p) => lc(p.client_email) === email);
    if (byEmail) return byEmail;
  }
  const alias = ALIASES.find((a) => name.includes(a.customer));
  if (alias) {
    const hits = projects.filter((p) => lc(p.name).includes(alias.client) || lc(p.client_name).includes(alias.client));
    if (hits.length === 1) return hits[0];
  }
  const hits = projects.filter(
    (p) => name && (lc(p.name).includes(name) || name.includes(lc(p.name)) || (p.client_name && name.includes(lc(p.client_name)))),
  );
  return hits.length === 1 ? hits[0] : null;
}

type Kind = "maintenance-monthly" | "maintenance-yearly" | "deposit" | "final" | "onboarding" | null;

function kindOf(inv: StripeInvoice): Kind {
  if (inv.billing_reason?.startsWith("subscription")) return "maintenance-monthly";
  const text = lc([inv.description, ...inv.lines.data.map((l) => l.description)].join(" "));
  if (/deposit/.test(text)) return "deposit";
  if (/final|balance|remaining|completion/.test(text)) return "final";
  if (/maintenance|hosting/.test(text)) return "maintenance-yearly";
  if (/onboarding/.test(text)) return "onboarding";
  return null;
}

// A payment in Stripe moves the client's card forward to the matching stage
// (never backwards, never out of Lost). Stripe is the one place to mark paid.
const STAGE_FOR: Partial<Record<NonNullable<Kind>, ProjectStage>> = {
  deposit: "deposit_paid",
  final: "invoice_paid",
  onboarding: "ss_onboarding_paid",
};

function stageAfterPayment(client: Project, kind: Kind): ProjectStage | null {
  const target = kind ? STAGE_FOR[kind] : undefined;
  if (!target || client.stage === "lost" || client.stage === "ss_lost") return null;
  if (target.startsWith("ss_") !== client.stage.startsWith("ss_")) return null;
  return stageIndex(client.stage) < stageIndex(target) ? target : null;
}

const near = (a: string, b: string, days: number) =>
  Math.abs(new Date(`${a}T00:00:00`).getTime() - new Date(`${b}T00:00:00`).getTime()) <= days * 86_400_000;

export async function syncStripe(
  projects: Project[],
  payments: MaintenancePayment[],
  opts: { dryRun?: boolean } = {},
): Promise<StripeSummary> {
  const post = opts.dryRun ? async () => {} : adminPost;
  const patch = opts.dryRun ? async () => {} : adminPatch;
  const empty: StripeSummary = {
    connected: false, error: null, pending: 0, available: 0, nextPayout: null,
    feesByMonth: {}, openInvoices: [], issues: [], applied: [],
  };
  if (!KEY) return empty;

  try {
    const [invoices, charges, balance, payouts] = await Promise.all([
      stripeGet<{ data: StripeInvoice[] }>("invoices?limit=100"),
      stripeGet<{ data: StripeCharge[] }>("charges?limit=100&expand[]=data.balance_transaction"),
      stripeGet<{ pending: Array<{ amount: number }>; available: Array<{ amount: number }> }>("balance"),
      stripeGet<{ data: Array<{ amount: number; arrival_date: number; status: string }> }>("payouts?limit=5"),
    ]);

    const feesByMonth: Record<string, number> = {};
    for (const c of charges.data) {
      if (c.status !== "succeeded" || !c.balance_transaction) continue;
      const k = day(c.created).slice(0, 7);
      feesByMonth[k] = (feesByMonth[k] ?? 0) + c.balance_transaction.fee / 100;
    }

    const issues: StripeIssue[] = [];
    const applied: string[] = [];
    const openInvoices: StripeSummary["openInvoices"] = [];

    for (const inv of invoices.data) {
      const ignored = IGNORE.some((n) => lc(inv.customer_name).includes(n));
      const client = findClient(inv, projects);
      if (inv.status === "open") {
        openInvoices.push({ client: client?.name ?? inv.customer_name ?? "Unknown", number: inv.number, amount: inv.total / 100, url: inv.hosted_invoice_url, ignored });
        continue;
      }
      if (inv.status !== "paid" || inv.amount_paid <= 0 || ignored) continue;

      const paidAt = day(inv.status_transitions.paid_at ?? inv.created);
      const amount = inv.amount_paid / 100;
      const label = `${inv.customer_name ?? "Unknown"}${inv.number ? ` (${inv.number})` : ""}`;
      if (!client) {
        issues.push({ kind: "unmatched", text: `${label}: paid in Stripe, no matching client in the CRM`, amount, date: paidAt, url: inv.hosted_invoice_url ?? undefined });
        continue;
      }
      // Already in the CRM as a deposit / final payment on (about) this date?
      const recorded =
        (client.deposit_paid_at && near(client.deposit_paid_at, paidAt, 10) &&
          Math.abs((client.deposit_amount ?? amount) - amount) < 0.01) ||
        (client.invoice_paid_at && near(client.invoice_paid_at, paidAt, 10) &&
          Math.abs((client.budget_amount ?? 0) - (client.deposit_amount ?? 0) - amount) < 0.01);
      const kind = kindOf(inv);
      const moveTo = stageAfterPayment(client, kind);
      if (recorded && kind !== "maintenance-monthly" && kind !== "maintenance-yearly") {
        if (moveTo) {
          await patch("projects", client.id, { stage: moveTo });
          applied.push(`${client.name}: moved to ${moveTo.replace(/_/g, " ")} (paid in Stripe)`);
        }
        continue;
      }
      if (!kind) {
        issues.push({ kind: "unknown-type", text: `${client.name}: paid in Stripe, but the invoice doesn't say deposit, final or maintenance`, amount, date: paidAt, url: inv.hosted_invoice_url ?? undefined });
        continue;
      }

      if (kind === "maintenance-monthly" || kind === "maintenance-yearly") {
        const already = payments.some(
          (p) => p.project_id === client.id && (p.note?.includes(inv.id) || (Math.abs(p.amount - amount) < 0.01 && near(p.paid_at, paidAt, 7))),
        );
        if (already) continue;
        const period = inv.lines.data[0]?.period;
        const coversUntil =
          kind === "maintenance-monthly"
            ? period ? day(period.end) : paidAt
            : day(Math.floor(new Date(`${paidAt}T00:00:00`).getTime() / 1000) + 365 * 86400);
        await post("maintenance_payments", {
          project_id: client.id, paid_at: paidAt, amount, covers_until: coversUntil,
          note: `Stripe ${inv.number ?? ""} [${inv.id}]`,
        });
        applied.push(`${client.name}: ${kind === "maintenance-monthly" ? "monthly" : "yearly"} maintenance €${amount} (${paidAt})`);
        continue;
      }

      if (kind === "deposit" && !client.deposit_paid_at) {
        await patch("projects", client.id, {
          deposit_paid_at: paidAt,
          ...(moveTo ? { stage: moveTo } : {}),
          ...(client.deposit_amount == null ? { deposit_amount: amount } : {}),
        });
        applied.push(`${client.name}: deposit €${amount} paid ${paidAt}`);
      } else if (kind === "final" && !client.invoice_paid_at) {
        await patch("projects", client.id, { invoice_paid_at: paidAt, ...(moveTo ? { stage: moveTo } : {}) });
        applied.push(`${client.name}: final payment €${amount} paid ${paidAt}`);
      } else if (kind === "onboarding" && !client.onboarding_paid_at) {
        await patch("projects", client.id, { onboarding_paid_at: paidAt, ...(moveTo ? { stage: moveTo } : {}) });
        applied.push(`${client.name}: onboarding €${amount} paid ${paidAt}`);
      }
    }

    const upcoming = payouts.data.find((p) => p.status === "pending" || p.status === "in_transit");
    return {
      connected: true,
      error: null,
      pending: balance.pending.reduce((s, b) => s + b.amount, 0) / 100,
      available: balance.available.reduce((s, b) => s + b.amount, 0) / 100,
      nextPayout: upcoming ? { amount: upcoming.amount / 100, date: day(upcoming.arrival_date) } : null,
      feesByMonth,
      openInvoices,
      issues,
      applied,
    };
  } catch (e) {
    return { ...empty, connected: true, error: e instanceof Error ? e.message : String(e) };
  }
}
