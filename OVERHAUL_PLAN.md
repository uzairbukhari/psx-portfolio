# Sipwise web overhaul

Scope: the signed-in web app. The marketing site, `mobile/`, `android/`, the Workers, scrapers and database schemas are
not changed. The vault format only gains one optional field, so every existing ledger opens and calculates as before.

## 1. What must keep working

| Layer | Where | Rule |
|---|---|---|
| Encryption | `lib/vault-*.ts`, `/api/vault`, `/api/v3/portfolio` | Untouched. The server only ever sees ciphertext. |
| Ledger maths | `lib/portfolio.ts`, `lib/portfolio-account.ts`, `lib/assets.ts` and the asset modules | Untouched rules: moving-average cost, unknown cost is unknown (never zero), portfolios are calculated one by one before they are added up. |
| Returns | `lib/account-performance.ts`, `lib/account-overview.ts` | One engine for every return figure. New periods are added to it, not beside it. |
| Public data | `/api/public-data*`, `/api/price-history`, `/api/quotes`, `/api/market-summary` | Same endpoints and caching. No new D1 reads on load. |
| Shared modules | `tests/shared-lib.test.mjs` | Still portable to the phone and Android engine. |

## 2. Design system

Dark first, institutional and quiet. Tokens live in `app/redesign.css`, one block per theme (dark, light, midnight, paper).

- **Surfaces**: `--background` (page) < `--card` (panel) < `--muted` (inset, hover) < `--s3` (pressed, track). `--popover` floats.
  Hairline `--border` everywhere; shadows only on things that float.
- **Ink**: `--foreground`, `--muted-foreground`. One accent, `--primary`, for actions and selection only.
- **Meaning**: `--success` gain, `--danger` loss, `--warn-ink` needs attention, with `--gain-bg` / `--loss-bg` / `--warn-bg`.
- **Asset classes**: `--asset-*`, the same colour for a class in every chart and list.
- **Type**: Geist Sans. Every figure is `tabular-nums` (enforced for the whole app, not per class). 13px body, 12px labels, no all-caps shouting.
- **Shape**: 4px spacing grid, panel radius 12, control radius 8, control height 34.
- **Motion**: 120 to 180 ms, opacity and colour only, off when the system asks for reduced motion.
- **Parts**: `app/ui.tsx` (Card, Stats, Delta, Seg, Bars, Empty), `app/data-table.tsx` (search, multi-column sort).

## 3. Information architecture

| Group | Page | Path |
|---|---|---|
| Overview | Dashboard | `/` |
| | Holdings | `/holdings` |
| | Analytics: Allocation, Performance, Health check, Reports | `/reports` (`/insights`) |
| | Income and cash flow | `/income` |
| | Activity | `/activity` |
| Plan | Rebalance and what-if | `/rebalance` |
| | SIP plan (Blueprint, Future you, Monthly Picks) | `/sip-tracker`, `/future`, `/sip` |
| | Zakat | `/zakat` |
| Admin | Target plan, Research desk, AI Lab | unchanged |

Shell: sidebar with the portfolio switcher, top bar with search, display currency, hide balances, refresh, alerts and Add.
`Ctrl K` opens the command palette anywhere: jump to a page or holding, run an action, or type a trade ("buy 100 MEBL 320").

## 4. Features

- **Dashboard**: net worth hero with 1D, 1W, 1M, 3M, YTD, 1Y, All and scrubbing; day P&L, unrealised, realised, income, cash and invested; movers; health; allocation.
- **Holdings**: one dense table over every asset class; search, multi-column sort, weight bars, cost, price, day, return.
- **Asset detail**: position metrics, open lots, price chart, timeline.
- **Transactions**: keyboard-first dialog, live effect on the position, one-line quick entry, bulk paste with a checked preview.
- **Rebalance**: saved class targets and tolerance band (`Portfolio.allocationTargets`), stock targets, exact buy and sell amounts in whole shares, new-money-only mode, estimated tax on sales, what-if.
- **Income and cash flow**: received by month and company, 12-month forecast, yield and yield on cost, upcoming payouts, money in and out.
- **Health check**: score with diversification, concentration, sector, cash drag, drawdown, fees, records, each with the number behind it and an action.
- **Display currency and privacy**: PKR, USD, AED, SAR at the latest public rate; hide balances masks every amount.

## 5. Checklist

- [x] Tokens for four themes, tabular figures everywhere, old night slab removed
- [x] UI parts and data table
- [x] Shell: sidebar, top bar, phone bar, command palette
- [x] Display currency and hide balances
- [x] Dashboard
- [x] Holdings table
- [x] Asset detail with lots
- [x] Transaction dialog, quick entry, bulk entry
- [x] Rebalance and what-if, saved targets
- [x] Income and cash flow
- [x] Health check
- [x] Allocation and performance attribution
- [x] Remaining pages checked in the new style (SIP, Zakat, Activity, Settings, Admin)
- [x] Dead code and CSS removed
- [x] Unit tests, e2e specs, type check, lint, build
- [x] Docs (CLAUDE.md)
