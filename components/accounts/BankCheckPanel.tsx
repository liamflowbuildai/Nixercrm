import Link from "next/link";
import { EURO_TRANSFERS, STATEMENT_FROM, STATEMENT_TO, type BankCheck } from "@/lib/bank";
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
  const ok = check.matched.filter((m) => m.sameMonth);
  const missing = check.crmOnly.filter((c) => c.why === "missing");
  const cash = check.crmOnly.filter((c) => c.why === "cash");
  const explained = check.crmOnly.filter((c) => c.why === "explained");
  const assumed = check.crmOnly.filter((c) => c.why === "assumed");
  const before = check.crmOnly.filter((c) => c.why === "before-statement");
  const euro = EURO_TRANSFERS.reduce((s, t) => s + t.amount, 0);

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-muted">
        Revolut &quot;Main&quot; statement, {fmt(STATEMENT_FROM)} – {fmt(STATEMENT_TO)} 2026: clients paid in{" "}
        <span className="text-fg">{formatCurrency(check.totals.bank)}</span>. The CRM records{" "}
        <span className="text-fg">{formatCurrency(check.totals.crm)}</span> for 2026 up to the same date.
      </p>

      <Group title="In the CRM, not in the bank: needs checking" tone="text-danger" count={missing.length}>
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

      <Group title="Paid, but in the wrong month in the CRM" tone="text-accent-lt" count={wrongMonth.length}>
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

      <Group title="In the bank, not in the CRM" tone="text-accent-lt" count={check.bankOnly.length}>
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

      <Group title="Monthly maintenance the CRM assumes was paid, not in the bank" tone="text-fg" count={assumed.length}>
        {assumed.map(({ crm }, i) => (
          <li key={i}>
            <Link href={`/projects/${crm.project.id}`} className={`${row} hover:text-accent`}>
              <span className="text-fg">{crm.project.name}</span>
              <span className="hidden text-muted sm:block">{fmt(crm.date).replace(/^\d+ /, "")}</span>
              <span className="tnum text-right text-fg">{formatCurrency(crm.amount)}</span>
            </Link>
          </li>
        ))}
      </Group>

      <Group title="Explained: reached you another way" tone="text-ok" count={explained.length}>
        {explained.map(({ crm, note }, i) => (
          <li key={i} className={row}>
            <span className="text-fg">
              {crm.project.name}
              <span className="block text-xs text-dim">{note}</span>
            </span>
            <span className="hidden text-muted sm:block">
              {crm.source} · {fmt(crm.date)}
            </span>
            <span className="tnum text-right text-fg">{formatCurrency(crm.amount)}</span>
          </li>
        ))}
      </Group>

      <Group title="Paid in cash (expected not to be in the bank)" tone="text-fg" count={cash.length}>
        {cash.map(({ crm }, i) => (
          <li key={i} className={row}>
            <span className="text-fg">{crm.project.name}</span>
            <span className="hidden text-muted sm:block">
              {crm.source} · {fmt(crm.date)}
            </span>
            <span className="tnum text-right text-fg">{formatCurrency(crm.amount)}</span>
          </li>
        ))}
      </Group>

      <Group title="Before the statement starts (6 Mar)" tone="text-fg" count={before.length}>
        {before.map(({ crm }, i) => (
          <li key={i} className={row}>
            <span className="text-fg">{crm.project.name}</span>
            <span className="hidden text-muted sm:block">
              {crm.source} · {fmt(crm.date)}
            </span>
            <span className="tnum text-right text-fg">{formatCurrency(crm.amount)}</span>
          </li>
        ))}
      </Group>

      <Group title="Matched: same amount, same month" tone="text-ok" count={ok.length}>
        {ok.map(({ bank, crm }, i) => (
          <li key={i} className={row}>
            <span className="text-fg">{crm.project.name}</span>
            <span className="hidden text-muted sm:block">
              {crm.source} · {fmt(bank.date)}
            </span>
            <span className="tnum text-right text-fg">{formatCurrency(bank.amount)}</span>
          </li>
        ))}
      </Group>

      <p className="border-t border-border pt-4 text-xs text-dim">
        The {formatCurrency(euro)} of &quot;From Euro&quot; transfers (Mar–Jul) are client payments: Home Perfection
        (4 × €533.19), MD Transport (€745), and the RF Electrical and Prestige Barbers halves (€296.80 + €242.80). The €20
        from Liam (19 Mar) was your own money for Google Ads, not income.
      </p>
    </div>
  );
}
