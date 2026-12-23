'use client';
// Every open holding in one dense table: weight, average cost, price, today's move, value and total return.
import { useMemo, useState, type ReactNode } from 'react';
import { ASSET_CLASS_LABELS } from '@/lib/account-overview';
import { CONCENTRATION_LIMIT_PERCENT } from '@/lib/insights-guided';
import { money, moneyPrice, moneyShort, round } from '@/lib/portfolio';
import { showQty } from '@/lib/money-display';
import type { Position } from '@/lib/positions';
import { useAccountView, useGlance } from './account-view';
import { CLASS_COLOR } from './class-color';
import { DataTable, type Column } from './data-table';
import { TickerTile } from './ui-kit';
import { Delta, bar, shortDay, signedPct, toneOf } from './ui';

type Row = Position & {
  weight: number | null;
  average: number | null;
  dayAmount: number | null;
  dayPercent: number | null;
  /** Dividends received after tax; part of the total return, not of the gain. */
  dividends: number;
  total: number | null;
};

/** Dividends received so far per ticker, after tax, over every portfolio on screen. */
function receivedByTicker(parts: ReturnType<typeof useAccountView>['parts']) {
  const out = new Map<string, number>();
  for (const { portfolio } of parts)
    for (const d of portfolio.dividends ?? []) {
      if (d.voided || d.status === 'expected') continue;
      const amount = d.netAmount ?? d.grossAmount ?? 0;
      out.set(d.ticker, round((out.get(d.ticker) ?? 0) + amount));
    }
  return out;
}

export default function HoldingsTable({
  only,
  actions,
  shortlisted,
  soldOut,
  onOpen,
  onPrice,
  tools,
}: {
  /** Stocks alone, or every class together. */
  only: 'all' | 'stocks';
  actions: (ticker: string) => ReactNode;
  shortlisted: ReadonlySet<string>;
  /** Companies bought and fully sold, shown on request. */
  soldOut: { ticker: string; name: string; sector: string }[];
  onOpen: (p: Position) => void;
  onPrice: (ticker: string) => void;
  tools?: ReactNode;
}) {
  const { positions, parts, asOf } = useAccountView();
  const { companies } = useGlance();
  const [sector, setSector] = useState('');
  const [withSold, setWithSold] = useState(false);
  const scope = useMemo(() => (only === 'all' ? positions : positions.filter((p) => p.ticker)), [positions, only]);
  const sum = scope.reduce((n, p) => n + (p.value ?? 0), 0);
  const unpriced = scope.some((p) => p.value === null);
  const rows = useMemo<Row[]>(() => {
    const moves = new Map(companies.map((c) => [c.ticker, c]));
    const received = receivedByTicker(parts);
    const make = (p: Position): Row => {
      const move = p.ticker ? moves.get(p.ticker) : undefined;
      const dividends = p.ticker ? (received.get(p.ticker) ?? 0) : 0;
      return {
        ...p,
        weight: p.value === null || sum <= 0 ? null : (p.value / sum) * 100,
        average: p.shares && p.cost !== null ? p.cost / p.shares : null,
        dayAmount: move && move.change !== null && p.shares ? move.change * p.shares : null,
        dayPercent: move?.changePercent ?? null,
        dividends,
        total: p.gain === null || p.classKey === 'cash' ? null : round(p.gain + dividends),
      };
    };
    const sold: Position[] = withSold
      ? soldOut.map((c) => ({ key: c.ticker, ticker: c.ticker, name: c.name, sector: c.sector || 'Others', classKey: 'stocks', exposure: 'PKR', value: null, cost: null, gain: null, shares: 0 }))
      : [];
    return [...scope, ...sold]
      .filter((p) => !sector || (sector === '*' ? !!p.ticker && shortlisted.has(p.ticker) : p.sector === sector))
      .map(make);
  }, [scope, companies, parts, sum, sector, withSold, soldOut, shortlisted]);
  const sectors = useMemo(() => [...new Set(scope.flatMap((p) => (p.sector ? [p.sector] : [])))].sort(), [scope]);

  const dayTotal = rows.reduce((n, r) => n + (r.dayAmount ?? 0), 0);
  const anyDay = rows.some((r) => r.dayAmount !== null);
  const known = rows.filter((r) => r.total !== null);
  const totalReturn = known.reduce((n, r) => n + r.total!, 0);
  const costs = known.reduce((n, r) => n + (r.cost ?? 0), 0);

  const columns: Column<Row>[] = [
    {
      key: 'name', label: 'Holding', left: true, sort: (r) => r.ticker ?? r.name, foot: `${rows.length} ${rows.length === 1 ? 'holding' : 'holdings'}`,
      cell: (r) => (
        <button type="button" data-slot="company" className="dt-name" onClick={() => onOpen(r)}>
          {r.ticker ? <TickerTile ticker={r.ticker} size={30} /> : <span className="class-tile" style={bar(CLASS_COLOR[r.classKey])} aria-hidden="true">{ASSET_CLASS_LABELS[r.classKey].slice(0, 1)}</span>}
          <span>
            <b>{r.ticker ?? r.name}{r.ticker && shortlisted.has(r.ticker) && <i className="shortlist-dot" title="On your shortlist" aria-label="On your shortlist" />}</b>
            <small>{r.ticker ? `${r.name}${r.sector ? ` · ${r.sector}` : ''}` : ASSET_CLASS_LABELS[r.classKey]}</small>
          </span>
        </button>
      ),
    },
    {
      key: 'weight', label: 'Weight', wide: true, sort: (r) => r.weight, title: 'Share of the value shown in this table',
      cell: (r) =>
        r.weight === null ? '—' : (
          <span className="dt-weight" data-warn={(r.ticker && r.weight > CONCENTRATION_LIMIT_PERCENT) || undefined} title={r.ticker && r.weight > CONCENTRATION_LIMIT_PERCENT ? `Above the ${CONCENTRATION_LIMIT_PERCENT}% limit for one company` : undefined}>
            <i style={{ '--w': `${Math.min(100, r.weight)}%` } as React.CSSProperties} />
            {r.weight.toFixed(1)}%
          </span>
        ),
    },
    { key: 'shares', label: 'Shares', wide: true, sort: (r) => r.shares ?? null, cell: (r) => (r.shares === undefined ? '—' : showQty(r.shares)) },
    {
      key: 'average', label: 'Avg cost', wide: true, sort: (r) => r.average,
      cell: (r) => (r.average !== null ? money(r.average) : r.ticker && r.shares ? <button type="button" data-slot="link" className="sw-link" onClick={() => onOpen(r)}>Add cost</button> : '—'),
    },
    {
      key: 'price', label: 'Price', wide: true, sort: (r) => r.price ?? null,
      cell: (r) =>
        r.ticker && r.shares ? (
          <>
            <button type="button" data-slot="quote" className="dt-price" title="Enter a price by hand" onClick={() => onPrice(r.ticker!)}>{r.price == null ? 'Add price' : moneyPrice(r.price)}</button>
            {r.priceDate && r.priceDate !== asOf && <small>{shortDay(r.priceDate)}</small>}
          </>
        ) : '—',
    },
    {
      key: 'day', label: 'Today', wide: true, sort: (r) => r.dayPercent, foot: anyDay ? <Delta amount={dayTotal} /> : undefined,
      cell: (r) => (r.dayPercent === null ? '—' : <><Delta percent={r.dayPercent} />{r.dayAmount !== null && <small className={toneOf(r.dayAmount)}>{moneyShort(r.dayAmount)}</small>}</>),
    },
    { key: 'value', label: 'Value', sort: (r) => r.value, foot: unpriced && !sum ? 'Prices needed' : moneyShort(rows.reduce((n, r) => n + (r.value ?? 0), 0)), cell: (r) => (
        <>
          {r.value === null ? '—' : <b>{moneyShort(r.value)}</b>}
          {r.total !== null && <small className={`phone-only ${toneOf(r.total) ?? ''}`}>{moneyShort(r.total)}{r.cost ? `, ${signedPct((r.total / r.cost) * 100, 1)}` : ''}</small>}
        </>
      ) },
    {
      key: 'total', label: 'Total return', wide: true, title: 'Gain on what you still hold plus dividends received after tax', sort: (r) => r.total,
      foot: known.length ? <span className={toneOf(totalReturn)}>{moneyShort(totalReturn)}{costs > 0 && <small className={toneOf(totalReturn)}>{signedPct((totalReturn / costs) * 100, 1)}</small>}</span> : undefined,
      cell: (r) =>
        r.total === null ? '—' : (
          <span title={r.dividends ? `${money(r.gain)} from price, ${money(r.dividends)} dividends` : undefined}>
            <span className={toneOf(r.total)}>{moneyShort(r.total)}</span>
            {r.cost ? <small className={toneOf(r.total)}>{signedPct((r.total / r.cost) * 100, 1)}</small> : null}
          </span>
        ),
    },
    { key: 'actions', label: '', wide: true, cell: (r) => (r.ticker ? actions(r.ticker) : null) },
  ];

  return (
    <>
      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.key}
        label="Holdings"
        search={(r) => `${r.ticker ?? ''} ${r.name} ${r.sector ?? ''} ${ASSET_CLASS_LABELS[r.classKey]}`}
        searchLabel="Search holdings"
        initialSort={[{ key: 'value', dir: 'desc' }]}
        onOpen={onOpen}
        tall
        empty="No holdings match this filter."
        tools={
          <>
            {(sectors.length > 1 || shortlisted.size > 0) && (
              <select className="dt-select" aria-label="Filter by sector" value={sector} onChange={(e) => setSector(e.target.value)}>
                <option value="">All sectors</option>
                {shortlisted.size > 0 && <option value="*">On your shortlist</option>}
                {sectors.map((s) => <option key={s}>{s}</option>)}
              </select>
            )}
            {soldOut.length > 0 && (
              <button type="button" data-slot="ui-btn" className="ui-btn" aria-pressed={withSold} onClick={() => setWithSold((v) => !v)}>Sold ({soldOut.length})</button>
            )}
            <span className="grow" />
            {tools}
          </>
        }
      />
      <p className="dt-foot">A dash means unknown, not zero. Prices may be delayed.</p>
    </>
  );
}
