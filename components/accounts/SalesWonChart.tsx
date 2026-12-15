"use client";

import { useState } from "react";
import Link from "next/link";
import { ColumnChart } from "@/components/charts/ColumnChart";

const short = (n: number) =>
  n >= 10000 ? `€${Math.round(n / 1000)}K` : `€${Math.round(n).toLocaleString("en-IE")}`;
const eur = (n: number) => `€${Math.round(n).toLocaleString("en-IE")}`;

export type WonMonth = {
  key: string;
  label: string;
  web: number;
  sales: number;
  maint: number;
  deals: Array<{
    id: string;
    name: string;
    date: string;
    value: number;
    maintenance: number;
    billing: "monthly" | "yearly" | null;
    salesSystem: boolean;
  }>;
};

// Click a month to see the jobs that made it up. Defaults to the latest month
// with a sale.
export function SalesWonChart({ data }: { data: WonMonth[] }) {
  const lastWithDeals = data.map((d) => d.deals.length > 0).lastIndexOf(true);
  const [selected, setSelected] = useState<number>(lastWithDeals >= 0 ? lastWithDeals : data.length - 1);
  const month = data[selected];
  const build = month.web + month.sales;

  return (
    <div className="flex flex-col gap-6">
      <ColumnChart
        ariaLabel="Value of projects won per month: websites, sales system and first-year maintenance. Click a month for its jobs."
        data={data.map((d) => ({ key: d.key, label: d.label, values: { web: d.web, sales: d.sales, maint: d.maint } }))}
        series={[
          { key: "sales", label: "Sales System", color: "var(--series-sales)" },
          { key: "web", label: "Websites", color: "var(--series-web)" },
          { key: "maint", label: "Maintenance, first 12 months", color: "var(--series-maint)" },
        ]}
        format={short}
        selected={selected}
        onSelect={setSelected}
      />

      <div>
        <div className="flex items-baseline justify-between border-b border-border-strong pb-2">
          <h3 className="text-sm font-semibold text-fg">{month.label}</h3>
          <span className="tnum text-sm text-fg">{eur(build + month.maint)}</span>
        </div>
        {month.deals.length === 0 ? (
          <p className="py-3 text-sm text-muted">No jobs signed this month.</p>
        ) : (
          <ul className="text-sm">
            {month.deals.map((d) => (
              <li key={d.id} className="flex items-baseline gap-3 border-b border-border py-2.5">
                <Link href={`/projects/${d.id}`} className="text-fg hover:text-accent-lt">
                  {d.name}
                </Link>
                <span className="text-xs text-dim">
                  {new Date(`${d.date}T00:00:00`).toLocaleDateString("en-IE", { day: "numeric", month: "short" })}
                </span>
                <span className="ml-auto text-right">
                  <span className="tnum text-fg">{eur(d.value)}</span>
                  <span className="block text-xs text-muted">
                    {d.salesSystem
                      ? "Sales System, projected"
                      : d.maintenance > 0
                        ? `+ ${eur(d.maintenance)} maintenance (${
                            d.billing === "yearly" ? "yearly" : `${eur(d.maintenance / 12)}/mo`
                          })`
                        : "Build only"}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {month.deals.length > 0 && (
          <p className="tnum pt-2 text-xs text-dim">
            {eur(build)} build{month.maint > 0 ? ` + ${eur(month.maint)} first-year maintenance` : ""}
          </p>
        )}
      </div>
    </div>
  );
}
