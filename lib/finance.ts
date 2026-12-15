import { stageIndex } from "./stages";
import { getPilotStatus, isLiveSalesClient } from "./sales";
import { billingOf, coveredMonthLabel, hasActiveMaintenance, isMonthlyPayment, servicedDate, unpaidMonths, yearlyStatus } from "./maintenance";
import type { MaintenancePayment, Project, SalesMonth } from "./types";

const PROJECT_COMPLETE_INDEX = stageIndex("project_complete");

export type FinancialLine = {
  project: Project;
  amount: number;
  note?: string;
  // Outstanding only: false = a balance not invoiced yet (deposit paid, job
  // still being built). Everything else in Outstanding is due now.
  due?: boolean;
};

export type FinancialBreakdown = {
  total: number;
  websiteTotal: number;
  salesTotal: number;
  lines: FinancialLine[];
};

export type FinancialSummary = {
  pipelineValue: FinancialBreakdown;
  outstanding: FinancialBreakdown;
  revenueThisMonth: FinancialBreakdown;
  revenueThisYear: FinancialBreakdown;
  monthlyMaintenance: FinancialBreakdown; // MRR from monthly-billed clients
  annualMaintenance: FinancialBreakdown; // €/yr from yearly-billed clients
};

function toBreakdown(
  rawLines: Array<{ project: Project; amount: number | null | undefined; note?: string; due?: boolean }>,
): FinancialBreakdown {
  const lines = rawLines
    .map(({ project, amount, note, due }) => ({ project, amount: amount ?? 0, note, ...(due != null ? { due } : {}) }))
    .filter((line) => line.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const sum = (filter: (l: FinancialLine) => boolean) =>
    lines.filter(filter).reduce((acc, line) => acc + line.amount, 0);

  return {
    total: sum(() => true),
    websiteTotal: sum((l) => l.project.client_type !== "sales_system"),
    salesTotal: sum((l) => l.project.client_type === "sales_system"),
    lines,
  };
}

function isWebsite(p: Project): boolean {
  return p.client_type !== "sales_system";
}

function isOpenWebsite(p: Project): boolean {
  return isWebsite(p) && p.stage !== "lost";
}

function parseDate(dateStr: string): Date {
  return new Date(`${dateStr.slice(0, 10)}T00:00:00`);
}

// Website: actual cash received — deposit and final invoice payment, whichever
// (or both) landed within the period.
// Sales System: onboarding fee in the month it was paid, plus calls held (and
// any retainer) in the month they happened — counted when held, not when paid.
// Website maintenance: yearly payments count in the month they were paid;
// monthly clients count their monthly fee each month from billing start.
export type RevenueItem = {
  project: Project;
  source: string;
  amount: number;
  recurring?: boolean; // monthly maintenance or a retainer (MRR)
  date: string; // YYYY-MM-DD the money counts on (monthly maintenance: the month it pays for)
  paidOn?: string; // when the money actually arrived, if different (bank check)
};

function collectRevenueItems(
  projects: Project[],
  months: SalesMonth[],
  matchesDate: (date: Date) => boolean,
  payments: MaintenancePayment[] = [],
): RevenueItem[] {
  const items: RevenueItem[] = [];
  const add = (project: Project, source: string, amount: number, date: string, recurring = false, paidOn?: string) => {
    if (amount > 0) items.push({ project, source, amount, recurring, date: date.slice(0, 10), ...(paidOn ? { paidOn } : {}) });
  };

  for (const project of projects) {
    if (isWebsite(project)) {
      if (project.deposit_paid_at && project.deposit_amount) {
        if (matchesDate(parseDate(project.deposit_paid_at))) {
          add(project, "Deposit", project.deposit_amount, project.deposit_paid_at);
        }
      }
      if (project.invoice_paid_at) {
        if (matchesDate(parseDate(project.invoice_paid_at))) {
          add(
            project,
            project.deposit_amount
              ? "Final payment"
              : "Final payment (no deposit recorded, so full budget)",
            (project.budget_amount ?? 0) - (project.deposit_amount ?? 0),
            project.invoice_paid_at,
          );
        }
      }
      // Maintenance counts only when a payment is recorded (no assuming).
      // Monthly payments count in the month they pay for; yearly ones when paid.
      for (const pay of payments) {
        if (pay.project_id !== project.id) continue;
        const monthly = isMonthlyPayment(pay);
        const when = monthly ? servicedDate(pay) : pay.paid_at;
        if (!matchesDate(parseDate(when))) continue;
        add(
          project,
          monthly ? `Monthly maintenance: ${coveredMonthLabel(pay)}` : "Yearly maintenance payment",
          pay.amount,
          when,
          monthly,
          monthly ? pay.paid_at.slice(0, 10) : undefined,
        );
      }
    } else {
      if (project.onboarding_paid_at && project.onboarding_fee) {
        if (matchesDate(parseDate(project.onboarding_paid_at))) {
          add(project, "Onboarding fee", project.onboarding_fee, project.onboarding_paid_at);
        }
      }
      for (const m of months) {
        if (m.project_id !== project.id) continue;
        if (matchesDate(parseDate(m.month))) {
          const calls = (m.calls_held ?? 0) * (project.price_per_call ?? 0);
          add(project, `${m.calls_held} calls held${m.paid_at ? "" : " (not paid yet)"}`, calls, m.month);
          add(project, "Retainer", m.retainer_amount ?? 0, m.month, true);
        }
      }
    }
  }

  return items;
}

// Per-project totals (for figures and trend charts).
function collectRevenueLines(
  projects: Project[],
  months: SalesMonth[],
  matchesDate: (date: Date) => boolean,
  payments: MaintenancePayment[] = [],
) {
  const byProject = new Map<string, { project: Project; amount: number }>();
  for (const item of collectRevenueItems(projects, months, matchesDate, payments)) {
    const line = byProject.get(item.project.id) ?? { project: item.project, amount: 0 };
    line.amount += item.amount;
    byProject.set(item.project.id, line);
  }
  return [...byProject.values()];
}

// Every item counted as revenue in any period, with what it is.
export function revenueItemsForPeriod(
  projects: Project[],
  months: SalesMonth[],
  matchesDate: (date: Date) => boolean,
  payments: MaintenancePayment[] = [],
): RevenueItem[] {
  return collectRevenueItems(projects, months, matchesDate, payments).sort((a, b) => b.amount - a.amount);
}

// Every item counted as revenue in one calendar month, with what it is.
export function revenueItemsForMonth(
  projects: Project[],
  months: SalesMonth[],
  year: number,
  month: number,
  payments: MaintenancePayment[] = [],
): RevenueItem[] {
  return collectRevenueItems(
    projects,
    months,
    (d) => d.getFullYear() === year && d.getMonth() === month,
    payments,
  ).sort((a, b) => b.amount - a.amount);
}

// Revenue for one calendar month, split by client type (for trend charts).
export function revenueForMonth(
  projects: Project[],
  months: SalesMonth[],
  year: number,
  month: number,
  payments: MaintenancePayment[] = [],
): { web: number; sales: number } {
  const b = toBreakdown(
    collectRevenueLines(
      projects,
      months,
      (d) => d.getFullYear() === year && d.getMonth() === month,
      payments,
    ),
  );
  return { web: b.websiteTotal, sales: b.salesTotal };
}

export function computeFinancialSummary(
  projects: Project[],
  months: SalesMonth[] = [],
  payments: MaintenancePayment[] = [],
): FinancialSummary {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // Website: deals not signed yet (no deposit paid), at their full price.
  // Once the deposit is paid the rest of the job is owed, so it moves to
  // Outstanding. Sales System: what's still to come to hit the projection —
  // unpaid onboarding + calls still owed under the guarantee.
  const pipelineValue = toBreakdown([
    ...projects
      .filter(
        (p) =>
          isOpenWebsite(p) &&
          p.invoice_paid_at == null &&
          p.deposit_paid_at == null &&
          stageIndex(p.stage) < PROJECT_COMPLETE_INDEX,
      )
      .map((p) => ({ project: p, amount: p.budget_amount ?? 0 })),
    ...projects
      .filter(isLiveSalesClient)
      .map((p) => ({
        project: p,
        amount: getPilotStatus(p, months).remainingProjected,
      })),
  ]);

  // Website: the balance on every signed job (deposit paid) not paid in full.
  // Finished jobs have had the final invoice sent: due now. Jobs still being
  // built: owed, but not invoiced yet (due: false).
  // Sales System: calls held (and retainers) not marked paid yet.
  const outstanding = toBreakdown([
    ...projects
      .filter(
        (p) =>
          isOpenWebsite(p) &&
          p.invoice_paid_at == null &&
          (p.deposit_paid_at != null || stageIndex(p.stage) >= PROJECT_COMPLETE_INDEX),
      )
      .map((p) => ({
        project: p,
        amount: (p.budget_amount ?? 0) - (p.deposit_amount ?? 0),
        due: stageIndex(p.stage) >= PROJECT_COMPLETE_INDEX,
      })),
    ...projects
      .filter((p) => !isWebsite(p))
      .map((p) => ({
        project: p,
        amount: getPilotStatus(p, months).unpaidAmount,
        due: true,
      })),
    // Yearly maintenance that's come due with no payment recorded.
    ...projects
      .filter(
        (p) =>
          hasActiveMaintenance(p) &&
          billingOf(p) === "yearly" &&
          yearlyStatus(p, payments, now).overdue,
      )
      .map((p) => ({ project: p, amount: p.maintenance_fee, note: "Yearly maintenance renewal overdue", due: true })),
    // Monthly maintenance months with no payment recorded.
    ...projects
      .filter((p) => hasActiveMaintenance(p) && billingOf(p) === "monthly")
      .flatMap((p) =>
        unpaidMonths(p, payments, now).map((m) => ({
          project: p,
          amount: (p.maintenance_fee ?? 0) / 12,
          note: `Monthly maintenance not paid: ${m}`,
          due: true,
        })),
      ),
  ]);

  const revenueThisYear = toBreakdown(
    collectRevenueLines(
      projects,
      months,
      (d) => d.getFullYear() === currentYear,
      payments,
    ),
  );

  const revenueThisMonth = toBreakdown(
    collectRevenueLines(
      projects,
      months,
      (d) => d.getFullYear() === currentYear && d.getMonth() === currentMonth,
      payments,
    ),
  );

  // maintenance_fee is stored as the yearly amount. Only clients actually
  // billed monthly count as recurring monthly revenue (MRR).
  const monthlyMaintenance = toBreakdown(
    projects
      .filter((p) => hasActiveMaintenance(p) && billingOf(p) === "monthly")
      .map((p) => ({ project: p, amount: (p.maintenance_fee ?? 0) / 12 })),
  );
  const annualMaintenance = toBreakdown(
    projects
      .filter((p) => hasActiveMaintenance(p) && billingOf(p) === "yearly")
      .map((p) => ({ project: p, amount: p.maintenance_fee })),
  );

  return {
    pipelineValue,
    outstanding,
    revenueThisMonth,
    revenueThisYear,
    monthlyMaintenance,
    annualMaintenance,
  };
}

// One line per client for revenue breakdowns: their total, split into project
// money (deposits, final payments, onboarding, calls) and maintenance/retainer.
export function byClient(items: RevenueItem[]): RevenueItem[] {
  const groups = new Map<string, { project: Project; work: number; upkeep: number; date: string }>();
  for (const i of items) {
    const g = groups.get(i.project.id) ?? { project: i.project, work: 0, upkeep: 0, date: i.date };
    const isUpkeep = /maintenance|retainer/i.test(i.source);
    if (isUpkeep) g.upkeep += i.amount;
    else g.work += i.amount;
    if (i.date > g.date) g.date = i.date;
    groups.set(i.project.id, g);
  }
  const eur = (n: number) =>
    new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  return [...groups.values()]
    .map((g) => {
      const workLabel = g.project.client_type === "sales_system" ? "Onboarding & calls" : "Project";
      const upkeepLabel = g.project.client_type === "sales_system" ? "Retainer" : "Maintenance";
      const source =
        g.work > 0 && g.upkeep > 0
          ? `${workLabel} ${eur(g.work)} · ${upkeepLabel} ${eur(g.upkeep)}`
          : g.upkeep > 0
            ? upkeepLabel
            : workLabel;
      return { project: g.project, amount: g.work + g.upkeep, source, date: g.date, recurring: g.work === 0 };
    })
    .sort((a, b) => b.amount - a.amount);
}
