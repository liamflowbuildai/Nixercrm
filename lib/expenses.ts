// FlowBuild business running costs, from the Revolut Business statement
// (Livan Oppertunities Ltd, account opened March 2026). Kept in code (no
// database); Claude updates it from each new statement.
//
// Left out on purpose:
// - Meta/Facebook ad charges: real ad spend comes from the Meta API.
// - Salaries to Liam / Paddy: entered as wages on the Accounts tab.
// - Money in ("From Euro" transfers, client payments): not costs.
//
// Past months use the exact charges from the statement. The current month and
// later use the RECURRING list as an estimate until the statement is in.

export type Expense = {
  name: string;
  amount: number;
  category: "Software" | "Banking" | "Advertising" | "Payroll taxes" | "One-off";
  oneOff?: boolean;
};

// Exact charges per month, from the statement (€, incl. any FX fee shown).
const ACTUAL: Record<string, Expense[]> = {
  "2026-03": [
    { name: "Instantly", amount: 42.23, category: "Software" },
    { name: "Payment fee: Home Perfection instalment", amount: 29.31, category: "Banking", oneOff: true },
    { name: "Google Ads", amount: 10.0, category: "Advertising", oneOff: true },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
  ],
  "2026-04": [
    { name: "Google Ads", amount: 48.4, category: "Advertising", oneOff: true },
    { name: "Payment fee: Home Perfection instalment", amount: 29.31, category: "Banking", oneOff: true },
    { name: "Payment fee: MD Transport (paid €745 of €750)", amount: 5.0, category: "Banking", oneOff: true },
    { name: "Instantly", amount: 41.56, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
  ],
  "2026-05": [
    { name: "GoHighLevel: agency plan (trial over)", amount: 102.53, category: "Software" },
    { name: "Instantly", amount: 42.04, category: "Software" },
    { name: "Gumroad: Digital Code", amount: 25.25, category: "One-off", oneOff: true },
    { name: "Payment fee: Home Perfection instalment", amount: 29.31, category: "Banking", oneOff: true },
    { name: "GoHighLevel: usage", amount: 10.57, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
    { name: "ElevenLabs", amount: 6.33, category: "Software" },
  ],
  "2026-06": [
    { name: "GoHighLevel: agency plan", amount: 104.8, category: "Software" },
    { name: "Google Workspace", amount: 59.78, category: "Software" },
    { name: "GoHighLevel: usage", amount: 17.53, category: "Software" },
    { name: "GoHighLevel: usage (2nd charge)", amount: 10.79, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
    { name: "ElevenLabs", amount: 6.39, category: "Software" },
  ],
  "2026-07": [
    { name: "Za Online Store (ZAR 34,999)", amount: 1864.21, category: "One-off", oneOff: true },
    { name: "Payment fee: Home Perfection instalment", amount: 29.31, category: "Banking", oneOff: true },
    { name: "GoHighLevel: agency plan", amount: 106.84, category: "Software" },
    { name: "Google Workspace", amount: 59.78, category: "Software" },
    { name: "Apollo", amount: 52.16, category: "Software" },
    { name: "Zapmail: subscription 1", amount: 47.47, category: "Software" },
    { name: "Instantly", amount: 42.86, category: "Software" },
    { name: "Zapmail: subscription 2", amount: 35.63, category: "Software" },
    { name: "Plusvibe", amount: 33.84, category: "Software" },
    { name: "GoHighLevel: usage", amount: 11.03, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
    { name: "GoHighLevel: usage (2nd charge)", amount: 8.79, category: "Software" },
  ],
  "2026-08": [
    { name: "Anthropic: Claude Team", amount: 531.36, category: "Software", oneOff: true },
    { name: "GoHighLevel: agency plan", amount: 102.25, category: "Software" },
    { name: "Zapmail: subscription 1", amount: 70.08, category: "Software" },
    { name: "Zapmail: subscription 2", amount: 62.94, category: "Software" },
    { name: "Google Workspace", amount: 50.77, category: "Software" },
    { name: "Apollo", amount: 50.57, category: "Software" },
    { name: "Zapmail: subscription 3", amount: 40.52, category: "Software" },
    { name: "Plusvibe", amount: 32.94, category: "Software" },
    { name: "Gumroad: Amandabynes", amount: 27.77, category: "One-off", oneOff: true },
    { name: "GoHighLevel: usage", amount: 10.55, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
  ],
  "2026-09": [
    { name: "Revenue: payroll taxes", amount: 184.26, category: "Payroll taxes" },
    { name: "GoHighLevel: agency plan", amount: 105.89, category: "Software" },
    { name: "Zapmail: subscription 1", amount: 53.34, category: "Software" },
    { name: "Apollo", amount: 51.9, category: "Software" },
    { name: "Zapmail: subscription 2", amount: 41.31, category: "Software" },
    { name: "Google Workspace", amount: 39.85, category: "Software" },
    { name: "Plusvibe", amount: 33.78, category: "Software" },
    { name: "GoHighLevel: usage", amount: 10.92, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
  ],
  "2026-10": [
    { name: "Revenue: payroll taxes", amount: 262.5, category: "Payroll taxes" },
    { name: "GoHighLevel: agency plan", amount: 106.53, category: "Software" },
    { name: "Zapmail: subscription 1", amount: 55.27, category: "Software" },
    { name: "Apollo", amount: 53.29, category: "Software" },
    { name: "Zapmail: subscription 2", amount: 42.28, category: "Software" },
    { name: "Google Workspace", amount: 39.85, category: "Software" },
    { name: "Plusvibe", amount: 34.36, category: "Software" },
    { name: "Card payment to 'Flowbuild Ai' ($20)", amount: 17.72, category: "One-off", oneOff: true },
    { name: "GoHighLevel: usage", amount: 10.99, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
    { name: "GoHighLevel: usage (2nd charge)", amount: 9.0, category: "Software" },
    { name: "GoHighLevel: usage (3rd charge)", amount: 8.97, category: "Software" },
  ],
  "2026-11": [
    { name: "GoHighLevel: agency plan", amount: 108.77, category: "Software" },
    { name: "Zapmail: subscription 1", amount: 56.38, category: "Software" },
    { name: "Apollo", amount: 53.8, category: "Software" },
    { name: "Zapmail: subscription 2", amount: 43.14, category: "Software" },
    { name: "Google Workspace", amount: 39.85, category: "Software" },
    { name: "Plusvibe", amount: 35.3, category: "Software" },
    { name: "Vercel", amount: 22.69, category: "Software" },
    { name: "GoHighLevel: usage", amount: 11.21, category: "Software" },
    { name: "Revolut Business fee", amount: 10.0, category: "Banking" },
    { name: "GoHighLevel: usage (2nd charge)", amount: 9.23, category: "Software" },
    { name: "GoHighLevel: usage (3rd charge)", amount: 9.07, category: "Software" },
  ],
};

// Estimate for the current month and later (November's charges). Payroll
// taxes to Revenue aren't included here; they're added when the statement is.
const RECURRING: Expense[] = ACTUAL["2026-11"];

// Revolut account opened March 2026: no company costs before then.
export const EXPENSES_TRACKED_FROM = "2026-03";

export function monthKey(year: number, month: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}`;
}

function currentKey(): string {
  const now = new Date();
  return monthKey(now.getFullYear(), now.getMonth());
}

export function expensesForMonth(year: number, month: number): Expense[] {
  const key = monthKey(year, month);
  if (key < EXPENSES_TRACKED_FROM) return [];
  if (key < currentKey() && ACTUAL[key]) return ACTUAL[key];
  if (key >= currentKey()) return RECURRING;
  return ACTUAL[key] ?? [];
}

export function isEstimate(year: number, month: number): boolean {
  return monthKey(year, month) >= currentKey();
}

export function expenseTotal(year: number, month: number): number {
  return expensesForMonth(year, month).reduce((s, e) => s + e.amount, 0);
}

export function hasExpenseData(year: number, month: number): boolean {
  return monthKey(year, month) >= EXPENSES_TRACKED_FROM;
}
