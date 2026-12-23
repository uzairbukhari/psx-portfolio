'use client';
// Income: dividends and fund payouts received, what the next twelve months are likely to bring, and money in and out.
import { useMemo, useState } from 'react';
import { barOption, compact } from '@/lib/chart-kit';
import { cashFlowReport } from '@/lib/cash-flow';
import { buyByDate } from '@/lib/income-forecast';
import { money, moneyPrice, moneyShort } from '@/lib/portfolio';
import { useAccountView } from './account-view';
import { EChart } from './charts/echart';
import { DataTable, type Column } from './data-table';
import { useOpenCompany } from './ticker-link';
import { TickerTile } from './ui-kit';
import { Card, Empty, Seg, Stats, monthName, shortDay } from './ui';
import { useIncomeForecast } from './use-income-forecast';

type Source = { key: string; name: string; ticker?: string; received: number; lastYear: number; expected: number; value: number | null; cost: number | null; onCost: number | null; onValue: number | null };
const tick = (month: string) => `${monthName(month)} ’${month.slice(2, 4)}`;
const percent = (n: number | null) => (n === null ? '—' : `${n.toFixed(2)}%`);

export default function IncomePage({ onRecord, onSync, busy }: { onRecord: () => void; onSync: () => void; busy: boolean }) {
  const { parts, asOf, rates, positions } = useAccountView();
  const open = useOpenCompany();
  const report = useMemo(() => cashFlowReport(parts, asOf, rates, 24), [parts, asOf, rates]);
  const { forecast, loading } = useIncomeForecast(parts, asOf);
  const [span, setSpan] = useState<'12' | '24'>('12');
  const sources = useMemo<Source[]>(() => {
    const byKey = new Map(positions.map((p) => [p.key, p]));
    const expected = new Map<string, number>();
    for (const r of forecast?.rows ?? []) expected.set(r.ticker, (expected.get(r.ticker) ?? 0) + r.gross);
    const received = new Map(report.sources.map((s) => [s.key, s]));
    return [...new Set([...received.keys(), ...expected.keys()])].map((key) => {
      const s = received.get(key);
      const p = byKey.get(key);
      const next = expected.get(key) ?? 0;
      // The yield of what is held now: the coming year when it is known, else the year behind.
      const year = next || (p ? (s?.lastYear ?? 0) : 0);
      return {
        key, name: s?.name ?? p?.name ?? key, ticker: s?.ticker ?? p?.ticker, received: s?.received ?? 0, lastYear: s?.lastYear ?? 0, expected: next,
        value: p?.value ?? null, cost: p?.cost ?? null,
        onCost: p?.cost && year ? (year / p.cost) * 100 : null, onValue: p?.value && year ? (year / p.value) * 100 : null,
      };
    });
  }, [positions, forecast, report.sources]);

  const stocks = positions.filter((p) => p.ticker);
  const gross = forecast?.total.gross ?? 0;
  const stockValue = stocks.reduce((n, p) => n + (p.value ?? 0), 0);
  const costed = stocks.filter((p) => p.cost);
  const costedKeys = new Set(costed.map((p) => p.key));
  const stockCost = costed.reduce((n, p) => n + p.cost!, 0);
  const costedGross = (forecast?.rows ?? []).filter((r) => costedKeys.has(r.ticker)).reduce((n, r) => n + r.gross, 0);
  const past = report.months.slice(-12);
  const ahead = forecast?.months ?? [];
  const cats = [...past.map((m) => m.month), ...ahead.map((m) => m.month).filter((m) => m > past[past.length - 1].month)];
  const aheadBy = new Map(ahead.map((m) => [m.month, m]));
  const pastBy = new Map(past.map((m) => [m.month, m.income]));
  const flows = report.months.slice(-Number(span));
  const announced = (forecast?.rows ?? []).filter((r) => r.status === 'announced');
  const nothing = report.sources.length === 0 && gross === 0 && !loading;

  const columns: Column<Source>[] = [
    {
      key: 'name', label: 'Source', left: true, sort: (r) => r.ticker ?? r.name,
      cell: (r) => (
        <span className="dt-name">
          {r.ticker && <TickerTile ticker={r.ticker} size={28} />}
          <span><b>{r.ticker ?? r.name}</b>{r.ticker && <small>{r.name}</small>}</span>
        </span>
      ),
    },
    { key: 'lastYear', label: 'Last 12M', title: 'Received in the last 12 months', sort: (r) => r.lastYear, cell: (r) => moneyShort(r.lastYear), foot: moneyShort(report.income12) },
    { key: 'expected', label: 'Next 12M', title: 'Expected in the next 12 months, before tax', sort: (r) => r.expected, cell: (r) => (r.expected ? moneyShort(r.expected) : '—'), foot: moneyShort(gross) },
    { key: 'onCost', label: 'Yield on cost', wide: true, title: 'A year of dividends before tax against what you paid', sort: (r) => r.onCost, cell: (r) => percent(r.onCost) },
    { key: 'onValue', label: 'Yield now', wide: true, title: 'A year of dividends before tax against today’s value', sort: (r) => r.onValue, cell: (r) => percent(r.onValue) },
    { key: 'received', label: 'All time', wide: true, sort: (r) => r.received, cell: (r) => moneyShort(r.received), foot: moneyShort(report.sources.reduce((n, s) => n + s.received, 0)) },
  ];

  return (
    <>
      <div className="page-bar">
        <span className="muted">Amounts are before tax unless a figure says otherwise.</span>
        <span className="grow" />
        <button type="button" data-slot="ui-btn" className="ui-btn" onClick={onSync}>Find past dividends</button>
        <button type="button" data-slot="ui-btn" className="ui-btn" disabled={busy} onClick={onRecord}>Record a dividend</button>
      </div>
      <div className="ui-grid">
        <Stats
          label="Income figures"
          items={[
            { label: 'Received, last 12 months', value: moneyShort(report.income12), note: `${moneyShort(report.income12 / 12)} a month` },
            { label: 'Expected, next 12 months', value: loading ? '…' : moneyShort(gross), note: forecast ? `${moneyShort(forecast.total.net)} after tax` : 'Announcements did not load' },
            { label: 'Dividend yield now', value: stockValue > 0 && gross ? percent((gross / stockValue) * 100) : '—', note: 'Next 12 months on today’s value of your stocks' },
            { label: 'Yield on cost', value: stockCost > 0 && costedGross ? percent((costedGross / stockCost) * 100) : '—', note: 'On what you paid' },
            { label: 'Net cash flow', value: moneyShort(report.returned12 + report.income12 - report.invested12), note: `${moneyShort(report.invested12)} invested in 12 months` },
          ]}
        />
        {nothing ? (
          <Card span={12}><Empty title="No income recorded yet" action={<button type="button" data-slot="ui-btn" className="ui-btn" onClick={onSync}>Find past dividends</button>}>Dividends from companies you held are added from PSX announcements. You can also look for older ones or record one yourself.</Empty></Card>
        ) : (
          <>
            <Card title="Income by month" span={8} note="Twelve months back and twelve ahead">
              <EChart
                className="bar-chart"
                label={`Income by month: ${money(report.income12)} received in the last 12 months, ${money(forecast?.total.net ?? 0)} expected after tax in the next 12.`}
                build={(t) =>
                  barOption(t, {
                    cats: cats.map(tick), stack: true, legend: true, valueFormat: money, axisFormat: compact,
                    series: [
                      { name: 'Received', data: cats.map((m) => pastBy.get(m) ?? null), color: t.success },
                      { name: 'Announced', data: cats.map((m) => aheadBy.get(m)?.announced ?? null), color: t.primary },
                      { name: 'Likely, as last year', data: cats.map((m) => aheadBy.get(m)?.projected ?? null), color: t.other },
                    ],
                  })
                }
              />
              <p className="ui-note">
                Future months are after tax. Companies can change or skip a payout.
                {forecast?.excluded.length ? ` Left out until the face value is confirmed: ${[...new Set(forecast.excluded.map((e) => e.ticker))].join(', ')}.` : ''}
                {report.undated > 0 && ` ${moneyShort(report.undated)} received has no payment date, so it is in no month.`}
              </p>
            </Card>
            <Card title="Announced payouts" span={4} note={announced.length ? 'Buy before the date shown to receive it' : undefined}>
              {announced.length ? (
                <ul className="row-list">
                  {announced.slice(0, 6).map((r) => (
                    <li key={r.ticker + r.bookClosureStart}>
                      <button type="button" data-slot="row" onClick={() => open(r.ticker)}>
                        <TickerTile ticker={r.ticker} size={28} />
                        <span className="grow"><b>{r.ticker}</b><small>{moneyPrice(r.perShare)} a share, buy by {shortDay(buyByDate(r.bookClosureStart))}</small></span>
                        <span className="end">{moneyShort(r.net)}<small>{monthName(r.month, true)}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title="Nothing announced right now">Payouts appear here as soon as PSX publishes them for a company you hold.</Empty>
              )}
            </Card>
            <Card title="Income by tax year" span={4} note="July to June, received only">
              {report.years.length ? (
                <EChart className="bar-chart" label={`Income by tax year: ${report.years.map((y) => `${y.taxYear} ${money(y.gross)}`).join(', ')}.`} build={(t) => barOption(t, { cats: report.years.map((y) => y.taxYear), series: [{ name: 'Income', data: report.years.map((y) => y.gross), color: t.success }], valueFormat: money, axisFormat: compact })} />
              ) : (
                <Empty title="No dated income yet" />
              )}
            </Card>
          </>
        )}
        <Card title="Money in and out" span={nothing ? undefined : 8} note="Purchases against sales and income, without cash accounts" action={<Seg label="Months shown" value={span} onChange={setSpan} options={[{ value: '12', label: '12M' }, { value: '24', label: '24M' }]} />}>
          <EChart
            className="bar-chart"
            label={`In ${span} months: ${money(flows.reduce((n, m) => n + m.invested, 0))} invested, ${money(flows.reduce((n, m) => n + m.returned + m.income, 0))} came back.`}
            build={(t) =>
              barOption(t, {
                cats: flows.map((m) => tick(m.month)), legend: true, valueFormat: money, axisFormat: compact,
                series: [
                  { name: 'Invested', data: flows.map((m) => m.invested), color: t.primary },
                  { name: 'Sales', data: flows.map((m) => m.returned), color: t.other },
                  { name: 'Income', data: flows.map((m) => m.income), color: t.success },
                ],
              })
            }
          />
        </Card>
        {sources.length > 0 && (
          <section aria-label="Income sources">
            <DataTable rows={sources} columns={columns} rowKey={(r) => r.key} label="Income sources" search={(r) => `${r.ticker ?? ''} ${r.name}`} searchLabel="Search income sources" initialSort={[{ key: 'lastYear', dir: 'desc' }]} onOpen={(r) => r.ticker && open(r.ticker)} tall />
          </section>
        )}
      </div>
    </>
  );
}
