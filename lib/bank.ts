// Bank check: client payments on the Revolut "Main" statement (6 Mar – 15 Dec
// 2026) laid against the payments the CRM has recorded, to find wrong dates,
// missing payments and payments the CRM counts that never reached the bank.
import { revenueItemsForPeriod, type RevenueItem } from "./finance";
import type { MaintenancePayment, Project, SalesMonth } from "./types";

export const STATEMENT_FROM = "2026-03-06";
export const STATEMENT_TO = "2026-12-15";

type BankPayment = { date: string; from: string; amount: number; keys: string[]; ref?: string };

// "Money added" (client payments) from the statement.
export const BANK_PAYMENTS: BankPayment[] = [
  { date: "2026-07-22", from: "Niall Smith Architects Ltd", amount: 750, keys: ["niall", "smith"], ref: "Inv-11 website deposit" },
  { date: "2026-08-04", from: "Rackzz Pool Hall Ltd", amount: 1000, keys: ["rackz"] },
  { date: "2026-08-18", from: "Rackzz Pool Hall Ltd", amount: 500, keys: ["rackz"] },
  { date: "2026-08-31", from: "Artlana Consultancy Ltd (Kilmactrasna Cottage, Pascal)", amount: 1500, keys: ["artlana", "kilmactrasna", "pascal"] },
  { date: "2026-08-31", from: "Artlana Consultancy Ltd (Kilmactrasna Cottage, Pascal)", amount: 400, keys: ["artlana", "kilmactrasna", "pascal"] },
  { date: "2026-09-22", from: "Niall Smith Architects Ltd", amount: 750, keys: ["niall", "smith"], ref: "Inv 21 balance of website" },
  { date: "2026-09-27", from: "Heffmech Ltd", amount: 500, keys: ["heffmech"] },
  { date: "2026-10-08", from: "Heffmech Ltd", amount: 500, keys: ["heffmech"] },
  { date: "2026-10-13", from: "Joseph and Marie Warren", amount: 350, keys: ["warren"] },
  { date: "2026-10-16", from: "Joseph and Marie Warren", amount: 375, keys: ["warren"] },
  { date: "2026-10-27", from: "Niall Smith Architects Ltd", amount: 50, keys: ["niall", "smith"] },
  { date: "2026-11-17", from: "D + S Memorials Ltd (Clarkes Memorial)", amount: 625, keys: ["clarke"] },
  { date: "2026-11-24", from: "Darragh Matthews", amount: 750, keys: ["darragh"] },
  { date: "2026-12-09", from: "Niall Smith Architects Ltd", amount: 50, keys: ["niall", "smith"], ref: "Invoice LVGDFEHV-0006" },
  { date: "2026-12-10", from: "D + S Memorials Ltd (Clarkes Memorial)", amount: 625, keys: ["clarke"] },
  { date: "2026-12-14", from: "Lisa Warren (4 Connaught Street)", amount: 500, keys: ["connaught"] },
];

// Stripe payouts into Main (client card payments, less Stripe fees). Not
// matched client by client: the client payment is counted from Stripe itself.
export const STRIPE_PAYOUTS = [
  { date: "2026-12-10", amount: 42.01, note: "Darragh's December maintenance (€50 by card, less Stripe fees)" },
];

// Transfers in from the Revolut "Euro" account (not client payments).
export const EURO_TRANSFERS = [
  { date: "2026-03-21", amount: 533.19 },
  { date: "2026-03-22", amount: 296.8 },
  { date: "2026-03-29", amount: 242.8 },
  { date: "2026-04-14", amount: 745.0 },
  { date: "2026-04-30", amount: 533.19 },
  { date: "2026-05-23", amount: 533.19 },
  { date: "2026-07-12", amount: 533.19 },
];

// Clients who paid cash (into personal accounts), per Liam.
const CASH_KEYS = ["rf electrical", "finnegan", "rona", "prestige", "barber"];

// Payments that reached the bank another way, as confirmed by Liam (Dec 2026).
const EXPLAINED: Array<{ keys: string[]; note: string }> = [
  { keys: ["home perfection"], note: "Paid via 4 × €533.19 \"From Euro\" transfers (Mar–Jul); €117.24 in fees booked as a cost" },
  { keys: ["md transport"], note: "Paid via the €745 \"From Euro\" transfer (14 Apr); €5 fee booked as a cost" },
  { keys: ["jj b"], note: "Paid into Stripe, not paid out to Revolut yet" },
  { keys: ["connaught"], note: "Deposit paid by card into Stripe, not paid out to Revolut yet" },
];

// Single payments Liam confirmed that aren't on the Main statement.
const CONFIRMED: Array<{ keys: string[]; month: string; note: string }> = [
  { keys: ["darragh"], month: "2026-12", note: "Paid by card in Stripe; reached Main as the €42.01 Stripe payout on 10 Dec" },
];

// RF Electrical + Prestige Barbers halves that were transferred into Main.
export const CASH_CLIENT_TRANSFERS = 296.8 + 242.8;

const lc = (s: string | null | undefined) => (s ?? "").toLowerCase();
const isClient = (p: Project, keys: string[]) =>
  keys.some((k) => lc(p.name).includes(k) || lc(p.client_name).includes(k));
const days = (a: string, b: string) =>
  Math.abs(new Date(`${a}T00:00:00`).getTime() - new Date(`${b}T00:00:00`).getTime()) / 86_400_000;

export type BankCheck = {
  matched: Array<{ bank: BankPayment; crm: RevenueItem; sameMonth: boolean }>;
  bankOnly: BankPayment[];
  crmOnly: Array<{
    crm: RevenueItem;
    why: "cash" | "explained" | "assumed" | "before-statement" | "missing";
    note?: string;
  }>;
  totals: { bank: number; crm: number };
};

export function bankCheck(
  projects: Project[],
  months: SalesMonth[],
  payments: MaintenancePayment[],
): BankCheck {
  const crm = revenueItemsForPeriod(
    projects,
    months,
    (d) => d.getFullYear() === 2026 && d <= new Date(`${STATEMENT_TO}T23:59:59`),
    payments,
  ).sort((a, b) => a.date.localeCompare(b.date));

  const used = new Set<RevenueItem>();
  const matched: BankCheck["matched"] = [];
  const bankOnly: BankPayment[] = [];

  for (const bank of BANK_PAYMENTS) {
    const candidates = crm
      .filter((i) => !used.has(i) && isClient(i.project, bank.keys) && Math.abs(i.amount - bank.amount) < 1)
      .sort((a, b) => {
        // Prefer a CRM entry paid in the same month, then the nearest date.
        // (Monthly maintenance counts in the month it pays for; compare the
        // day it was actually paid.)
        const da = a.paidOn ?? a.date, db = b.paidOn ?? b.date;
        const sameA = da.slice(0, 7) === bank.date.slice(0, 7) ? 0 : 1;
        const sameB = db.slice(0, 7) === bank.date.slice(0, 7) ? 0 : 1;
        return sameA - sameB || days(da, bank.date) - days(db, bank.date);
      });
    const hit = candidates[0];
    if (hit) {
      used.add(hit);
      matched.push({ bank, crm: hit, sameMonth: (hit.paidOn ?? hit.date).slice(0, 7) === bank.date.slice(0, 7) });
    } else {
      bankOnly.push(bank);
    }
  }

  const crmOnly: BankCheck["crmOnly"] = crm
    .filter((i) => !used.has(i))
    .map((i) => {
      const ex =
        CONFIRMED.find((c) => isClient(i.project, c.keys) && i.date.startsWith(c.month) && /maintenance/i.test(i.source)) ??
        EXPLAINED.find((e) => isClient(i.project, e.keys));
      return { crm: i, ex };
    })
    .map(({ crm: i, ex }) => ({
      crm: i,
      note: ex?.note,
      why: ex
        ? ("explained" as const)
        : CASH_KEYS.some((k) => lc(i.project.name).includes(k) || lc(i.project.client_name).includes(k))
        ? ("cash" as const)
        : i.source.includes("assumed")
          ? ("assumed" as const)
          : i.date < STATEMENT_FROM
            ? ("before-statement" as const)
            : ("missing" as const),
    }));

  return {
    matched,
    bankOnly,
    crmOnly,
    totals: {
      bank: BANK_PAYMENTS.reduce((s, b) => s + b.amount, 0),
      crm: crm.reduce((s, i) => s + i.amount, 0),
    },
  };
}
