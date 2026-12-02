import { saveDirectorPay } from "@/app/(app)/actions";
import { formatCurrency } from "@/lib/format";

const input =
  "w-full rounded-xl border border-border-strong bg-bg px-3 py-2 text-sm text-fg outline-none focus:border-accent";

// Enter what each director took in a month. Saving a month again overwrites it.
export function WagesForm({
  monthKey,
  current,
  history,
  directors,
}: {
  monthKey: string; // YYYY-MM
  current: Record<string, number>;
  history: Array<{ label: string; wagesBy: Record<string, number>; total: number }>;
  directors: string[];
}) {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <form action={saveDirectorPay} className="border-t border-border pt-4">
        <p className="mb-4 text-sm text-muted">
          Enter the total each of you took for a month. Saving the same month again replaces it.
        </p>
        <div className="grid grid-cols-[1.2fr_1fr_1fr] items-end gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-dim">Month</span>
            <input name="month" type="month" defaultValue={monthKey} required className={input} />
          </label>
          {directors.map((d) => (
            <label key={d} className="flex flex-col gap-1">
              <span className="text-xs text-dim">{d} €</span>
              <input
                name={`wages_${d}`}
                type="number"
                min={0}
                step="0.01"
                defaultValue={current[d] || ""}
                placeholder="0"
                className={input}
              />
            </label>
          ))}
        </div>
        <button
          type="submit"
          className="mt-3 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-accent-fg transition-colors hover:bg-accent-lt"
        >
          Save wages
        </button>
      </form>
      <div className="border-t border-border pt-4">
        <p className="mb-2 text-sm text-muted">Taken so far</p>
        {history.length === 0 ? (
          <p className="text-sm text-dim">Nothing recorded yet.</p>
        ) : (
          <ul className="tnum text-sm">
            {history.map((h) => (
              <li key={h.label} className="flex justify-between gap-4 border-b border-border py-1.5">
                <span className="text-muted">{h.label}</span>
                <span className="text-dim">
                  {directors.map((d) => `${d} ${formatCurrency(h.wagesBy[d] ?? 0)}`).join(" · ")}
                </span>
                <span className="text-fg">{formatCurrency(h.total)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
