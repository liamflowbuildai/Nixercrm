import { addMaintenancePayment, deleteMaintenancePayment } from "@/app/(app)/actions";
import { formatCurrency } from "@/lib/format";
import { monthlyStatus } from "@/lib/maintenance";
import type { MaintenancePayment, Project } from "@/lib/types";

const input =
  "rounded-xl border border-border-strong bg-bg px-2 py-1.5 text-sm text-fg outline-none focus:border-accent";

// Monthly maintenance: each month since billing started, paid or not, and a
// way to record a payment. Only recorded payments count as income.
export function MonthlyMaintenancePanel({
  project,
  payments,
}: {
  project: Project;
  payments: MaintenancePayment[];
}) {
  const rows = monthlyStatus(project, payments);
  const monthly = Math.round(((project.maintenance_fee ?? 0) / 12) * 100) / 100;
  const add = addMaintenancePayment.bind(null, project.id);
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const unpaid = rows.filter((r) => !r.payment).length;

  return (
    <section className="max-w-2xl">
      <h2 className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Monthly maintenance</h2>
      <p className={`mb-4 text-sm ${unpaid ? "text-danger" : "text-ok"}`}>
        {formatCurrency(monthly)}/month ·{" "}
        {unpaid ? `${unpaid} month${unpaid === 1 ? "" : "s"} not paid` : "All paid up"}
      </p>

      <form action={add} className="mb-5 flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">For month</span>
          <input name="covers_month" type="month" defaultValue={thisMonth} required className={input} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Paid on</span>
          <input name="paid_at" type="date" defaultValue={now.toISOString().slice(0, 10)} required className={input} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-muted">Amount €</span>
          <input name="amount" type="number" step="0.01" min={0} required defaultValue={monthly} className={`${input} w-24`} />
        </label>
        <button
          type="submit"
          className="rounded-full bg-accent px-4 py-1.5 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-lt"
        >
          Record payment
        </button>
      </form>

      <ul className="flex flex-col">
        {rows.map((r) => (
          <li key={r.key} className="flex items-center justify-between gap-4 border-b border-border py-2 text-sm">
            <span className="text-fg">{r.label}</span>
            {r.payment ? (
              <span className="flex items-center gap-4">
                <span className="text-ok">✓ Paid {formatCurrency(r.payment.amount)}</span>
                <form action={deleteMaintenancePayment.bind(null, r.payment.id, project.id)}>
                  <button type="submit" className="text-muted hover:text-danger" title="Remove this payment">
                    ✕
                  </button>
                </form>
              </span>
            ) : (
              <span className="text-danger">Not paid</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
