// Line-by-line breakdowns behind the headline figures.
import type { BreakdownItem } from "@/components/dashboard/RevenueBreakdown";
import { byClient, revenueItemsForPeriod, type FinancialLine } from "./finance";
import { billingOf, monthlyStart, yearlyStatus } from "./maintenance";
import { getPilotStatus } from "./sales";
import { stageLabel } from "./stages";
import type { MaintenancePayment, Project, SalesMonth } from "./types";

const fmtDate = (d: Date) => d.toLocaleDateString("en-IE", { day: "numeric", month: "short", year: "numeric" });
const byAmount = (a: BreakdownItem, b: BreakdownItem) => b.amount - a.amount;

export function pipelineItems(lines: FinancialLine[], months: SalesMonth[]): BreakdownItem[] {
  return lines
    .map((l) => ({
      project: l.project,
      amount: l.amount,
      source:
        l.project.client_type === "sales_system"
          ? `${stageLabel(l.project.stage)} · unpaid onboarding + calls still owed (${getPilotStatus(l.project, months).callsHeld}/${l.project.guaranteed_calls ?? "?"} held)`
          : `${stageLabel(l.project.stage)} · not signed yet`,
    }))
    .sort(byAmount);
}

export function outstandingItems(
  lines: FinancialLine[],
  months: SalesMonth[],
  payments: MaintenancePayment[],
): BreakdownItem[] {
  return lines
    .map((l) => {
      const p = l.project;
      let source = l.note ?? (l.due === false ? `${stageLabel(p.stage)} · balance, to invoice when finished` : "Invoiced, not paid");
      if (p.client_type === "sales_system") source = "Calls held, not marked paid";
      else if (!l.note && p.invoice_paid_at && billingOf(p) === "yearly") {
        const due = yearlyStatus(p, payments).dueDate;
        source = `Yearly maintenance renewal${due ? ` due ${fmtDate(due)}` : ""}`;
      }
      return { project: p, amount: l.amount, source, highlight: l.due !== false };
    })
    // Due now (invoiced, not paid) first, then balances still to invoice.
    .sort((a, b) => Number(b.highlight) - Number(a.highlight) || byAmount(a, b));
}

// "€X invoiced, not paid · €Y to invoice" under the Outstanding figure.
export function outstandingSub(lines: FinancialLine[]): string {
  const due = lines.filter((l) => l.due !== false).reduce((s, l) => s + l.amount, 0);
  const later = lines.filter((l) => l.due === false).reduce((s, l) => s + l.amount, 0);
  const eur = (n: number) => `€${Math.round(n).toLocaleString("en-IE")}`;
  return later > 0 ? `${eur(due)} invoiced, not paid · ${eur(later)} to invoice` : "Invoiced or due, not paid yet";
}

export function revenueItemsInYear(
  projects: Project[],
  months: SalesMonth[],
  year: number,
  payments: MaintenancePayment[],
): BreakdownItem[] {
  return byClient(revenueItemsForPeriod(projects, months, (d) => d.getFullYear() === year, payments)).map((i) => ({
    project: i.project,
    amount: i.amount,
    source: i.source,
  }));
}

export function mrrItems(lines: FinancialLine[]): BreakdownItem[] {
  return lines
    .map((l) => {
      const start = monthlyStart(l.project);
      return {
        project: l.project,
        amount: l.amount,
        suffix: "/mo",
        source: start ? `Monthly since ${fmtDate(new Date(`${start.slice(0, 10)}T00:00:00`))}` : "Monthly",
      };
    })
    .sort(byAmount);
}

export function yearlyItems(lines: FinancialLine[], payments: MaintenancePayment[]): BreakdownItem[] {
  return lines
    .map((l) => {
      const s = yearlyStatus(l.project, payments);
      return {
        project: l.project,
        amount: l.amount,
        suffix: "/yr",
        source: s.dueDate
          ? s.overdue
            ? `Renewal overdue since ${fmtDate(s.dueDate)}`
            : `Renews ${fmtDate(s.dueDate)}`
          : "Renewal date unknown",
      };
    })
    .sort(byAmount);
}

export function earnedItems(projects: Project[], months: SalesMonth[]): BreakdownItem[] {
  return projects
    .map((p) => {
      const s = getPilotStatus(p, months);
      return {
        project: p,
        amount: s.earnedToDate,
        source: `of ${new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(s.projectedValue)} projected`,
      };
    })
    .filter((i) => i.amount > 0)
    .sort(byAmount);
}

export function pilotItems(projects: Project[], months: SalesMonth[]): BreakdownItem[] {
  return projects.map((p) => {
    const s = getPilotStatus(p, months);
    return {
      project: p,
      amount: s.callsHeld,
      value: `${s.callsHeld} / ${s.guaranteedCalls || "?"} calls`,
      source: s.extended ? "Extended past 90 days" : s.dayOfPilot != null ? `Day ${Math.min(s.dayOfPilot, 90)} of 90` : stageLabel(p.stage),
    };
  });
}
