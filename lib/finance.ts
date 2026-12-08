import { stageIndex } from "./stages";
import { getPilotStatus, isLiveSalesClient } from "./sales";
import { billingOf, hasActiveMaintenance, monthlyMaintenanceIn, monthlyStart, yearlyStatus } from "./maintenance";
import type { MaintenancePayment, Project, SalesMonth } from "./types";

const PROJECT_COMPLETE_INDEX = stageIndex("project_complete");

export type FinancialLine = {
  project: Project;
  amount: number;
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
  rawLines: Array<{ project: Project; amount: number | null | undefined }>,
): FinancialBreakdown {
  const lines = rawLines
    .map(({ project, amount }) => ({ project, amount: amount ?? 0 }))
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
  date: string; // YYYY-MM-DD the money counts on (1st of the month for monthly items)
};

function collectRevenueItems(
  projects: Project[],
  months: SalesMonth[],
  matchesDate: (date: Date) => boolean,
  payments: MaintenancePayment[] = [],
): RevenueItem[] {
  const items: RevenueItem[] = [];
  const add = (project: Project, source: string, amount: number, date: string, recurring = false) => {
    if (amount > 0) items.push({ project, source, amount, recurring, date: date.slice(0, 10) });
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
      const start = billingOf(project) === "monthly" ? monthlyStart(project) : null;
      for (const pay of payments) {
        if (pay.project_id !== project.id || !matchesDate(parseDate(pay.paid_at))) continue;
        // Once a client is on monthly billing, their monthly fee is the
        // maintenance income — a yearly payment logged from that month on
        // would double count it. Yearly payments from before the switch stay.
        if (start && pay.paid_at.slice(0, 7) >= start.slice(0, 7)) continue;
        add(project, "Yearly maintenance payment", pay.amount, pay.paid_at);
      }
      if (start) {
        const now = new Date();
        const d = parseDate(start);
        d.setDate(1);
        while (d <= now) {
          if (matchesDate(d)) {
            add(
              project,
              "Monthly maintenance (assumed paid)",
              monthlyMaintenanceIn(project, d.getFullYear(), d.getMonth()),
              `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`,
              true,
            );
          }
          d.setMonth(d.getMonth() + 1);
        }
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

  // Website: money remaining on jobs still being worked on (a paid deposit
  // comes off the budget). Sales System: what's still to come to hit the
  // projection — unpaid onboarding + calls still owed under the guarantee.
  const pipelineValue = toBreakdown([
    ...projects
      .filter(
        (p) =>
          isOpenWebsite(p) &&
          p.invoice_paid_at == null &&
          stageIndex(p.stage) < PROJECT_COMPLETE_INDEX,
      )
      .map((p) => ({
        project: p,
        amount: (p.budget_amount ?? 0) - (p.deposit_amount ?? 0),
      })),
    ...projects
      .filter(isLiveSalesClient)
      .map((p) => ({
        project: p,
        amount: getPilotStatus(p, months).remainingProjected,
      })),
  ]);

  // Website: finished work with no invoice payment recorded yet.
  // Sales System: calls held (and retainers) not marked paid yet.
  const outstanding = toBreakdown([
    ...projects
      .filter(
        (p) =>
          isOpenWebsite(p) &&
          p.invoice_paid_at == null &&
          stageIndex(p.stage) >= PROJECT_COMPLETE_INDEX,
      )
      .map((p) => ({
        project: p,
        amount: (p.budget_amount ?? 0) - (p.deposit_amount ?? 0),
      })),
    ...projects
      .filter((p) => !isWebsite(p))
      .map((p) => ({
        project: p,
        amount: getPilotStatus(p, months).unpaidAmount,
      })),
    // Yearly maintenance that's come due with no payment recorded.
    ...projects
      .filter(
        (p) =>
          hasActiveMaintenance(p) &&
          billingOf(p) === "yearly" &&
          yearlyStatus(p, payments, now).overdue,
      )
      .map((p) => ({ project: p, amount: p.maintenance_fee })),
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
