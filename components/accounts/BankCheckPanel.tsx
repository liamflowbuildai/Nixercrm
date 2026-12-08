import Link from "next/link";
import { STATEMENT_TO, type BankCheck } from "@/lib/bank";
import { formatCurrency } from "@/lib/format";

const fmt = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IE", { day: "numeric", month: "short" });

function Group({ title, tone, children, count }: { title: string; tone: string; children: React.ReactNode; count: number }) {
  if (count === 0) return null;
  return (
    <div className="border-t border-border pt-4">
      <h3 className={`text-[15px] font-semibold ${tone}`}>
        {title} <span className="text-dim">({count})</span>
      </h3>
      <ul className="mt-2 flex flex-col text-sm">{children}</ul>
    </div>
  );
}

const row = "grid grid-cols-[1fr_auto] gap-x-4 border-b border-border py-2 sm:grid-cols-[1fr_16rem_6rem]";

// Bank (Revolut) client payments vs what the CRM records, to find wrong dates
// and missing money.
export function BankCheckPanel({ check }: { check: BankCheck }) {
  const wrongMonth = check.matched.filter((m) => !m.sameMonth);
  // Anything the CRM records that isn't matched to the bank or explained.
  const missing = check.crmOnly.filter((c) => c.why !== "explained" && c.why !== "cash");
  const covered = check.crmOnly
    .filter((c) => c.why === "explained" || c.why === "cash")
    .reduce((t, c) => t + c.crm.amount, 0);
  const matchedBank = check.matched.reduce((t, m) => t + m.bank.amount, 0);
  const matchedCrm = check.matched.reduce((t, m) => t + m.crm.amount, 0);
  // Money difference between what the CRM says and what's accounted for.
  const gap = check.totals.crm - (matchedCrm + covered) + Math.abs(matchedBank - matchedCrm);

  const problems = missing.length + wrongMonth.length + check.bankOnly.length;

  if (problems === 0 && Math.abs(gap) < 1) {
    return (
      <p className="border-t border-border pt-4 text-sm text-ok">
        ✓ Everything balances with the bank statement ({formatCurrency(check.totals.crm)} for 2026, to{" "}
        {fmt(STATEMENT_TO)}). Anything new that doesn&apos;t match will show here in red.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-danger/40 bg-danger/10 p-4">
      <p className="text-sm font-semibold text-danger">
        ⚠ {problems || "Something"} doesn&apos;t match the bank statement
        {Math.abs(gap) >= 1 && ` (${formatCurrency(Math.abs(gap))} out)`}. Check these:
      </p>

      <Group title="In the CRM, not in the bank" tone="text-danger" count={missing.length}>
        {missing.map(({ crm }, i) => (
          <li key={i}>
            <Link href={`/projects/${crm.project.id}`} className={`${row} hover:text-accent`}>
              <span className="text-fg">{crm.project.name}</span>
              <span className="hidden text-muted sm:block">
                {crm.source} · {fmt(crm.date)}
              </span>
              <span className="tnum text-right text-fg">{formatCurrency(crm.amount)}</span>
            </Link>
          </li>
        ))}
      </Group>

      <Group title="In the wrong month in the CRM" tone="text-danger" count={wrongMonth.length}>
        {wrongMonth.map(({ bank, crm }, i) => (
          <li key={i}>
            <Link href={`/projects/${crm.project.id}`} className={`${row} hover:text-accent`}>
              <span className="text-fg">
                {crm.project.name}
                <span className="block text-xs text-dim">{crm.source}</span>
              </span>
              <span className="hidden text-muted sm:block">
                CRM {fmt(crm.date)} → bank <span className="text-fg">{fmt(bank.date)}</span>
              </span>
              <span className="tnum text-right text-fg">{formatCurrency(bank.amount)}</span>
            </Link>
          </li>
        ))}
      </Group>

      <Group title="In the bank, not in the CRM" tone="text-danger" count={check.bankOnly.length}>
        {check.bankOnly.map((b, i) => (
          <li key={i} className={row}>
            <span className="text-fg">
              {b.from}
              {b.ref && <span className="block text-xs text-dim">{b.ref}</span>}
            </span>
            <span className="hidden text-muted sm:block">{fmt(b.date)}</span>
            <span className="tnum text-right text-fg">{formatCurrency(b.amount)}</span>
          </li>
        ))}
      </Group>
    </div>
  );
}
