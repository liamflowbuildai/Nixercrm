import { KanbanBoard } from "@/components/KanbanBoard";
import { ActiveProjectsList } from "@/components/ActiveProjectsList";
import { Figure, FigureRow, Panel } from "@/components/dashboard/Figure";
import { loadCrmData } from "@/lib/data";
import { byClient, computeFinancialSummary, revenueItemsForMonth } from "@/lib/finance";
import { RevenueBreakdown } from "@/components/dashboard/RevenueBreakdown";
import { mrrItems, outstandingItems, outstandingSub, pipelineItems, revenueItemsInYear, yearlyItems } from "@/lib/breakdowns";
import { formatCurrency } from "@/lib/format";
import { WEBSITE_STAGES } from "@/lib/stages";

export default async function WebsitePipelinePage() {
  const { websiteProjects, months, maintenancePayments } = await loadCrmData();
  const fin = computeFinancialSummary(websiteProjects, months, maintenancePayments);
  const active = websiteProjects.filter((p) => p.stage === "project_underway");
  const now = new Date();
  const monthName = now.toLocaleString("en-IE", { month: "long" });

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Website pipeline</h1>
        <p className="mt-1 text-sm text-muted">Website builds from first call to testimonial. Drag a card to move it.</p>
      </div>
      <FigureRow cols={3}>
        <Figure
          label="Pipeline value"
          value={formatCurrency(fin.pipelineValue.total)}
          sub="Deals not signed yet (no deposit paid)"
          extra={<RevenueBreakdown items={pipelineItems(fin.pipelineValue.lines, months)} />}
        />
        <Figure
          label="Outstanding"
          value={formatCurrency(fin.outstanding.total)}
          sub={outstandingSub(fin.outstanding.lines)}
          extra={<RevenueBreakdown items={outstandingItems(fin.outstanding.lines, months, maintenancePayments)} />}
        />
        <Figure
          label={`Revenue in ${monthName}`}
          value={formatCurrency(fin.revenueThisMonth.total)}
          sub="Deposits, final payments + maintenance"
          extra={<RevenueBreakdown items={byClient(revenueItemsForMonth(websiteProjects, months, now.getFullYear(), now.getMonth(), maintenancePayments))} />}
        />
        <Figure
          label={`Revenue ${now.getFullYear()}`}
          value={formatCurrency(fin.revenueThisYear.total)}
          sub="Deposits, final payments + maintenance"
          extra={<RevenueBreakdown items={revenueItemsInYear(websiteProjects, months, now.getFullYear(), maintenancePayments)} />}
        />
        <Figure
          label="Maintenance MRR"
          value={`${formatCurrency(fin.monthlyMaintenance.total)}/mo`}
          sub={`${fin.monthlyMaintenance.lines.length} monthly client${fin.monthlyMaintenance.lines.length === 1 ? "" : "s"}`}
          extra={<RevenueBreakdown items={mrrItems(fin.monthlyMaintenance.lines)} />}
        />
        <Figure
          label="Yearly maintenance"
          value={`${formatCurrency(fin.annualMaintenance.total)}/yr`}
          sub={`${fin.annualMaintenance.lines.length} yearly clients · move to monthly at renewal`}
          extra={<RevenueBreakdown items={yearlyItems(fin.annualMaintenance.lines, maintenancePayments)} />}
        />
      </FigureRow>
      <KanbanBoard
        id="website-kanban"
        stages={WEBSITE_STAGES}
        initialProjects={websiteProjects}
        payments={maintenancePayments}
      />
      <Panel title="Active projects">
        <ActiveProjectsList projects={active} />
      </Panel>
    </div>
  );
}
