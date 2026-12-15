// Accounts tab: monthly P&L, tax set-aside, directors' pay, ad ROI, VAT watch.
// FlowBuild AI is an Irish Ltd with two directors (Liam, Paddy) at 50/50,
// not VAT registered, Meta ads are its own lead generation.
// All tax figures are planning estimates, not advice: confirm with the accountant.
import { adSpendForMonth } from "./adspend";
import { lastMonths } from "./analytics";
import { expenseTotal, hasExpenseData } from "./expenses";
import { revenueItemsForMonth } from "./finance";
import { getPilotStatus } from "./sales";
import type { AdSpend, DirectorPay, MaintenancePayment, Project, SalesMonth } from "./types";

export const CORPORATION_TAX = 0.125; // Irish trading rate
// Off: FlowBuild's accountant advised corporation tax isn't a concern at this
// early stage (Dec 2026). Set to true when the accountant says it applies,
// and the salary maths and the Accounts tab start setting it aside again.
export const SET_ASIDE_CORPORATION_TAX = false;
const CT_RATE = SET_ASIDE_CORPORATION_TAX ? CORPORATION_TAX : 0;
export const EMPLOYER_PRSI = 0.1125; // approx. employer PRSI on director salaries
export const VAT_THRESHOLD_SERVICES = 42500; // € in any 12 months (services)
export const RETAIN_SHARE = 0.25; // share of profit kept in the business
// Also kept every month on top of that, so there's always money to put into
// Meta: €20 a day for a month.
export const META_BUFFER_PER_DAY = 20;
export const META_BUFFER_DAYS = 30;
export const META_BUFFER = META_BUFFER_PER_DAY * META_BUFFER_DAYS;
export const DIRECTORS = ["Liam", "Paddy"];

export type PnlMonth = {
  key: string;
  label: string;
  year: number;
  month: number;
  sales: number; // one-off sales income (onboarding, calls)
  web: number; // one-off website income (deposits, final payments, yearly maintenance)
  mrr: number; // recurring: monthly maintenance + retainers
  income: number;
  expenses: number;
  ads: number;
  wages: number; // taken by directors that month
  wagesBy: Record<string, number>;
  profitBeforeWages: number;
  profit: number; // after expenses, ads and wages
  margin: number | null;
  tracked: boolean; // expenses recorded for this month
};

export function monthlyPnl(
  projects: Project[],
  months: SalesMonth[],
  adSpend: AdSpend[],
  payments: MaintenancePayment[],
  n = 12,
  directorPay: DirectorPay[] = [],
  stripeFees: Record<string, number> = {},
): PnlMonth[] {
  return lastMonths(n).map((m) => {
    const items = revenueItemsForMonth(projects, months, m.year, m.month, payments);
    const sum = (f: (i: (typeof items)[number]) => boolean) =>
      items.filter(f).reduce((s, i) => s + i.amount, 0);
    const mrr = sum((i) => !!i.recurring);
    const salesOneOff = sum((i) => !i.recurring && i.project.client_type === "sales_system");
    const webOneOff = sum((i) => !i.recurring && i.project.client_type !== "sales_system");
    const income = mrr + salesOneOff + webOneOff;
    const tracked = hasExpenseData(m.year, m.month);
    const expenses = (tracked ? expenseTotal(m.year, m.month) : 0) + (stripeFees[m.key] ?? 0);
    const ads = adSpendForMonth(adSpend, m.year, m.month).total;
    const wagesBy: Record<string, number> = {};
    for (const w of directorPay) {
      if (w.month.startsWith(m.key)) wagesBy[w.director] = (wagesBy[w.director] ?? 0) + (w.amount ?? 0);
    }
    const wages = Object.values(wagesBy).reduce((s, x) => s + x, 0);
    const profitBeforeWages = income - expenses - ads;
    const profit = profitBeforeWages - wages;
    return {
      key: m.key,
      label: new Date(m.year, m.month, 1).toLocaleString("en-IE", { month: "short", year: "2-digit" }),
      year: m.year,
      month: m.month,
      sales: salesOneOff,
      web: webOneOff,
      mrr,
      income,
      expenses,
      ads,
      wages,
      wagesBy,
      profitBeforeWages,
      profit,
      margin: income > 0 ? profit / income : null,
      tracked,
    };
  });
}

export function sumPnl(rows: PnlMonth[]) {
  const s = rows.reduce(
    (a, r) => ({
      sales: a.sales + r.sales,
      web: a.web + r.web,
      mrr: a.mrr + r.mrr,
      income: a.income + r.income,
      expenses: a.expenses + r.expenses,
      ads: a.ads + r.ads,
      wages: a.wages + r.wages,
      profit: a.profit + r.profit,
    }),
    { sales: 0, web: 0, mrr: 0, income: 0, expenses: 0, ads: 0, wages: 0, profit: 0 },
  );
  return { ...s, margin: s.income > 0 ? s.profit / s.income : null };
}

// Directors' pay: this month's profit (before wages), keep a share and a Meta
// buffer in the business, and pay the rest as salary split 50/50. Salary
// costs the company employer PRSI on top, so the gross each is net of that.
export function directorsPay(pnl: PnlMonth[]) {
  const current = pnl[pnl.length - 1];
  const avgProfit = current ? current.profitBeforeWages : 0; // this month's profit
  const P = Math.max(0, avgProfit);
  const retained = P * RETAIN_SHARE;
  // Salary cost C is deductible, so corporation tax T is charged on what stays
  // in the company: T = rate × (P − C). Everything must add up to P:
  //   C + retained + buffer + T = P  →  C = P − (retained + buffer) / (1 − rate)
  const salaryCost = Math.max(0, P - (retained + META_BUFFER) / (1 - CT_RATE));
  const taxSetAside = (P - salaryCost) * CT_RATE;
  const metaBuffer = Math.min(META_BUFFER, Math.max(0, P - retained));
  const pot = salaryCost;
  const grossEach = pot / DIRECTORS.length / (1 + EMPLOYER_PRSI);
  return { monthLabel: current?.label ?? "", avgProfit, retained, metaBuffer, taxSetAside, pot, grossEach };
}

// Corporation tax to put aside on profit kept in the company this year
// (profit paid out as salary is a cost, so it isn't taxed at 12.5%).
export function corporationTaxSetAside(profitYtd: number) {
  return Math.max(0, profitYtd) * CT_RATE;
}

export type AdMonth = {
  key: string;
  label: string;
  ads: number;
  deals: number;
  clients: number;
  clientValue: number;
  costPerDeal: number | null;
  costPerClient: number | null;
  roas: number | null; // € of new-client value per €1 of ads
};

// New clients won in a month: Sales System onboarding paid, or website deposit
// paid. Their value: sales projected value (onboarding + guarantee), website
// budget.
export function adPerformance(
  projects: Project[],
  months: SalesMonth[],
  adSpend: AdSpend[],
  n = 6,
): AdMonth[] {
  return lastMonths(n).map((m) => {
    const ads = adSpendForMonth(adSpend, m.year, m.month).total;
    const deals = projects.filter((p) => p.created_at.startsWith(m.key)).length;
    const won = projects.filter((p) =>
      p.client_type === "sales_system"
        ? p.onboarding_paid_at?.startsWith(m.key)
        : p.deposit_paid_at?.startsWith(m.key),
    );
    const clientValue = won.reduce(
      (s, p) =>
        s +
        (p.client_type === "sales_system"
          ? getPilotStatus(p, months).projectedValue
          : p.budget_amount ?? 0),
      0,
    );
    return {
      key: m.key,
      label: m.label,
      ads,
      deals,
      clients: won.length,
      clientValue,
      costPerDeal: ads > 0 && deals > 0 ? ads / deals : null,
      costPerClient: ads > 0 && won.length > 0 ? ads / won.length : null,
      roas: ads > 0 ? clientValue / ads : null,
    };
  });
}

// ---------- Sales won: project value by the month the client signed ----------

// value = build price (or a Sales System client's projected value);
// maintenance = the first 12 months of the maintenance they signed up to
// (maintenance_fee is stored as the yearly amount), counted in the same month.
export type WonDeal = { project: Project; value: number; maintenance: number; date: string };

// Signed = deposit paid (or paid in full if there was no deposit). Sales
// System clients count their projected value when onboarding is paid.
export function wonDeals(projects: Project[], months: SalesMonth[]): WonDeal[] {
  const out: WonDeal[] = [];
  for (const p of projects) {
    if (p.stage === "lost" || p.stage === "ss_lost") continue;
    if (p.client_type === "sales_system") {
      if (p.onboarding_paid_at) {
        out.push({ project: p, value: getPilotStatus(p, months).projectedValue, maintenance: 0, date: p.onboarding_paid_at.slice(0, 10) });
      }
      continue;
    }
    const date = p.deposit_paid_at ?? p.invoice_paid_at;
    const maintenance = p.no_maintenance ? 0 : Math.max(0, p.maintenance_fee ?? 0);
    if (date && (p.budget_amount ?? 0) > 0)
      out.push({ project: p, value: p.budget_amount ?? 0, maintenance, date: date.slice(0, 10) });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function salesWonByMonth(projects: Project[], months: SalesMonth[], n = 12) {
  const deals = wonDeals(projects, months);
  return lastMonths(n).map((m) => {
    const inMonth = deals.filter((d) => d.date.startsWith(m.key));
    const web = inMonth.filter((d) => d.project.client_type !== "sales_system").reduce((s, d) => s + d.value, 0);
    const sales = inMonth.filter((d) => d.project.client_type === "sales_system").reduce((s, d) => s + d.value, 0);
    const maint = inMonth.reduce((s, d) => s + d.maintenance, 0);
    return { key: m.key, label: m.label, web, sales, maint, total: web + sales + maint, deals: inMonth };
  });
}
