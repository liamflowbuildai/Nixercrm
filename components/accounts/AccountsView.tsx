import { Figure, FigureRow, Panel, Section } from "@/components/dashboard/Figure";
import {
  CORPORATION_TAX,
  SET_ASIDE_CORPORATION_TAX,
  DIRECTORS,
  EMPLOYER_PRSI,
  RETAIN_SHARE,
  META_BUFFER,
  META_BUFFER_DAYS,
  META_BUFFER_PER_DAY,
  VAT_THRESHOLD_SERVICES,
  adPerformance,
  corporationTaxSetAside,
  directorsPay,
  monthlyPnl,
  salesWonByMonth,
  sumPnl,
} from "@/lib/accounts";
import type { AdSpend, DirectorPay, MaintenancePayment, Project, SalesMonth } from "@/lib/types";
import { WagesForm } from "@/components/accounts/WagesForm";
import { SalesWonChart } from "@/components/accounts/SalesWonChart";
import { StripePanel } from "@/components/accounts/StripePanel";
import type { StripeSummary } from "@/lib/stripe";
import { expenseTotal, expensesForMonth } from "@/lib/expenses";
import { adSpendForMonth } from "@/lib/adspend";
import { PnlTable } from "@/components/accounts/PnlTable";
import { BankCheckPanel } from "@/components/accounts/BankCheckPanel";
import { bankCheck } from "@/lib/bank";
import { byClient, computeFinancialSummary, revenueItemsForMonth } from "@/lib/finance";
import { formatCurrency } from "@/lib/format";

const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n * 100)}%`);
const eur = (n: number) => formatCurrency(n);
const signed = (n: number) => `${n < 0 ? "−" : ""}${formatCurrency(Math.abs(n))}`;
const th = "py-2 pr-4 text-right font-normal text-dim first:text-left";
const td = "py-2 pr-4 text-right first:text-left";

export function AccountsView({
  projects,
  months,
  adSpend,
  maintenancePayments,
  directorPay = [],
  stripe,
}: {
  projects: Project[];
  months: SalesMonth[];
  adSpend: AdSpend[];
  maintenancePayments: MaintenancePayment[];
  directorPay?: DirectorPay[];
  stripe?: StripeSummary;
}) {
  const now = new Date();
  const pnl = monthlyPnl(projects, months, adSpend, maintenancePayments, 12, directorPay, stripe?.feesByMonth ?? {});
  const thisYear = pnl.filter((r) => r.year === now.getFullYear());
  const ytd = sumPnl(thisYear);
  const ct = corporationTaxSetAside(ytd.profit);
  const won = salesWonByMonth(projects, months, 12);
  const bestWon = won.reduce((best, m) => (m.web + m.sales > best.web + best.sales ? m : best), won[0]);
  const year = now.getFullYear();
  const untrackedMonths = thisYear.filter((r) => !r.tracked && r.income > 0).length;
  const wagesByDirector = DIRECTORS.map((d) => ({
    name: d,
    total: thisYear.reduce((s, r) => s + (r.wagesBy[d] ?? 0), 0),
  }));
  const monthKey = `${year}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const thisMonthWages = Object.fromEntries(
    DIRECTORS.map((d) => [d, directorPay.find((w) => w.month.startsWith(monthKey) && w.director === d)?.amount ?? 0]),
  );
  const pay = directorsPay(pnl);
  const ads = adPerformance(projects, months, adSpend, 6);
  const rolling12 = sumPnl(pnl).income;
  const vatShare = rolling12 / VAT_THRESHOLD_SERVICES;
  const fin = computeFinancialSummary(projects, months, maintenancePayments);
  const recurring = fin.monthlyMaintenance.total;
  const fixedCosts = expenseTotal(now.getFullYear(), now.getMonth());
  const coverage = fixedCosts > 0 ? recurring / fixedCosts : null;

  return (
    <div className="flex min-w-0 flex-col gap-14 [&>*]:min-w-0">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Accounts</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted">
          FlowBuild AI Ltd. Profit, tax to set aside, what you and Paddy can pay yourselves, and what the ads
          bring back. Tax and pay figures are planning estimates. Confirm with your accountant before acting.
        </p>
      </div>

      <div>
        <h2 className="mb-4 text-lg font-semibold text-fg">{year} so far</h2>
        <FigureRow cols={5}>
          <Figure
            label={`Income ${year}`}
            value={eur(ytd.income)}
            sub={`Sales ${eur(ytd.sales)} · Web ${eur(ytd.web)} · MRR ${eur(ytd.mrr)}`}
          />
          <Figure
            label={`Expenses ${year}`}
            value={eur(ytd.expenses + ytd.ads)}
            sub={`Running costs ${eur(ytd.expenses)} · Meta ${eur(ytd.ads)}`}
          />
          <Figure
            label={`Wages ${year}`}
            value={eur(ytd.wages)}
            sub={wagesByDirector.map((d) => `${d.name} ${eur(d.total)}`).join(" · ")}
          />
          <Figure
            label={`Profit ${year}`}
            value={signed(ytd.profit)}
            sub={`${pct(ytd.margin)} margin, after expenses and wages`}
          />
          <Figure
            label="Corporation tax to set aside"
            value={eur(ct)}
            sub={
              SET_ASIDE_CORPORATION_TAX
                ? `${CORPORATION_TAX * 100}% of ${year} profit`
                : "Not set aside: start-up stage, per your accountant"
            }
          />
        </FigureRow>
        {untrackedMonths > 0 && (
          <p className="mt-3 text-xs text-danger">
            ⚠ Running costs are recorded from March 2026 (when the business account opened), so{" "}
            {untrackedMonths} earlier month{untrackedMonths === 1 ? "" : "s"} with income count no costs.
          </p>
        )}
      </div>

      <Section title="Sales won">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <div className="flex flex-col gap-6">
            <FigureRow cols={3}>
              <Figure
                label={`Won in ${won[won.length - 1].label}`}
                value={eur(won[won.length - 1].web + won[won.length - 1].sales)}
                sub={`${won[won.length - 1].deals.length} project${won[won.length - 1].deals.length === 1 ? "" : "s"}`}
              />
              <Figure
                label={`Won in ${won[won.length - 2].label}`}
                value={eur(won[won.length - 2].web + won[won.length - 2].sales)}
                sub={`${won[won.length - 2].deals.length} project${won[won.length - 2].deals.length === 1 ? "" : "s"}`}
              />
              <Figure label="Best month" value={eur(bestWon.web + bestWon.sales)} sub={bestWon.label} />
            </FigureRow>
            <ul className="flex flex-col text-sm">
              {won
                .slice()
                .reverse()
                .filter((m) => m.deals.length)
                .slice(0, 4)
                .map((m) => (
                  <li key={m.key} className="border-b border-border py-2">
                    <span className="text-muted">{m.label}: </span>
                    <span className="text-fg">
                      {m.deals.map((d) => `${d.project.name} ${eur(d.value)}`).join(" · ")}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
          <Panel title="Project value won per month" sub="Full price, counted in the month the client signed (deposit paid)">
            <SalesWonChart data={won.map(({ key, label, web, sales }) => ({ key, label, web, sales }))} />
          </Panel>
        </div>
      </Section>

      <Section title="Monthly profit & loss">
        <PnlTable
          rows={pnl
            .slice()
            .reverse()
            .map((r) => {
              const ad = adSpendForMonth(adSpend, r.year, r.month);
              return {
                key: r.key,
                label: r.label,
                sales: r.sales,
                web: r.web,
                mrr: r.mrr,
                income: r.income,
                expenses: r.expenses,
                ads: r.ads,
                wages: r.wages,
                wagesBy: r.wagesBy,
                profit: r.profit,
                margin: r.margin,
                tracked: r.tracked,
                incomeItems: byClient(revenueItemsForMonth(projects, months, r.year, r.month, maintenancePayments)).map((i) => ({
                  projectId: i.project.id,
                  name: i.project.name,
                  source: i.source,
                  amount: i.amount,
                })),
                expenseItems: r.tracked
                  ? [
                      ...expensesForMonth(r.year, r.month).map((e) => ({ name: e.name, amount: e.amount, oneOff: !!e.oneOff })),
                      ...(stripe?.feesByMonth[r.key] ? [{ name: "Stripe fees", amount: stripe.feesByMonth[r.key], oneOff: false }] : []),
                    ].sort((a, b) => b.amount - a.amount)
                  : [],
                adNote: ad.fromMeta
                  ? "(from Meta)"
                  : ad.isActual
                  ? "(actual total)"
                  : ad.daily > 0
                    ? `(${formatCurrency(ad.daily)}/day)`
                    : "(not entered)",
              };
            })}
          total={{ label: `${year} total`, ...ytd }}
        />
        <p className="mt-3 text-xs text-dim">
          Click a month to see its income and outgoings. Running costs come from the Revolut statement from
          March 2026; this month&apos;s are an estimate from last month&apos;s subscriptions until the next statement.
          Income: cash in for websites and maintenance, held calls and onboarding for sales clients.
        </p>
      </Section>

      {stripe?.connected && (
        <Section title="Stripe">
          <StripePanel stripe={stripe} />
        </Section>
      )}

      <Section title="Bank check">
        <BankCheckPanel check={bankCheck(projects, months, maintenancePayments)} />
      </Section>

      <Section title="Wages taken">
        <WagesForm
          monthKey={monthKey}
          current={thisMonthWages}
          history={pnl
            .filter((r) => r.wages > 0)
            .slice()
            .reverse()
            .map((r) => ({ label: r.label, wagesBy: r.wagesBy, total: r.wages }))}
          directors={DIRECTORS}
        />
      </Section>

      <Section title="What you can pay yourselves">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="border-t border-border pt-4">
            <p className="text-sm text-muted">Safe salary this month, each</p>
            <p className="mt-2 text-[48px] font-semibold leading-none tracking-[-0.05em] text-fg">
              {eur(pay.grossEach)}
            </p>
            <p className="mt-3 text-sm text-muted">
              Gross, for {DIRECTORS.join(" and ")} at 50/50.{" "}
              {DIRECTORS.some((d) => thisMonthWages[d] > 0)
                ? `Taken this month: ${DIRECTORS.map((d) => `${d} ${eur(thisMonthWages[d] ?? 0)}`).join(", ")}.`
                : "Nothing taken this month yet."}
            </p>
          </div>
          <Panel title="How that's worked out">
            <dl className="tnum text-sm">
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">
                  Profit this month ({pay.monthLabel}), before wages
                </dt>
                <dd className="text-fg">{signed(pay.avgProfit)}</dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Keep {RETAIN_SHARE * 100}% in the business</dt>
                <dd className="text-fg">−{eur(pay.retained)}</dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">
                  Plus a Meta buffer ({eur(META_BUFFER_PER_DAY)}/day × {META_BUFFER_DAYS} days = {eur(META_BUFFER)})
                </dt>
                <dd className="text-fg">−{eur(pay.metaBuffer)}</dd>
              </div>
              {SET_ASIDE_CORPORATION_TAX && (
                <div className="flex justify-between border-b border-border py-1.5">
                  <dt className="text-muted">
                    Corporation tax on what stays in the company ({CORPORATION_TAX * 100}%)
                  </dt>
                  <dd className="text-fg">−{eur(pay.taxSetAside)}</dd>
                </div>
              )}
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">Available for salaries</dt>
                <dd className="text-fg">{eur(pay.pot)}</dd>
              </div>
              <div className="flex justify-between border-b border-border py-1.5">
                <dt className="text-muted">
                  Split two ways, less employer PRSI (~{Math.round(EMPLOYER_PRSI * 1000) / 10}%)
                </dt>
                <dd className="font-semibold text-fg">{eur(pay.grossEach)} each</dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-dim">
              {SET_ASIDE_CORPORATION_TAX
                ? "Salary is a company cost, so corporation tax is only due on what stays in the company. That tax is set aside here each month. "
                : "Corporation tax isn't set aside, as your accountant advised it isn't a concern at this stage. "}
              Income tax, USC and employee PRSI come out of each salary through payroll.
              {" "}It uses this month&apos;s figures so far, so it will rise as more money comes in during the month.
            </p>
          </Panel>
        </div>
      </Section>

      <Section title="Ad return (Meta, own lead generation)">
        <div className="overflow-x-auto">
          <table className="tnum w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-border-strong">
                <th className={th}>Month</th>
                <th className={th}>Meta spend</th>
                <th className={th}>Deals added</th>
                <th className={th}>Cost per deal</th>
                <th className={th}>New clients</th>
                <th className={th}>Cost per client</th>
                <th className={th}>New client value</th>
                <th className={th}>Return per €1</th>
              </tr>
            </thead>
            <tbody>
              {ads
                .slice()
                .reverse()
                .map((a) => (
                  <tr key={a.key} className="border-b border-border">
                    <td className={`${td} text-muted`}>{a.label}</td>
                    <td className={`${td} text-fg`}>{a.ads ? eur(a.ads) : "—"}</td>
                    <td className={`${td} text-muted`}>{a.deals}</td>
                    <td className={`${td} text-muted`}>{a.costPerDeal != null ? eur(a.costPerDeal) : "—"}</td>
                    <td className={`${td} text-muted`}>{a.clients}</td>
                    <td className={`${td} text-muted`}>{a.costPerClient != null ? eur(a.costPerClient) : "—"}</td>
                    <td className={`${td} text-muted`}>{eur(a.clientValue)}</td>
                    <td className={`${td} text-fg`}>
                      {a.roas != null ? `€${a.roas.toFixed(2)}` : "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-dim">
          New clients: Sales System onboarding paid or website deposit paid that month. Their value: sales
          projected value (onboarding + guaranteed calls) or website budget. Deals added counts every new deal,
          including referrals, so cost per deal is a rough guide. Ad spend comes from the box on the Dashboard.
        </p>
      </Section>

      <Section title="Watch list">
        <div className="grid gap-10 lg:grid-cols-2">
          <Panel
            title={`VAT threshold: ${pct(vatShare)} of ${eur(VAT_THRESHOLD_SERVICES)}`}
            sub="Income in the last 12 months vs the VAT registration threshold for services"
          >
            <div className="h-2.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(100, vatShare * 100)}%`,
                  background: vatShare >= 0.8 ? "var(--danger)" : "var(--accent)",
                }}
              />
            </div>
            <p className="mt-3 text-sm text-muted">
              {eur(rolling12)} in the last 12 months.{" "}
              {vatShare >= 1
                ? "⚠ Over the threshold. Talk to your accountant about registering now."
                : vatShare >= 0.8
                  ? "⚠ Getting close. Plan for VAT registration with your accountant."
                  : `${eur(VAT_THRESHOLD_SERVICES - rolling12)} of headroom before you'd need to register.`}
            </p>
          </Panel>
          <Panel
            title={`Recurring income covers ${pct(coverage)} of fixed costs`}
            sub="Monthly maintenance (MRR) vs this month's fixed expenses, before ads"
          >
            <div className="h-2.5 overflow-hidden rounded-full bg-surface-3">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, (coverage ?? 0) * 100)}%` }}
              />
            </div>
            <p className="mt-3 text-sm text-muted">
              {eur(recurring)}/mo recurring vs {eur(fixedCosts)}/mo fixed expenses. Every client moved to monthly
              maintenance raises this floor.
            </p>
          </Panel>
        </div>
      </Section>
    </div>
  );
}
