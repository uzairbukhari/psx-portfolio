'use client';
// Rebalance: set a target mix, see how far off you are, and get the exact trades that close the gap. Changing the sliders,
// the new money or the rules is a what-if; nothing is saved until "Save targets", and no trade is ever placed.
import { useMemo, useState } from 'react';
import { ASSET_CLASS_LABELS, type AssetClassKey } from '@/lib/account-overview';
import { DEFAULT_BAND, REBALANCE_CLASSES, targetSum, type AllocationTargets } from '@/lib/allocation-targets';
import { TARGET_PRESETS, evenPercents, rebalance, type RebalanceItem, type RebalancePlan, type RebalanceRow } from '@/lib/rebalance';
import { TAX_RATES, money, moneyPrice, moneyShort } from '@/lib/portfolio';
import { showQty } from '@/lib/money-display';
import { sliceBy } from '@/lib/positions';
import { useAccountView } from './account-view';
import { track } from './analytics';
import { CLASS_COLOR } from './class-color';
import { savedFeeProfile } from './fee-estimate';
import { useOpenCompany } from './ticker-link';
import { TickerTile } from './ui-kit';
import { Card, Empty, Seg, Stats, bar } from './ui';

type Percents = Record<string, number>;
const clean = (t: Percents) => Object.fromEntries(Object.entries(t).filter(([, n]) => n > 0));
const same = (a: Percents, b: Percents) => {
  const [x, y] = [clean(a), clean(b)];
  return Object.keys(x).length === Object.keys(y).length && Object.entries(x).every(([k, n]) => y[k] === n);
};
const points = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}`;

function PercentInput({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) {
  return (
    <span className="rb-pct">
      <input
        type="number" inputMode="decimal" min={0} max={100} step={1} value={value || ''} placeholder="0" aria-label={label}
        onChange={(e) => onChange(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
      />
      %
    </span>
  );
}

function SumNote({ sum, onFix }: { sum: number; onFix: () => void }) {
  const off = Math.round((100 - sum) * 100) / 100;
  return off === 0 ? (
    <span className="rb-sum">Adds up to 100%</span>
  ) : (
    <span className="rb-sum" data-off role="status">
      {sum}% set, {Math.abs(off)}% {off > 0 ? 'left to place' : 'too much'}
      {sum > 0 && <button type="button" data-slot="link" className="sw-link" onClick={onFix}>Scale to 100%</button>}
    </span>
  );
}

function Trade({ row, stock }: { row: RebalanceRow; stock?: boolean }) {
  if (!row.trade) return <span className="muted">{stock && !row.tradeShares && row.off ? 'No price' : 'Hold'}</span>;
  return (
    <span className="rb-trade" data-side={row.trade > 0 ? 'buy' : 'sell'}>
      <b>
        {row.trade > 0 ? 'Buy' : 'Sell'}
        {stock && row.tradeShares !== null ? ` ${showQty(Math.abs(row.tradeShares))}` : ''}
      </b>{' '}
      <span>{moneyShort(Math.abs(row.trade))}</span>
    </span>
  );
}

export default function RebalancePage({
  saved,
  canSave,
  onSave,
  onTrade,
}: {
  saved: AllocationTargets | null;
  canSave: boolean;
  onSave: (next: AllocationTargets | null) => Promise<void>;
  /** Opens Add transaction for one stock trade of the plan. */
  onTrade: (kind: 'buy' | 'sell', ticker: string, price: number | null, shares: number) => void;
}) {
  const { positions, asOf, p } = useAccountView();
  const open = useOpenCompany();
  const priced = useMemo(() => positions.filter((x) => x.value !== null && x.value > 0), [positions]);
  const byClass = useMemo(() => sliceBy(priced, (x) => x.classKey), [priced]);
  const stocks = useMemo(() => positions.filter((x) => x.ticker), [positions]);
  const held = useMemo(() => evenPercents(byClass), [byClass]);
  const [classes, setClasses] = useState<Percents>(() => ({ ...(saved?.classes ?? held) }));
  const [band, setBand] = useState(saved?.band ?? DEFAULT_BAND);
  const [perStock, setPerStock] = useState<Percents | null>(() => saved?.stocks ?? null);
  const [mode, setMode] = useState<'full' | 'new'>('full');
  const [cashText, setCashText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cash = Math.max(-1e12, Math.min(1e12, Number(cashText.replace(/,/g, '')) || 0));
  const value = (key: string) => byClass.find((c) => c.key === key)?.value ?? 0;
  // "As it is now" means the exact shares of today, not their rounded percentages, or rounding would look like trades.
  const asHeld = same(classes, held);
  const items: RebalanceItem[] = REBALANCE_CLASSES.map((key) => ({
    key, label: ASSET_CLASS_LABELS[key as AssetClassKey], value: value(key),
    target: asHeld ? (byClass.find((c) => c.key === key)?.share ?? 0) : (classes[key] ?? 0),
  }));
  const sum = targetSum(classes);
  const taxRate = p.taxProfile ? TAX_RATES[p.taxProfile.filerStatus] : null;
  const feeProfile = useMemo(() => savedFeeProfile(), []);
  const options = { sell: mode === 'full', band, taxRate, feeProfile };
  const plan = rebalance(items, { ...options, cash });
  const stockTrade = plan.rows.find((r) => r.key === 'stocks')?.trade ?? 0;

  const stockValue = stocks.reduce((n, s) => n + (s.value ?? 0), 0);
  // A saved target for a company sold since is dropped, so the rest shows as "left to place".
  const stockTargets = perStock
    ? Object.fromEntries(Object.entries(perStock).filter(([key]) => stocks.some((s) => s.key === key)))
    : evenPercents(stocks.filter((s) => s.value).map((s) => ({ key: s.key, value: s.value! })));
  const stockSum = targetSum(stockTargets);
  // The stocks part of the plan moves by the class trade, then is split over companies by their own targets.
  const stockPlan: RebalancePlan = rebalance(
    stocks.map((s) => ({
      key: s.key, label: s.name, value: s.value ?? 0, target: perStock ? (stockTargets[s.key] ?? 0) : stockValue > 0 ? ((s.value ?? 0) / stockValue) * 100 : 0, price: s.price ?? null, shares: s.shares,
      average: s.shares && s.cost !== null ? s.cost / s.shares : null,
    })),
    { ...options, cash: stockTrade },
  );
  const ready = sum === 100 && (stockSum === 100 || !stocks.length);
  const changed = !same(classes, saved?.classes ?? {}) || band !== (saved?.band ?? DEFAULT_BAND) || !same(perStock ?? {}, saved?.stocks ?? {});
  const total = plan.total;

  if (!priced.length)
    return <Card><Empty title="Add holdings first">Once you have at least one holding with a price, set a target mix here and see what to buy or sell to reach it.</Empty></Card>;

  const save = async (next: AllocationTargets | null) => {
    setBusy(true);
    setError('');
    try {
      await onSave(next);
      if (next) track('tool_used', { tool: 'rebalance_saved' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The targets could not be saved.');
    } finally {
      setBusy(false);
    }
  };
  const others = plan.rows.filter((r) => r.key !== 'stocks' && r.trade !== 0);
  const trades = stockPlan.rows.filter((r) => r.trade !== 0);

  return (
    <div className="ui-grid">
      <Card
        title="Target mix"
        span={7}
        note={saved ? 'Your saved targets. Change a number to see what it would take.' : 'Starting from what you hold today. Pick a mix or type your own.'}
        action={<SumNote sum={sum} onFix={() => setClasses(evenPercents(Object.entries(classes).map(([key, n]) => ({ key, value: n }))))} />}
      >
        <div className="rb-presets">
          {TARGET_PRESETS.map((x) => (
            <button key={x.key} type="button" data-slot="ui-btn" className="ui-btn" title={x.hint} aria-pressed={same(classes, x.classes as Percents)} onClick={() => setClasses({ ...(x.classes as Percents) })}>{x.label}</button>
          ))}
          <button type="button" data-slot="ui-btn" className="ui-btn" aria-pressed={same(classes, held)} onClick={() => setClasses({ ...held })}>As it is now</button>
          {saved && <button type="button" data-slot="ui-btn" className="ui-btn" aria-pressed={same(classes, saved.classes as Percents)} onClick={() => { setClasses({ ...(saved.classes as Percents) }); setBand(saved.band); setPerStock(saved.stocks ?? null); }}>Saved</button>}
        </div>
        <div className="ui-split rb-split" aria-hidden="true">
          {items.filter((i) => i.target > 0).map((i) => <i key={i.key} style={{ ...bar(CLASS_COLOR[i.key as AssetClassKey]), flex: i.target }} />)}
        </div>
        <div className="dt-scroll">
          <table className="dt mini rb-table" aria-label="Asset classes against their targets">
            <thead><tr><th data-left>Class</th><th data-wide>Value</th><th>Now</th><th>Target</th><th data-wide>Off by</th><th>To do</th></tr></thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.key}>
                  <td data-left><span className="rb-class" style={bar(CLASS_COLOR[r.key as AssetClassKey])}><i aria-hidden="true" />{r.label}</span></td>
                  <td data-wide>{moneyShort(r.value)}</td>
                  <td>{r.share.toFixed(1)}%</td>
                  <td><PercentInput label={`Target for ${r.label}`} value={classes[r.key] ?? 0} onChange={(n) => setClasses((c) => ({ ...c, [r.key]: n }))} /></td>
                  <td data-wide data-warn={r.off || undefined}>{points(r.drift)}</td>
                  <td>{ready ? <Trade row={r} /> : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="rb-save">
          <label>
            Act when a class is off by more than
            <span className="rb-pct"><input type="number" inputMode="decimal" min={0} max={50} value={band} aria-label="Allowed drift in points" onChange={(e) => setBand(Math.min(50, Math.max(0, Number(e.target.value) || 0)))} /> points</span>
          </label>
          {error && <p className="tx-problem" role="alert">{error}</p>}
          {saved && <button type="button" data-slot="ui-btn" className="ui-btn" disabled={busy || !canSave} onClick={() => void save(null)}>Clear targets</button>}
          <button
            type="button" data-slot="ui-btn" data-primary className="ui-btn" disabled={busy || !canSave || !ready || !changed}
            onClick={() => void save({ classes: clean(classes) as AllocationTargets['classes'], ...(perStock && stocks.length ? { stocks: clean(stockTargets) } : {}), band, updatedOn: asOf })}
          >
            {busy ? 'Saving' : changed ? 'Save targets' : 'Saved'}
          </button>
        </div>
      </Card>

      <Card title="What if" span={5}>
        <div className="rb-what">
          <Seg label="How to rebalance" value={mode} onChange={(m) => { setMode(m); if (m === 'new') track('tool_used', { tool: 'rebalance_new_money' }); }} options={[{ value: 'full', label: 'Buy and sell' }, { value: 'new', label: 'New money only' }]} />
          <p className="muted">{mode === 'full' ? 'Moves everything to target. Sales can cost tax and fees.' : 'Sells nothing. New money goes to whatever is furthest behind.'}</p>
          <label>
            {cash < 0 ? 'Money to take out' : 'New money to add'} (Rs)
            <input inputMode="numeric" value={cashText} placeholder="0" onChange={(e) => setCashText(e.target.value.replace(/[^\d,.-]/g, ''))} />
          </label>
          <div className="rb-presets">
            {[25_000, 50_000, 100_000].map((n) => <button key={n} type="button" data-slot="ui-btn" className="ui-btn" onClick={() => setCashText(String(n))}>{n.toLocaleString('en-US')}</button>)}
          </div>
        </div>
        {!ready ? (
          <p className="tx-hint">Make the targets add up to 100% to see the trades.</p>
        ) : mode === 'new' && cash === 0 ? (
          <p className="tx-hint">Enter an amount to see where it should go.</p>
        ) : (
          <Stats
            label="Plan totals"
            items={[
              { label: 'Buy', value: moneyShort(plan.buys) },
              { label: 'Sell', value: moneyShort(plan.sells) },
              { label: 'Stock fees', value: money(stockPlan.fees), note: 'From your fee settings' },
              { label: 'Tax on stock sales', value: stockPlan.tax === null ? '—' : moneyShort(stockPlan.tax), note: stockPlan.tax === null ? (taxRate === null ? 'Set your filer status' : 'A cost is missing') : `At ${((taxRate ?? 0) * 100).toFixed(0)}% on gains` },
            ]}
          />
        )}
        <p className="ui-note">
          {plan.balanced ? `Every class is within ${band} points of its target${plan.buys || plan.sells ? ', so these trades are optional.' : '.'}` : `The furthest class is ${plan.maxDrift.toFixed(1)} points off target.`} {moneyShort(total)} counted. No order is placed for you.
        </p>
      </Card>

      {stocks.length > 0 && (
        <Card
          title="Stocks, share by share"
          span={12}
          note={perStock ? 'Each company’s own target inside your stocks.' : 'Keeping today’s split between companies. Type a target to change it.'}
          action={<SumNote sum={stockSum} onFix={() => setPerStock(evenPercents(Object.entries(stockTargets).map(([key, n]) => ({ key, value: n }))))} />}
        >
          <div className="rb-presets">
            <button type="button" data-slot="ui-btn" className="ui-btn" onClick={() => setPerStock(evenPercents(stocks.map((s) => ({ key: s.key, value: 1 }))))}>Equal weights</button>
            <button type="button" data-slot="ui-btn" className="ui-btn" aria-pressed={perStock === null} onClick={() => setPerStock(null)}>Keep today’s split</button>
          </div>
          <div className="dt-scroll">
            <table className="dt mini rb-table" aria-label="Stocks against their targets">
              <thead><tr><th data-left>Company</th><th data-wide>Price</th><th data-wide>Shares</th><th>Now</th><th>Target</th><th>To do</th><th data-wide>Fees</th><th data-wide>After</th><th data-wide><span className="sr-only">Record</span></th></tr></thead>
              <tbody>
                {stockPlan.rows.map((r) => {
                  const s = stocks.find((x) => x.key === r.key)!;
                  return (
                    <tr key={r.key}>
                      <td data-left><button type="button" data-slot="company" className="dt-name" onClick={() => open(r.key)}><TickerTile ticker={r.key} size={26} /><span><b>{r.key}</b></span></button></td>
                      <td data-wide>{s.price == null ? '—' : moneyPrice(s.price)}</td>
                      <td data-wide>{showQty(s.shares ?? 0)}</td>
                      <td>{r.share.toFixed(1)}%</td>
                      <td><PercentInput label={`Target for ${r.key}`} value={stockTargets[r.key] ?? 0} onChange={(n) => setPerStock({ ...stockTargets, [r.key]: n })} /></td>
                      <td>{ready ? <Trade row={r} stock /> : '—'}</td>
                      <td data-wide>{ready && r.fees ? money(r.fees) : '—'}</td>
                      <td data-wide>{ready ? `${r.afterShare.toFixed(1)}%` : '—'}</td>
                      <td data-wide>{ready && r.tradeShares ? <button type="button" data-slot="link" className="sw-link" onClick={() => onTrade(r.tradeShares! > 0 ? 'buy' : 'sell', r.key, s.price ?? null, Math.abs(r.tradeShares!))}>Record</button> : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="ui-note">
            {stockValue > 0 && ready ? (trades.length ? `${trades.length} stock ${trades.length === 1 ? 'trade' : 'trades'} in whole shares${others.length ? `, and ${others.length} ${others.length === 1 ? 'move' : 'moves'} in other classes` : ''}. ` : 'No stock trades needed. ') : ''}
            Trades under Rs 1,000 are skipped because fees would eat them.
          </p>
        </Card>
      )}
    </div>
  );
}
