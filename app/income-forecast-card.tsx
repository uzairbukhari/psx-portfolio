'use client';
import type { CSSProperties } from 'react';
import { buyByDate, type IncomeForecast } from '@/lib/income-forecast';
import { money } from '@/lib/portfolio';

const initial = (month: string) => 'JFMAMJJASOND'[Number(month.slice(5, 7)) - 1];
const monthName = (month: string) => new Date(month + '-01T00:00:00Z').toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const shortDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export const forecastTitle = (f: IncomeForecast | null, loading: boolean) =>
  loading ? 'Working out your next 12 months of income' : !f || !f.rows.length ? 'No dividends expected yet' : `About ${money(f.total.net)} expected in the next 12 months, after tax`;

export function IncomeForecastBody({ forecast, loading }: { forecast: IncomeForecast | null; loading: boolean }) {
  if (loading) return <div className="report-empty">Reading payout announcements…</div>;
  if (!forecast || !forecast.rows.length)
    return <div className="report-empty">Once your companies announce dividends, or have paid some in the last year, the expected amounts and months appear here.</div>;
  const max = Math.max(1, ...forecast.months.map((m) => m.announced + m.projected));
  const upcoming = forecast.rows.filter((r) => r.status === 'announced').slice(0, 3);
  return (
    <div className="g-income-wrap">
      <figure className="g-income g-forecast" aria-label={`Expected income per month for the next 12 months, total ${money(forecast.total.net)} after tax`}>
        {forecast.months.map((m) => (
          <i key={m.month} title={`${monthName(m.month)}: ${money(m.announced + m.projected)}`} style={{ '--h': `${((m.announced + m.projected) / max) * 100}%`, '--a': `${m.announced + m.projected ? (m.announced / (m.announced + m.projected)) * 100 : 0}%` } as CSSProperties} />
        ))}
      </figure>
      <ol className="g-income-x" aria-hidden>
        {forecast.months.map((m) => (
          <li key={m.month}>{initial(m.month)}</li>
        ))}
      </ol>
      {upcoming.length > 0 && (
        <ul className="g-coming">
          {upcoming.map((r) => (
            <li key={r.ticker + r.bookClosureStart}>
              <b>{r.ticker}</b> books close {shortDate(r.bookClosureStart)}, buy by {shortDate(buyByDate(r.bookClosureStart))}, Rs {r.perShare}/share, about {money(r.net)}
            </li>
          ))}
        </ul>
      )}
      <p className="g-hint">
        Dark bars are announced payouts. Light bars repeat last year&apos;s payouts, and companies can change or skip them.
        {forecast.excluded.length > 0 && ` Left out until the face value is confirmed: ${[...new Set(forecast.excluded.map((e) => e.ticker))].join(', ')}.`}
      </p>
    </div>
  );
}

/** One line for the company page: the next payout expected for this stock, announced or projected. */
export function NextPayout({ ticker, forecast }: { ticker: string; forecast: IncomeForecast | null }) {
  const next = forecast?.rows.find((r) => r.ticker === ticker);
  if (!next) return null;
  return (
    <p className="position-note">
      Next payout: {next.status === 'announced' ? 'announced' : 'projected'} {monthName(next.month)}, about {money(next.net)} after tax
      {next.status === 'projected' ? ' (repeats last year)' : ''}.
    </p>
  );
}
