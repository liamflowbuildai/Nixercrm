import Link from "next/link";
import type { RevenueItem } from "@/lib/finance";
import { formatCurrency } from "@/lib/format";

// Dropdown listing every item that makes up a revenue figure, each linking to
// the client so a wrong date or amount can be fixed at the source.
export function RevenueBreakdown({ items, label = "What makes this up" }: { items: RevenueItem[]; label?: string }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs text-accent-lt hover:text-fg">
        {label} ({items.length}) ⌄
      </summary>
      {items.length === 0 ? (
        <p className="mt-2 text-xs text-dim">Nothing counted yet this month.</p>
      ) : (
        <ul className="mt-2 flex flex-col">
          {items.map((item, i) => (
            <li key={`${item.project.id}-${i}`} className="border-b border-border py-1.5">
              <Link href={`/projects/${item.project.id}`} className="flex justify-between gap-3 hover:text-accent">
                <span className="min-w-0">
                  <span className="block truncate text-fg">{item.project.name}</span>
                  <span className="block text-xs text-dim">{item.source}</span>
                </span>
                <span className="tnum shrink-0 text-fg">{formatCurrency(item.amount)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}
