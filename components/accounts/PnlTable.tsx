"use client";

import Link from "next/link";
import { Fragment, useState } from "react";

export type PnlDetailRow = {
  key: string;
  label: string;
  sales: number;
  web: number;
  mrr: number;
  income: number;
  expenses: number;
  ads: number;
  wages: number;
  wagesBy: Record<string, number>;
  profit: number;
  margin: number | null;
  tracked: boolean;
  incomeItems: Array<{ projectId: string; name: string; source: string; amount: number }>;
  expenseItems: Array<{ name: string; amount: number; oneOff: boolean }>;
  adNote: string;
};

const eur = (n: number) =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const signed = (n: number) => `${n < 0 ? "−" : ""}${eur(Math.abs(n))}`;
const pct = (n: number | null) => (n == null ? "—" : `${Math.round(n * 100)}%`);
const th = "py-2 pr-4 text-right font-normal text-dim first:text-left";
const td = "py-2 pr-4 text-right first:text-left";

// Monthly P&L. Click a month to see every income item and every outgoing.
export function PnlTable({
  rows,
  total,
}: {
  rows: PnlDetailRow[];
  total: Omit<PnlDetailRow, "key" | "incomeItems" | "expenseItems" | "adNote" | "tracked" | "wagesBy">;
}) {
  const [open, setOpen] = useState<string | null>(rows[0]?.key ?? null);

  return (
    <div className="overflow-x-auto">
      <table className="tnum w-full min-w-[880px] text-sm">
        <thead>
          <tr className="border-b border-border-strong">
            <th className={th}>Month</th>
            <th className={th}>Sales</th>
            <th className={th}>Websites</th>
            <th className={th}>MRR</th>
            <th className={th}>Income</th>
            <th className={th}>Expenses</th>
            <th className={th}>Meta ads</th>
            <th className={th}>Wages</th>
            <th className={th}>Profit</th>
            <th className={th}>Margin</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isOpen = open === r.key;
            return (
              <Fragment key={r.key}>
                <tr
                  onClick={() => setOpen(isOpen ? null : r.key)}
                  className={`cursor-pointer border-b border-border transition-colors hover:bg-surface-1 ${isOpen ? "bg-surface-1" : ""}`}
                >
                  <td className={`${td} text-fg`}>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      className="inline-flex items-center gap-2 text-left"
                    >
                      <span className={`text-xs text-accent-lt transition-transform ${isOpen ? "rotate-90" : ""}`}>▸</span>
                      {r.label}
                    </button>
                  </td>
                  <td className={`${td} text-muted`}>{eur(r.sales)}</td>
                  <td className={`${td} text-muted`}>{eur(r.web)}</td>
                  <td className={`${td} text-muted`}>{eur(r.mrr)}</td>
                  <td className={`${td} text-fg`}>{eur(r.income)}</td>
                  <td className={`${td} text-muted`}>{r.tracked ? eur(r.expenses) : "—"}</td>
                  <td className={`${td} text-muted`}>{r.ads ? eur(r.ads) : "—"}</td>
                  <td className={`${td} text-muted`}>{r.wages ? eur(r.wages) : "—"}</td>
                  <td
                    className={`${td} ${!r.tracked ? "text-dim" : r.profit < 0 ? "text-danger" : "text-fg"}`}
                    title={r.tracked ? undefined : "No running costs recorded for this month"}
                  >
                    {signed(r.profit)}
                    {!r.tracked && "*"}
                  </td>
                  <td className={`${td} text-muted`}>{r.tracked ? pct(r.margin) : "—"}</td>
                </tr>
                {isOpen && (
                  <tr className="border-b border-border-strong bg-surface-1">
                    <td colSpan={10} className="px-4 pt-3 pb-5">
                      <div className="grid gap-8 md:grid-cols-2">
                        <div>
                          <p className="mb-2 flex justify-between text-xs text-dim">
                            <span>Income</span>
                            <span className="text-fg">{eur(r.income)}</span>
                          </p>
                          {r.incomeItems.length === 0 ? (
                            <p className="text-xs text-dim">No income this month.</p>
                          ) : (
                            <ul>
                              {r.incomeItems.map((i, n) => (
                                <li key={n} className="border-b border-border py-1.5">
                                  <Link href={`/projects/${i.projectId}`} className="flex justify-between gap-3 hover:text-accent">
                                    <span className="min-w-0">
                                      <span className="block truncate text-fg">{i.name}</span>
                                      <span className="block text-xs text-dim">{i.source}</span>
                                    </span>
                                    <span className="shrink-0 text-fg">{eur(i.amount)}</span>
                                  </Link>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div>
                          <p className="mb-2 flex justify-between text-xs text-dim">
                            <span>Outgoings</span>
                            <span className="text-fg">−{eur(r.expenses + r.ads + r.wages)}</span>
                          </p>
                          {!r.tracked && (
                            <p className="mb-2 text-xs text-dim">Running costs aren&apos;t recorded before March 2026, when the business account opened.</p>
                          )}
                          {(
                            <ul>
                              {r.expenseItems.map((e) => (
                                <li key={e.name} className="flex justify-between gap-3 border-b border-border py-1.5">
                                  <span className="text-muted">
                                    {e.name}
                                    {e.oneOff && <span className="ml-1.5 text-xs text-dim">one-off</span>}
                                  </span>
                                  <span className="text-fg">−{eur(e.amount)}</span>
                                </li>
                              ))}
                              <li className="flex justify-between gap-3 border-b border-border py-1.5">
                                <span className="text-muted">
                                  Meta ads <span className="text-xs text-dim">{r.adNote}</span>
                                </span>
                                <span className="text-fg">{r.ads ? `−${eur(r.ads)}` : "—"}</span>
                              </li>
                              {Object.entries(r.wagesBy)
                                .filter(([, v]) => v > 0)
                                .map(([name, v]) => (
                                  <li key={name} className="flex justify-between gap-3 border-b border-border py-1.5">
                                    <span className="text-muted">Wages: {name}</span>
                                    <span className="text-fg">−{eur(v)}</span>
                                  </li>
                                ))}
                            </ul>
                          )}
                          {(
                            <p className="mt-3 flex justify-between text-sm font-semibold">
                              <span className="text-fg">Profit</span>
                              <span className={r.profit < 0 ? "text-danger" : "text-fg"}>{signed(r.profit)}</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
          <tr className="font-semibold">
            <td className={`${td} text-fg`}>{total.label}</td>
            <td className={`${td} text-fg`}>{eur(total.sales)}</td>
            <td className={`${td} text-fg`}>{eur(total.web)}</td>
            <td className={`${td} text-fg`}>{eur(total.mrr)}</td>
            <td className={`${td} text-fg`}>{eur(total.income)}</td>
            <td className={`${td} text-fg`}>{eur(total.expenses)}</td>
            <td className={`${td} text-fg`}>{eur(total.ads)}</td>
            <td className={`${td} text-fg`}>{eur(total.wages)}</td>
            <td className={`${td} text-fg`}>{signed(total.profit)}</td>
            <td className={`${td} text-fg`}>{pct(total.margin)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
