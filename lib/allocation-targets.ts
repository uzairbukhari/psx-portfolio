// The saved target mix. Pure and self-contained so the ledger can validate it without a cycle.
export const REBALANCE_CLASSES = ['stocks', 'funds', 'plans', 'gold', 'silver', 'currency', 'cash'] as const;
type ClassKey = (typeof REBALANCE_CLASSES)[number];
export type AllocationTargets = {
  /** Percent per asset class, adding up to 100. */
  classes: Partial<Record<ClassKey, number>>;
  /** Optional percent per stock ticker inside the stocks part, adding up to 100. */
  stocks?: Record<string, number>;
  /** How many percentage points a class may drift before it counts as off target. */
  band: number;
  updatedOn: string;
};
export const DEFAULT_BAND = 5;

const sum = (values: (number | undefined)[]) => values.reduce<number>((n, v) => n + (v ?? 0), 0);
export const targetSum = (t: Partial<Record<string, number>>) => Math.round(sum(Object.values(t)) * 100) / 100;

export function validateTargets(t: unknown): asserts t is AllocationTargets {
  const v = t as AllocationTargets;
  const bad = (message: string): never => {
    throw new Error(message);
  };
  if (!v || typeof v !== 'object' || !v.classes || typeof v.classes !== 'object') bad('Invalid target allocation.');
  const percent = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;
  for (const [k, n] of Object.entries(v.classes)) if (!REBALANCE_CLASSES.includes(k as ClassKey) || !percent(n)) bad('Invalid target allocation.');
  if (Math.abs(targetSum(v.classes) - 100) > 0.05) bad('Target percentages must add up to 100.');
  if (v.stocks !== undefined) {
    if (!v.stocks || typeof v.stocks !== 'object' || Object.keys(v.stocks).length > 200) bad('Invalid stock targets.');
    for (const [k, n] of Object.entries(v.stocks)) if (!/^[A-Z0-9]{2,12}$/.test(k) || !percent(n)) bad('Invalid stock targets.');
    if (Object.keys(v.stocks).length && Math.abs(targetSum(v.stocks) - 100) > 0.05) bad('Stock targets must add up to 100.');
  }
  if (!Number.isFinite(v.band) || v.band < 0 || v.band > 50) bad('The allowed drift must be between 0 and 50 points.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.updatedOn)) bad('Invalid target date.');
}
