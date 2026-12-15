import Link from "next/link";
import { formatCurrency } from "@/lib/format";
import type { Project } from "@/lib/types";

export type BreakdownItem = {
  project: Project;
  amount: number;
  source?: string; // what this line is (e.g. "Final payment")
  suffix?: string; // e.g. "/mo"
  value?: string; // overrides the € amount display (e.g. "12 / 30 calls")
  highlight?: boolean; // needs attention now (e.g. invoiced, not paid)
};

// Dropdown under a figure listing everything that makes up its total. Each
// line links to the client so a wrong date or amount can be fixed at source.
export function RevenueBreakdown({
  items,
  label = "What makes this up",
}: {
  items: BreakdownItem[];
  label?: string;
}) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs text-accent-lt hover:text-fg">
        {label} ({items.length}) ⌄
      </summary>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-dim">Nothing in this figure right now.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {items.map((item, i) => (
            <li
              key={`${item.project.id}-${i}`}
              className={`border-b border-border py-1.5 ${item.highlight ? "-ml-3 border-l-2 border-l-accent pl-2.5" : ""}`}
            >
              <Link href={`/projects/${item.project.id}`} className="flex justify-between gap-3 hover:text-accent">
                <span className="min-w-0">
                  <span className="block truncate text-fg">{item.project.name}</span>
                  {item.source && (
                    <span className={`block text-xs ${item.highlight ? "text-accent-lt" : "text-dim"}`}>{item.source}</span>
                  )}
                </span>
                <span className={`tnum shrink-0 ${item.highlight ? "font-semibold text-accent-lt" : "text-muted"}`}>
                  {item.value ?? `${formatCurrency(item.amount)}${item.suffix ?? ""}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
