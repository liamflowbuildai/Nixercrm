"use client";

import { ColumnChart } from "@/components/charts/ColumnChart";

const eur = (n: number) =>
  n >= 10000 ? `€${Math.round(n / 1000)}K` : `€${Math.round(n).toLocaleString("en-IE")}`;

export function SalesWonChart({
  data,
}: {
  data: Array<{ key: string; label: string; web: number; sales: number }>;
}) {
  return (
    <ColumnChart
      ariaLabel="Value of projects won per month, websites and sales system"
      data={data.map((d) => ({ key: d.key, label: d.label, values: { web: d.web, sales: d.sales } }))}
      series={[
        { key: "sales", label: "Sales System", color: "var(--series-sales)" },
        { key: "web", label: "Websites", color: "var(--series-web)" },
      ]}
      format={eur}
    />
  );
}
