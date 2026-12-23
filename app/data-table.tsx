'use client';
// The app's one data table: typed columns, search, sorting by several columns (Shift-click adds one), optional filters,
// arrow keys to move between rows and Enter to open one.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { sortRows, toggleSort, type SortKey } from '@/lib/table-sort';
import { Empty, useRowKeys } from './ui';

export type Column<T> = {
  key: string;
  label: string;
  cell: (row: T) => ReactNode;
  /** What sorting compares; leave out for a column that cannot be sorted. Null values always go last. */
  sort?: (row: T) => number | string | null | undefined;
  left?: boolean;
  /** Hidden on phones. */
  wide?: boolean;
  foot?: ReactNode;
  title?: string;
};

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  label,
  search,
  searchLabel = 'Search',
  initialSort = [],
  onOpen,
  tools,
  tall,
  empty = 'Nothing to show yet.',
  foot = true,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  label: string;
  /** Text searched for each row; leave out for a table without a search box. */
  search?: (row: T) => string;
  searchLabel?: string;
  initialSort?: SortKey[];
  onOpen?: (row: T) => void;
  /** Extra controls beside the search box. */
  tools?: ReactNode;
  tall?: boolean;
  empty?: ReactNode;
  foot?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey[]>(initialSort);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const kept = search && words.length ? rows.filter((r) => words.every((w) => search(r).toLowerCase().includes(w))) : rows;
    return sortRows(kept, sort, (row, key) => columns.find((c) => c.key === key)?.sort?.(row));
  }, [rows, query, sort, search, columns]);
  const onKeyDown = useRowKeys((i) => onOpen?.(shown[i]));
  const hasFoot = foot && !query && columns.some((c) => c.foot !== undefined);
  return (
    <div className="dt-box">
      {(search || tools) && (
        <div className="dt-bar">
          {search && (
            <label className="dt-search">
              <Search size={14} aria-hidden="true" />
              <input type="search" value={query} placeholder={searchLabel} aria-label={searchLabel} onChange={(e) => setQuery(e.target.value)} />
            </label>
          )}
          {tools}
        </div>
      )}
      {shown.length === 0 ? (
        <div className="dt-wrap">{query ? <Empty title={`Nothing matches “${query}”`}>Try a symbol, a name or a sector.</Empty> : typeof empty === 'string' ? <Empty title={empty} /> : empty}</div>
      ) : (
        <div className="dt-wrap">
          <table className={`dt${tall ? ' tall' : ''}`} aria-label={label}>
            <thead>
              <tr>
                {columns.map((c) => {
                  const at = sort.findIndex((s) => s.key === c.key);
                  const dir = at < 0 ? null : sort[at].dir;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      data-left={c.left || undefined}
                      data-wide={c.wide || undefined}
                      title={c.title}
                      aria-sort={!c.sort ? undefined : dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
                    >
                      {c.sort ? (
                        <button type="button" data-slot="sort" title="Click to sort, Shift-click to add a second sort" onClick={(e) => setSort((s) => toggleSort(s, c.key, e.shiftKey))}>
                          {c.label}
                          {dir && (dir === 'asc' ? <ArrowUp size={11} aria-hidden="true" /> : <ArrowDown size={11} aria-hidden="true" />)}
                          {sort.length > 1 && at >= 0 && <sup>{at + 1}</sup>}
                        </button>
                      ) : (
                        c.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody onKeyDown={onKeyDown}>
              {shown.map((row) => (
                <tr
                  key={rowKey(row)}
                  data-click={onOpen ? '' : undefined}
                  tabIndex={onOpen ? 0 : undefined}
                  onClick={(e) => {
                    if (!onOpen || (e.target as HTMLElement).closest('button,a,input,select,[role=menuitem]') || window.getSelection()?.toString()) return;
                    onOpen(row);
                  }}
                >
                  {columns.map((c) => (
                    <td key={c.key} data-left={c.left || undefined} data-wide={c.wide || undefined}>
                      {c.cell(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            {hasFoot && (
              <tfoot>
                <tr>
                  {columns.map((c) => (
                    <td key={c.key} data-left={c.left || undefined} data-wide={c.wide || undefined}>{c.foot}</td>
                  ))}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </div>
  );
}
