import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import { getPilotStatus } from "@/lib/sales";
import { isLostStage, stageLabel } from "@/lib/stages";
import { MAINTENANCE_NOT_SET_UP, getProjectWarnings } from "@/lib/warnings";
import type { MaintenancePayment, Project, SalesMonth } from "@/lib/types";

export function ProjectCard({
  project,
  months = [],
  payments = [],
}: {
  project: Project;
  months?: SalesMonth[];
  payments?: MaintenancePayment[];
}) {
  const all = getProjectWarnings(project, months, payments);
  const noMaintenance = all.includes(MAINTENANCE_NOT_SET_UP);
  const warnings = all.filter((w) => w !== MAINTENANCE_NOT_SET_UP);
  const isSales = project.client_type === "sales_system";
  const pilot = isSales ? getPilotStatus(project, months) : null;

  return (
    <div className="rounded-xl border border-border bg-surface-2 p-3 text-sm transition-colors hover:border-border-strong">
      <div className="flex items-start gap-2">
        <Link
          href={`/projects/${project.id}`}
          className="mr-auto font-medium text-fg hover:text-accent"
        >
          {project.name}
        </Link>
        {noMaintenance && (
          <span
            title={MAINTENANCE_NOT_SET_UP}
            aria-label={MAINTENANCE_NOT_SET_UP}
            className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-danger text-[11px] font-bold leading-none text-bg"
          >
            !
          </span>
        )}
        {warnings.length > 0 && (
          <span title={warnings.join(" ")} className="shrink-0 text-danger">
            ⚠
          </span>
        )}
        {project.live_url && (
          <a
            href={project.live_url}
            target="_blank"
            rel="noreferrer"
            onPointerDown={(e) => e.stopPropagation()}
            className="text-muted hover:text-accent"
            title="Open live site"
          >
            ↗
          </a>
        )}
      </div>
      {project.client_name && (
        <p className="mt-1 text-muted">{project.client_name}</p>
      )}
      {isLostStage(project.stage) ? (
        <p className="mt-1 text-xs text-dim">
          Lost at {project.lost_from_stage ? stageLabel(project.lost_from_stage) : "unknown stage"}
        </p>
      ) : pilot ? (
        pilot.projectedValue > 0 && (
          <p className="mt-1 text-xs text-muted">
            {formatCurrency(pilot.projectedValue)} projected
            {pilot.guaranteedCalls > 0 &&
              ` · ${pilot.callsHeld}/${pilot.guaranteedCalls} calls`}
          </p>
        )
      ) : (
        project.budget_amount != null && (
          <p className="mt-1 text-xs text-muted">
            €{project.budget_amount.toLocaleString()}
          </p>
        )
      )}
    </div>
  );
}
