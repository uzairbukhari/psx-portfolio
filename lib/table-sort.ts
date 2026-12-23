// Sorting for data tables: several keys in order, unknown values always last, stable. Pure.
export type SortKey = { key: string; dir: 'asc' | 'desc' };
type Value = number | string | null | undefined;

/** A click sorts by one column (largest first, then smallest first, then off); with `add` it joins the current sort. */
export function toggleSort(sort: SortKey[], key: string, add = false): SortKey[] {
  const now = sort.find((s) => s.key === key);
  if (!add) return !now || sort.length > 1 ? [{ key, dir: 'desc' }] : now.dir === 'desc' ? [{ key, dir: 'asc' }] : [];
  if (!now) return [...sort, { key, dir: 'desc' }];
  return now.dir === 'desc' ? sort.map((s) => (s.key === key ? { key, dir: 'asc' } : s)) : sort.filter((s) => s.key !== key);
}

export function sortRows<T>(rows: T[], sort: SortKey[], valueOf: (row: T, key: string) => Value): T[] {
  if (!sort.length) return rows;
  const missing = (v: Value) => v === null || v === undefined || v === '' || Number.isNaN(v);
  return [...rows].sort((a, b) => {
    for (const { key, dir } of sort) {
      const x = valueOf(a, key);
      const y = valueOf(b, key);
      if (missing(x) || missing(y)) {
        if (missing(x) && missing(y)) continue;
        return missing(x) ? 1 : -1;
      }
      // Names read A to Z on the first click, numbers largest first.
      const d = typeof x === 'string' || typeof y === 'string' ? -String(x).localeCompare(String(y)) : x! - y!;
      if (d) return dir === 'asc' ? d : -d;
    }
    return 0;
  });
}
