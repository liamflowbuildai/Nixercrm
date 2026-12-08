import { formatCurrency } from "@/lib/format";
import type { StripeSummary } from "@/lib/stripe";

const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IE", { day: "numeric", month: "short" });

// Stripe at a glance: money waiting to pay out, fees, invoices still owed.
// Anything Stripe couldn't match to a client shows in red.
export function StripePanel({ stripe }: { stripe: StripeSummary }) {
  if (stripe.error) {
    return <p className="text-sm text-danger">⚠ Couldn&apos;t reach Stripe: {stripe.error}</p>;
  }
  const now = new Date();
  const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const owed = stripe.openInvoices.filter((i) => !i.ignored);
  const owedTotal = owed.reduce((s, i) => s + i.amount, 0);

  return (
    <div className="flex flex-col gap-5">
      <dl className="tnum grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
        <div>
          <dt className="text-muted">Waiting to pay out</dt>
          <dd className="mt-1 text-lg font-semibold text-fg">{formatCurrency(stripe.pending + Math.max(0, stripe.available))}</dd>
        </div>
        <div>
          <dt className="text-muted">Next payout</dt>
          <dd className="mt-1 text-lg font-semibold text-fg">
            {stripe.nextPayout ? `${formatCurrency(stripe.nextPayout.amount)} · ${fmt(stripe.nextPayout.date)}` : "None scheduled yet"}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Stripe fees this month</dt>
          <dd className="mt-1 text-lg font-semibold text-fg">{formatCurrency(stripe.feesByMonth[key] ?? 0)}</dd>
        </div>
        <div>
          <dt className="text-muted">Invoices still owed</dt>
          <dd className="mt-1 text-lg font-semibold text-fg">{formatCurrency(owedTotal)}</dd>
        </div>
      </dl>

      {owed.length > 0 && (
        <ul className="flex flex-col text-sm">
          {owed.map((i, n) => (
            <li key={n} className="flex justify-between gap-4 border-b border-border py-1.5">
              <span className="text-fg">
                {i.client} <span className="text-xs text-dim">{i.number}</span>
              </span>
              <span className="flex gap-4">
                {i.url && (
                  <a href={i.url} target="_blank" rel="noreferrer" className="text-accent-lt hover:text-fg">
                    View invoice ↗
                  </a>
                )}
                <span className="tnum text-fg">{formatCurrency(i.amount)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}

      {stripe.applied.length > 0 && (
        <p className="text-xs text-ok">✓ Just updated from Stripe: {stripe.applied.join(" · ")}</p>
      )}

      {stripe.issues.length > 0 && (
        <div className="rounded-xl border border-danger/40 bg-danger/10 p-4">
          <p className="text-sm font-semibold text-danger">⚠ Stripe payments the CRM couldn&apos;t place</p>
          <ul className="mt-2 flex flex-col text-sm">
            {stripe.issues.map((i, n) => (
              <li key={n} className="flex justify-between gap-4 border-b border-danger/20 py-1.5">
                <span className="text-fg">
                  {i.text} <span className="text-xs text-dim">· {fmt(i.date)}</span>
                </span>
                <span className="flex gap-4">
                  {i.url && (
                    <a href={i.url} target="_blank" rel="noreferrer" className="text-accent-lt hover:text-fg">
                      Invoice ↗
                    </a>
                  )}
                  <span className="tnum text-fg">{formatCurrency(i.amount)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
