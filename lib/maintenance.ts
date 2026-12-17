import type { MaintenancePayment, Project } from "./types";

export type Billing = "monthly" | "yearly";

export function billingOf(p: Project): Billing {
  return p.maintenance_billing === "monthly" ? "monthly" : "yearly";
}

function parseDate(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00`);
}

function addYears(dateStr: string, n: number): Date {
  const d = parseDate(dateStr);
  d.setFullYear(d.getFullYear() + n);
  return d;
}

// A website client with maintenance that's actually running.
export function hasActiveMaintenance(p: Project): boolean {
  return (
    p.client_type !== "sales_system" &&
    p.stage !== "lost" &&
    !p.no_maintenance &&
    (p.maintenance_fee ?? 0) > 0 &&
    (p.maintenance_setup_at != null || p.monthly_billing_from != null)
  );
}

// Monthly clients: the month their monthly billing started.
export function monthlyStart(p: Project): string | null {
  return p.monthly_billing_from ?? p.maintenance_setup_at ?? null;
}

// € per month a monthly-billed client brings in during a given month.
export function monthlyMaintenanceIn(p: Project, year: number, month: number): number {
  if (billingOf(p) !== "monthly" || !hasActiveMaintenance(p)) return 0;
  const start = monthlyStart(p);
  if (!start) return 0;
  const key = `${year}-${String(month + 1).padStart(2, "0")}`;
  const now = new Date();
  const nowKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (key < start.slice(0, 7) || key > nowKey) return 0;
  return (p.maintenance_fee ?? 0) / 12;
}

export type YearlyStatus = {
  paidUntil: Date | null;
  dueDate: Date | null;
  daysUntilDue: number | null;
  overdue: boolean;
  lastPayment: MaintenancePayment | null;
};

// Yearly clients: paid up to the latest payment's "covers until" date. With no
// payment recorded, setting up maintenance means the first year is in place,
// so the renewal is due one year after the set-up date.
export function yearlyStatus(
  p: Project,
  payments: MaintenancePayment[],
  today = new Date(),
): YearlyStatus {
  const own = payments
    .filter((x) => x.project_id === p.id)
    .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  const lastPayment = own[0] ?? null;
  const covers = own
    .map((x) => (x.covers_until ? parseDate(x.covers_until) : addYears(x.paid_at, 1)))
    .sort((a, b) => b.getTime() - a.getTime());
  const paidUntil = covers[0] ?? null;
  const dueDate =
    paidUntil ?? (p.maintenance_setup_at ? addYears(p.maintenance_setup_at, 1) : null);
  const t = new Date(today);
  t.setHours(0, 0, 0, 0);
  const daysUntilDue = dueDate
    ? Math.round((dueDate.getTime() - t.getTime()) / 86_400_000)
    : null;
  return {
    paidUntil,
    dueDate,
    daysUntilDue,
    overdue: daysUntilDue != null && daysUntilDue <= 0,
    lastPayment,
  };
}

// A payment covering about a month (monthly maintenance) rather than a year.
export function isMonthlyPayment(pay: MaintenancePayment): boolean {
  if (!pay.covers_until) return false;
  const span =
    (parseDate(pay.covers_until).getTime() - parseDate(pay.paid_at).getTime()) / 86_400_000;
  return span < 45;
}

const monthName = (key: string) =>
  new Date(`${key}-01T00:00:00`).toLocaleString("en-IE", { month: "short", year: "numeric" });

// The day a monthly payment counts on: the day it was paid, except that a
// payment in the last 7 days of a month is paying in advance for the next
// month and counts on the 1st of that month. So Smith's 27 Oct payment counts
// in November, while a new subscription started on 17 Dec counts in December.
export function servicedDate(pay: MaintenancePayment): string {
  const d = parseDate(pay.paid_at);
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  if (pay.covers_until && d.getDate() > daysInMonth - 7) {
    const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
    return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
  }
  return pay.paid_at.slice(0, 10);
}

// The month a monthly payment is for.
export function coveredMonthKey(pay: MaintenancePayment): string {
  return servicedDate(pay).slice(0, 7);
}

export function coveredMonthLabel(pay: MaintenancePayment): string {
  return monthName(coveredMonthKey(pay));
}

// Monthly billing runs in cycles from the start date (like Stripe): a client
// who started on 27 Oct is billed 27 Oct, 27 Nov, 27 Dec… Each started cycle
// is due; payments cover cycles in order.
export type BillingCycle = { start: Date; end: Date; label: string };

const shortDate = (d: Date) => d.toLocaleDateString("en-IE", { day: "numeric", month: "short" });

export function billingCycles(p: Project, today = new Date()): BillingCycle[] {
  const startStr = monthlyStart(p);
  if (billingOf(p) !== "monthly" || !startStr) return [];
  const first = parseDate(startStr);
  const out: BillingCycle[] = [];
  for (let i = 0; i < 240; i++) {
    const start = new Date(first.getFullYear(), first.getMonth() + i, first.getDate());
    if (start > today) break;
    const end = new Date(first.getFullYear(), first.getMonth() + i + 1, first.getDate());
    out.push({ start, end, label: `${shortDate(start)} – ${shortDate(end)}` });
  }
  return out;
}

export function monthlyPaymentsFor(p: Project, payments: MaintenancePayment[]) {
  return payments
    .filter((x) => x.project_id === p.id && isMonthlyPayment(x))
    .sort((a, b) => a.paid_at.localeCompare(b.paid_at));
}

// Cycles with no payment yet (labels), for Outstanding.
export function unpaidMonths(p: Project, payments: MaintenancePayment[], today = new Date()): string[] {
  const cycles = billingCycles(p, today);
  const paidCount = monthlyPaymentsFor(p, payments).length;
  return cycles.slice(paidCount).map((c) => c.label);
}

// Each cycle and the payment covering it, newest first, for the client page.
export function monthlyStatus(p: Project, payments: MaintenancePayment[], today = new Date()) {
  const cycles = billingCycles(p, today);
  const pays = monthlyPaymentsFor(p, payments);
  return cycles
    .map((c, i) => ({ key: c.start.toISOString().slice(0, 10), label: c.label, payment: pays[i] ?? null }))
    .reverse();
}
