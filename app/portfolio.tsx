'use client';
import './dashboard-styles';
import FeeEstimate from './fee-estimate';
import { fxRowsWithHistory } from '@/lib/fx-rates';
import { ownedKey } from './asset-keys';
import GlobalSearch from './global-search';
import type { SearchItem } from '@/lib/global-search';
import { webMcpEnabled } from './webmcp-pref';
import { cachedHoldings, cachedTaxSummary } from './portfolio-memo';
import { useConfirm } from '@/components/confirm-dialog';
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { usePathname } from 'next/navigation';
import { DashboardSkeleton } from './dashboard-skeleton';
import { AppNav, NavPanel, PLAN_GROUP, PlanTabs, useRouteMeta, type NavItem } from './app-nav';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Toaster, toast } from '@/components/ui/toast';
import { Spinner } from '@/components/ui/spinner';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Plus,
  RefreshCw,
  Briefcase,
  Upload,
  Wallet,
  LifeBuoy,
  LogOut,
  Settings,
  ChevronDown,
  MoreHorizontal,
  Bell,
  BarChart3,
  ScrollText,
  FlaskConical,
  Microscope,
  TrendingUp,
  PanelLeft,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  HandCoins,
  MessageSquareText,
  Target,
} from 'lucide-react';
import { LogoMark, Wordmark } from '@/components/logo';
import {
  holdings,
  DISPLAY_PARTS,
  portfolioSummary,
  plan,
  money,
  moneyShort,
  today,
  round,
  validate,
  SECTORS,
  sharesHeldOn,
  sharesHeldBefore,
  taxSummary,
  dateOK,
  DEFAULT_RESEARCH_SETTINGS,
  renameTicker,
  type ResearchSettings,
  type Portfolio,
  type Trade,
  type Company,
  type Dividend,
  type StockSplit,
  isValidQuote,
  quoteSupersedes,
  supersedeAutoWithImports,
  confirmDividendReceipt,
  type AppNotification,
} from '@/lib/portfolio';
import { addNotifications, dividendNotifications } from '@/lib/notifications';
import { syncAutoDividends } from '@/lib/dividend-sync';
import type { PayoutAnnouncement } from '@/lib/psx-payouts';
import HoldingsHome, { MarketGlanceProvider, TodayPill } from './holdings-home';
import { TickerTile, hueOf } from './ui-kit';
import { useMetalRates } from './use-metal-rates';
import { useFxRates } from './use-fx-rates';
import { useFundCatalog, usePlanNavs, useTrackFunds } from './use-fund-data';
import CollapsiblePanel from './collapsible-panel';
import { AddAssetMenu, StartTiles, type AssetPick } from './add-asset-menu';
import {
  AllInsights,
  PortfolioInsights,
  LedgerTimeline,
  MonthlyPicks,
  PlanPage,
  SipTracker,
  FutureYou,
  ZakatPage,
  FeedbackPage,
  CompanyDetail,
  GoldSilverSection,
  ForeignCurrencySection,
  CashAccountsSection,
  SavingsPlansSection,
  MutualFundsSection,
  SettingsView,
  NotificationsView,
  ResearchDesk,
  AiLab,
  TargetsEditor,
  AhlImportDialog,
  FinqalabImportDialog,
  BrokerImportDialog,
  IpoImportDialog,
  DividendSyncView,
} from './lazy-panels';
import type { OwnedMetal } from './gold-silver';
import type { OwnedCurrency } from './foreign-currency';
import type { OwnedCash } from './cash-accounts';
import type { OwnedPlan } from './savings-plans';
import type { OwnedFund } from './mutual-funds';
import { buildAssetEntries, buildEntries } from '@/lib/ledger-entries';
import { CompanyNavProvider } from './ticker-link';
import { LoadError } from './sign-in';
import { AccountMenu } from './account-menu';
import { HelpPanel } from './help-panel';
import { ChecklistStrip, PageTip, StartScreen } from './onboarding-ui';
import { ProductTour, TourOffer } from './product-tour';
import { useOnboarding } from './use-onboarding';
import { checklistItems, shouldOfferTour, showChecklist, tipVisible, type ChecklistId, type TipId } from '@/lib/onboarding';
import type { TourStepId } from '@/lib/tour-steps';
import { MoreSheet } from './more-sheet';
import type { AhlLedgerStatement } from '@/lib/ahl-ledger-pdf';
import PsxMarketPulse, { type PsxMarketPulseHandle } from './psx-market-pulse';
import { MAX_WATCH_TICKERS } from '@/lib/market-watch';
import type { BrokerStatement, BrokerFormat } from '@/lib/broker-import';
import type { BrokerTable } from '@/lib/broker-file';
import type { IpoAllotment } from '@/lib/ipo-list-import';
import {
  summarizeImports,
  IMPORT_LABEL,
  UNSUPPORTED_FILE,
  type ImportKind,
} from '@/lib/import-detect';
import type { FinqalabTrade } from './finqalab-import';
import { extractPdfText } from './research-pdf';
import type { PortfolioResponse } from '@/lib/api-types';
import {
  ConflictError,
  VaultLockedError,
  type VaultSession,
} from '@/lib/vault-client';
import {
  loadPortfolioView,
  loadAccountView,
  savePortfolioView,
} from '@/lib/portfolio-view';
import { parseBackup, type BackupPackage } from '@/lib/vault-backup';
import { EncryptedRestoreDialog, VaultSecurity } from './vault-security';
import VaultGate from './vault-gate';
import { PlanMonthNav } from './plan-month-nav';
import { refreshImportQuotes } from '@/lib/import-refresh';
import PortfolioWorkspace, {
  type WorkspaceControls,
} from './portfolio-workspace';
import {
  accountFromPortfolio,
  dashboardPortfolio,
  ALL_PORTFOLIOS,
  importMatches,
  setAccountFilerStatus,
  setAccountMonthlyExpenses,
  setAccountSipBlueprint,
  accountZakat,
  setAccountZakat,
} from '@/lib/portfolio-account';
import type { ZakatBook } from '@/lib/zakat';
import { picksBudget, withQuickEntry, type QuickEntry } from '@/lib/sip-blueprint-data';
import { DEFAULT_PICKS_FEE_PCT } from '@/lib/monthly-picks';
import { recordRun, type StoredPicksRun } from '@/lib/picks-local';
import type { SipBlueprint } from '@/lib/sip-blueprint';
import { webPublicData } from './vault-transport';
import { useCompanyLookup, type LookupView } from './use-company-lookup';
import { canSaveCompany } from '@/lib/company-lookup-client';
import {
  followQuoteJob,
  isPending,
  isProblem,
  jobMessage,
} from '@/lib/quote-refresh-client';
import { QUOTE_MESSAGES } from '@/lib/quote-jobs';
import type { QuotesResponse } from '@/lib/api-types';
import { readJson } from '@/lib/safe-json';
import { historicalTickers } from '@/lib/dividend-history';
import { tickersNeedingFaceValue, tickersNeedingFirstFetch } from '@/lib/payout-bootstrap';
import type { DividendRefreshResponse, FaceValuesResponse } from '@/lib/api-types';
import { pktDate, type PricePoint } from '@/lib/price-history';
import type {
  PriceHistoryRequestResponse,
  PriceHistoryResponse,
} from '@/lib/api-types';
import { eventsForSave, importSourceOf } from '@/lib/analytics-diff';
import { accountSnapshot } from '@/lib/analytics-snapshot';
import { useSidebar } from './use-sidebar';
import { flushAnalytics, hookGlobalErrors, hookWebVitals, reportError, track } from './analytics';

let snapshotSent = false;

const TAB_PATHS: Record<string, string> = {
  holdings: '/',
  reports: '/reports',
  'sip-plan': '/plan',
  'sip-tracker': '/sip-tracker',
  future: '/future',
  zakat: '/zakat',
  feedback: '/feedback',
  sip: '/sip',
  history: '/activity',
  'research-desk': '/research-desk',
  'ai-lab': '/ai-lab',
  settings: '/settings',
  notifications: '/notifications',
};
/** The analytics screen name for each tab (lib/analytics-events.ts SCREENS); a tab missing here is not recorded. */
const SCREEN_OF_TAB: Record<string, string> = {
  history: 'activity',
  reports: 'reports',
  sip: 'sip',
  'sip-plan': 'plan',
  'sip-tracker': 'sip_tracker',
  'research-desk': 'research_desk',
  'ai-lab': 'ai_lab',
  future: 'future',
  zakat: 'zakat',
  feedback: 'feedback',
  settings: 'settings',
  notifications: 'notifications',
};
const PATH_TABS: Record<string, string> = Object.fromEntries([
  ...Object.entries(TAB_PATHS).map(([tab, path]) => [path, tab]),
  ['/history', 'history'],
  ['/insights', 'reports'],
  ['/monthly-picks', 'sip'],
]);
const ASSET_PATHS = { metal: 'gold', plan: 'plans', currency: 'currency' } as const;
const COMPANY_PATH = new RegExp('^/company/([A-Za-z0-9]{2,12})/?$');
function assetFromPathname(prefix: string, pathname: string): string {
  const match = new RegExp(`^/${prefix}/([^/]+)/?$`).exec(pathname);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return '';
  }
}
const fundFromPathname = (pathname: string) =>
  assetFromPathname('funds', pathname);
const metalFromPathname = (pathname: string) =>
  assetFromPathname('gold', pathname);
const currencyFromPathname = (pathname: string) =>
  assetFromPathname('currency', pathname);
const planFromPathname = (pathname: string) =>
  assetFromPathname('plans', pathname);
function subscribeWide(onChange: () => void) {
  const query = window.matchMedia('(min-width: 1100px)');
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}
function companyFromPathname(pathname: string): string {
  const match = COMPANY_PATH.exec(pathname);
  return match ? match[1].toUpperCase() : '';
}
/** Non-admins never land on the Research desk, AI Lab or Plan, even via a direct URL or history entry. */
function allowTab(tab: string, isAdmin: boolean): string {
  return (tab === 'research-desk' || tab === 'ai-lab' || tab === 'sip-plan') && !isAdmin
    ? 'holdings'
    : tab;
}
function tabFromPathname(pathname: string): string {
  return companyFromPathname(pathname)
    ? 'company'
    : fundFromPathname(pathname)
      ? 'fund'
      : metalFromPathname(pathname)
        ? 'metal'
        : currencyFromPathname(pathname)
          ? 'currency'
          : planFromPathname(pathname)
          ? 'plan'
          : (PATH_TABS[pathname] ?? 'holdings');
}
type ApiResponse = {
  error?: string;
  portfolio: Portfolio;
  revision: number;
  details?: { ticker: string; name: string; sector: string }[];
  pendingCompanies?: string[];
  faceValues?: PortfolioResponse['faceValues'];
  announcements?: PayoutAnnouncement[];
  available?: boolean;
  cached?: boolean;
  estimatedCostUsd?: number;
  quotes: Portfolio['quotes'];
  errors: string[];
  reasons?: Record<string, string>;
  summary?: string;
  weights?: Record<string, number>;
};
const SHORTLISTED = '__shortlisted';
/** Add Company may save only once the directory answered for exactly this symbol. */
const lookupReady = (lookup: LookupView, ticker: string) =>
  lookup.ticker === ticker.trim().toUpperCase() &&
  canSaveCompany({ state: lookup.status, company: lookup.company });
/** Asks for a price for a company that has none yet; the scheduled scraper does the fetch. */
async function queueQuoteRefresh(tickers: string[]) {
  try {
    await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tickers }),
    });
  } catch {
    /* the scheduled scraper prices held companies anyway */
  }
}
/** Status line under the symbol field while the company directory is consulted. */
function CompanyLookupNote({
  lookup,
  ticker,
}: {
  lookup: LookupView & { retry: () => void };
  ticker: string;
}) {
  if (!ticker.trim()) return null;
  const current = lookup.ticker === ticker.trim().toUpperCase();
  if (!current || lookup.status === 'idle')
    return /^[A-Z0-9]{2,12}$/.test(ticker.trim().toUpperCase()) ? (
      <p className="muted" role="status">
        Checking company details…
      </p>
    ) : (
      <p className="muted">Enter a PSX symbol (2-12 letters or digits).</p>
    );
  if (lookup.status === 'loading')
    return (
      <p className="muted" role="status">
        Checking company details…
      </p>
    );
  if (lookup.status === 'pending')
    return (
      <p className="muted" role="status">
        {lookup.message ?? 'Looking up this company…'}
      </p>
    );
  if (lookup.status === 'resolved') return null;
  return (
    <p className="notice error" role="alert">
      {lookup.message ?? 'Company details could not be found.'}{' '}
      <button
        type="button"
        className="secondary compact"
        onClick={lookup.retry}
      >
        Try again
      </button>
    </p>
  );
}
type HoldingsTab = 'stocks' | 'funds' | 'metal' | 'currency' | 'plan' | 'cash';
const HOLDINGS_PREVIEW = 7;

type HoldingsSortKey =
  | 'name'
  | 'shares'
  | 'average'
  | 'price'
  | 'value'
  | 'gain'
  | 'weight';
const clone = (p: Portfolio): Portfolio => JSON.parse(JSON.stringify(p));
const QUOTE_JOB_KEY = 'sipwise.quoteJob';
const QUOTE_JOB_WINDOW_MS = 15 * 60_000;
function markQuoteJobStarted() {
  try {
    sessionStorage.setItem(QUOTE_JOB_KEY, String(Date.now()));
  } catch {
    /* private mode: a reload then simply does not look for the job */
  }
}
function quoteJobRecentlyStarted() {
  try {
    return Date.now() - Number(sessionStorage.getItem(QUOTE_JOB_KEY) ?? 0) < QUOTE_JOB_WINDOW_MS;
  } catch {
    return false;
  }
}
function download(name: string, data: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type TxType = 'buy' | 'sell' | 'dividend' | 'split' | 'opening';
const TX_TYPES: { type: TxType; label: string }[] = [
  { type: 'buy', label: 'Buy' },
  { type: 'sell', label: 'Sell' },
  { type: 'dividend', label: 'Dividend' },
  { type: 'split', label: 'Bonus / split' },
  { type: 'opening', label: 'Opening balance' },
];
const blankTrade = (
  ticker = '',
  kind: Trade['kind'] = 'buy',
  price: number | null = null,
): Trade => ({
  id: crypto.randomUUID(),
  ticker,
  kind,
  date: today(),
  shares: 0,
  price,
  fees: 0,
  month: kind === 'buy' ? today().slice(0, 7) : '',
  note: '',
});
const blankDividend = (ticker: string): Dividend => ({
  id: crypto.randomUUID(),
  ticker,
  date: today(),
  source: 'manual',
  perShare: 0,
  grossAmount: 0,
  note: '',
});
const blankStockSplit = (ticker: string): StockSplit => ({
  id: crypto.randomUUID(),
  ticker,
  date: today(),
  oldShares: 0,
  newShares: 0,
  note: '',
});
/** Searchable ticker + name picker. Owned-only pickers only emit tickers from the list. */
function TickerPicker({
  value,
  onChange,
  companies,
  allowNew,
  disabled,
  onPick,
}: {
  value: string;
  onChange: (ticker: string) => void;
  /** The directory entry (name, sector) behind a selected symbol that is not one of your companies. */
  onPick?: (hit: { ticker: string; name: string; sector: string }) => void;
  companies: Company[];
  allowNew: boolean;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const [directory, setDirectory] = useState<
    { ticker: string; name: string; sector?: string }[]
  >([]);
  const report = (hit: { ticker: string; name: string; sector?: string }) =>
    onPick?.({ ticker: hit.ticker, name: hit.name, sector: hit.sector ?? '' });
  const reportFromFetch = useEffectEvent(report);
  const q = query.trim().toLowerCase();
  const choose = useEffectEvent(onChange);
  // New companies can be any PSX symbol, so search the shared directory too (public data; only the typed text is sent).
  useEffect(() => {
    if (!allowNew || q.length < 2) return;
    let live = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/companies/search?q=${encodeURIComponent(q)}`)
        .then(
          (r): Promise<{
            companies?: { ticker: string; name: string; sector?: string }[];
          }> =>
            r.ok ? r.json() : Promise.resolve({ companies: [] }),
        )
        .then((body) => {
          if (!live) return;
          const found = body.companies ?? [];
          setDirectory(found);
          // A symbol typed out in full is selected once the directory confirms it exists.
          const exact = found.find((c) => c.ticker.toLowerCase() === q);
          if (exact) {
            reportFromFetch(exact);
            choose(exact.ticker);
          }
        })
        .catch(() => {
          if (live) setDirectory([]);
        });
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [q, allowNew]);
  const own = companies.filter(
    (c) =>
      !q ||
      c.ticker.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q),
  );
  const matches = [
    ...own,
    ...(allowNew && q ? directory : []).filter(
      (d) => !own.some((c) => c.ticker === d.ticker),
    ),
  ].slice(0, 8);
  function type(text: string) {
    setQuery(text);
    setOpen(true);
    const exact = companies.find(
      (c) => c.ticker.toLowerCase() === text.trim().toLowerCase(),
    );
    // Only a symbol that exists is passed on: typing alone never triggers lookups for half-typed text.
    const listed = directory.find(
      (c) => c.ticker.toLowerCase() === text.trim().toLowerCase(),
    );
    if (listed) report(listed);
    onChange(exact ? exact.ticker : listed ? listed.ticker : '');
  }
  return (
    <div className="ticker-picker">
      <input
        role="combobox"
        aria-expanded={open}
        aria-controls="ticker-picker-list"
        aria-label="Company symbol"
        placeholder={
          allowNew ? 'Search or type a PSX symbol' : 'Search your companies'
        }
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        required
        disabled={disabled}
        value={query}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onChange={(e) => type(e.target.value)}
      />
      {open && matches.length > 0 && (
        <div id="ticker-picker-list" className="ticker-options">
          {matches.map((c) => (
            <button
              type="button"
              data-slot="option"
              key={c.ticker}
              aria-pressed={c.ticker === value}
              onMouseDown={(e) => {
                e.preventDefault();
                setQuery(c.ticker);
                setOpen(false);
                const hit = directory.find((d) => d.ticker === c.ticker);
                if (hit) report(hit);
                onChange(c.ticker);
              }}
            >
              <b>{c.ticker}</b>
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
type HistoryData = Pick<PriceHistoryResponse, 'eod' | 'intraday' | 'request'>;
/**
 * Fills the price field with the closing price on the chosen trade date (the last close on or before it), from the
 * shared price history, and says what it found. Runs when the symbol or date changes, so a price you type afterwards
 * is left alone. The symbol is already a confirmed listing (the picker only emits those). When nothing is stored yet,
 * it asks the server to fetch that symbol's history now (GitHub Actions; PSX blocks Cloudflare), shows a loader while
 * that runs, and fills the price when it lands.
 */
function TradePriceAutofill({
  ticker,
  date,
  onPrice,
}: {
  ticker: string;
  date: string;
  onPrice: (price: number) => void;
}) {
  const cache = useRef<Record<string, HistoryData>>({});
  const asked = useRef(new Set<string>());
  const apply = useEffectEvent(onPrice);
  const [note, setNote] = useState<{
    key: string;
    text: string;
    busy?: boolean;
  } | null>(null);
  const key = `${ticker}:${date}`;
  useEffect(() => {
    if (!/^[A-Z0-9]{2,12}$/.test(ticker) || !date) return;
    let live = true;
    let timer: number | undefined;
    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, ms);
      });
    const say = (text: string, busy = false) =>
      live && setNote({ key, text, busy });
    const load = async (): Promise<HistoryData> => {
      const r = await fetch(
        `/api/price-history?ticker=${encodeURIComponent(ticker)}`,
      );
      if (!r.ok) throw new Error('history');
      const body = (await r.json()) as Partial<HistoryData>;
      const data = {
        eod: body.eod ?? [],
        intraday: body.intraday ?? [],
        request: body.request,
      };
      cache.current[ticker] = data;
      return data;
    };
    const latest = (points: PricePoint[]) =>
      points
        .filter(([sec]) => pktDate(sec) <= date)
        .sort((a, b) => b[0] - a[0])[0];
    // Daily closes first; today's ticks only stand in for a close that has not been recorded yet.
    const pick = (data: HistoryData) =>
      latest(data.eod) ?? (date === today() ? latest(data.intraday) : undefined);
    const has = (data: HistoryData) =>
      data.eod.length > 0 || data.intraday.length > 0;
    const fill = (point: PricePoint) => {
      apply(point[1]);
      say(
        `Filled with the ${pktDate(point[0]) === date ? 'close' : `last close, ${pktDate(point[0])},`} Rs ${point[1].toLocaleString('en-PK', { maximumFractionDigits: 2 })}. Change it if your fill was different.`,
      );
    };
    void (async () => {
      try {
        await sleep(300);
        if (!live) return;
        let data = cache.current[ticker];
        if (!data) {
          say(`Looking up the closing price for ${ticker}…`, true);
          data = await load();
          if (!live) return;
        }
        if (has(data)) {
          const point = pick(data);
          if (point && point[1] > 0) fill(point);
          else
            say(
              'No stored close on or before this date. Enter the price from your broker confirmation.',
            );
          return;
        }
        // Nothing stored for this symbol: have it fetched now, then wait for it.
        say(`Fetching ${ticker}'s price history from PSX. This can take a minute or two…`, true);
        if (!asked.current.has(ticker)) {
          asked.current.add(ticker);
          const r = await fetch('/api/price-history', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ticker }),
          });
          const answer = (await r.json().catch(() => ({}))) as Partial<PriceHistoryRequestResponse> & { error?: string };
          if (!live) return;
          if (!r.ok || !answer.started) {
            say(
              `${answer.error ?? answer.reason ?? 'Fetching is not available here.'} Enter the price yourself.`,
            );
            return;
          }
        }
        for (let attempt = 0; attempt < 50 && live; attempt++) {
          await sleep(6000);
          if (!live) return;
          data = await load();
          if (!live) return;
          if (has(data)) {
            const point = pick(data);
            if (point && point[1] > 0) fill(point);
            else
              say(
                'No stored close on or before this date. Enter the price from your broker confirmation.',
              );
            return;
          }
          const state = data.request?.state;
          if (state === 'failed') {
            say(`${data.request?.error ?? 'The fetch failed.'} Enter the price yourself.`);
            return;
          }
          if (state === 'completed') {
            say(`PSX has no price history for ${ticker} yet. Enter the price yourself.`);
            return;
          }
        }
        say('The fetch is taking longer than expected. Enter the price yourself; it will be there next time.');
      } catch {
        say('Could not load the closing price. Enter it yourself.');
      }
    })();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [ticker, date, key]);
  if (note?.key !== key) return null;
  return (
    <output className="wide muted">
      {note.busy && <Spinner />} {note.text}
    </output>
  );
}
type VaultContext = { session: VaultSession; lock: () => void };
type DashboardProps = {
  email: string | null;
  name: string | null;
  picture: string | null;
  role: 'super_admin' | 'tester' | 'user';
};
/**
 * Signed in is not enough: the dashboard only mounts once the vault is unlocked. Locking (or signing out) unmounts
 * it, which drops every decrypted value held in its state.
 */
export default function Dashboard(props: DashboardProps) {
  if (!props.email) return <DashboardContent {...props} vault={null} />;
  return (
    <VaultGate email={props.email} name={props.name} picture={props.picture}>
      {(session, lock) => (
        <PortfolioWorkspace
          session={session}
          lock={lock}
          canLock={props.role === 'super_admin'}
        >
          {(workspace) => (
            <DashboardContent
              {...props}
              vault={{ session, lock }}
              workspace={workspace}
            />
          )}
        </PortfolioWorkspace>
      )}
    </VaultGate>
  );
}
function ImportRequestRunner({
  request,
  busy,
  onRequest,
}: {
  request: WorkspaceControls['importRequest'];
  busy: boolean;
  onRequest: (request: NonNullable<WorkspaceControls['importRequest']>) => void;
}) {
  const processed = useRef<string | null>(null);
  const handle = useEffectEvent(onRequest);
  useEffect(() => {
    if (!busy && request && processed.current !== request.token) {
      processed.current = request.token;
      handle(request);
    }
  }, [busy, request]);
  return null;
}

function DashboardContent({
  email,
  name,
  picture,
  role,
  vault,
  workspace,
}: DashboardProps & {
  vault: VaultContext | null;
  workspace?: WorkspaceControls;
}) {
  const isAdmin = role === 'super_admin';
  const target = workspace?.target;
  const isAll = !!workspace?.isAll;
  const locked = !!workspace?.locked;
  const [namedAction, setNamedAction] = useState(false);
  const [txDestination, setTxDestination] = useState('');
  const [importRefreshError, setImportRefreshError] = useState('');
  const importHash = useRef<string | undefined>(undefined);
  const addAnother = useRef(false);
  const importActive = useRef(false);
  const mounted = useRef(true);
  const [readingImport, setReadingImport] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const pulseRef = useRef<PsxMarketPulseHandle>(null);
  const emptyImportRef = useRef<HTMLInputElement>(null);
  // From 1100px the market pulse sits beside the value card's chart; below it stays under the table.
  const widePulse = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia('(min-width: 1100px)').matches,
    () => null,
  );
  const initialPathname = usePathname();
  const [bellOpen, setBellOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tourSource, setTourSource] = useState<'auto' | 'help' | null>(null);
  const onb = useOnboarding();
  const { markFresh, tick: tickOnboarding, setTour } = onb;
  const endTour = useCallback(
    (outcome: 'completed' | 'skipped', atStep: TourStepId) => {
      track('tour_finished', { outcome, at_step: atStep });
      if (tourSource === 'auto') setTour(outcome);
      setTourSource(null);
    },
    [tourSource, setTour],
  );
  const markFreshToday = useCallback(() => markFresh(today()), [markFresh]);
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(
    null,
  );
  const [settingsEntry, setSettingsEntry] = useState({
    n: 0,
    section:
      typeof window !== 'undefined' && window.location.hash
        ? window.location.hash.slice(1)
        : 'account',
  });
  const [tab, setTabState] = useState(() =>
    allowTab(
      tabFromPathname(
        typeof window !== 'undefined'
          ? window.location.pathname
          : initialPathname,
      ),
      isAdmin,
    ),
  );
  const [companyTicker, setCompanyTicker] = useState(() =>
    companyFromPathname(initialPathname),
  );
  const [fundFocus, setFundFocus] = useState(() =>
    fundFromPathname(initialPathname),
  );
  const [metalFocus, setMetalFocus] = useState(() =>
    metalFromPathname(initialPathname),
  );
  const [currencyFocus, setCurrencyFocus] = useState(() =>
    currencyFromPathname(initialPathname),
  );
  const [planFocus, setPlanFocus] = useState(() =>
    planFromPathname(initialPathname),
  );
  useRouteMeta(tab, tab === 'company' ? companyTicker : undefined);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        document.getElementById('global-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const side = useSidebar();
  function setTab(requested: string) {
    const next = allowTab(requested, isAdmin);
    setTabState(next);
    const path = TAB_PATHS[next] ?? '/';
    if (typeof window !== 'undefined' && window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
  }
  useEffect(() => {
    function onPopState() {
      setTabState(allowTab(tabFromPathname(window.location.pathname), isAdmin));
      setCompanyTicker(companyFromPathname(window.location.pathname));
      setFundFocus(fundFromPathname(window.location.pathname));
      setMetalFocus(metalFromPathname(window.location.pathname));
      setCurrencyFocus(currencyFromPathname(window.location.pathname));
      setPlanFocus(planFromPathname(window.location.pathname));
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [isAdmin]);
  const { confirm, dialog: confirmDialog } = useConfirm();
  const [p, setP] = useState<Portfolio | null>(null),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [message, setMessageState] = useState(''),
    [failed, setFailed] = useState(false),
    [month, setMonth] = useState(today().slice(0, 7)),
    [picksHint, setPicksHint] = useState<{ avoid: string[] } | null>(null),
    [fees, setFees] = useState(DEFAULT_PICKS_FEE_PCT),
    [allowOld] = useState(false);
  // Which transaction dialog is open, for the dialog_opened / dialog_closed usage events.
  const txDialog = useRef<'add_entry' | 'trade' | null>(null);
  const [trade, setTrade] = useState<Trade | null>(null),
    [ahlStatement, setAhlStatement] = useState<{
      statement: AhlLedgerStatement;
      fileName: string;
    } | null>(null),
    [finqalabReview, setFinqalabReview] = useState<{
      rows: FinqalabTrade[];
      fileName: string;
    } | null>(null),
    [brokerReview, setBrokerReview] = useState<{
      statement: BrokerStatement;
      fileName: string;
      format: BrokerFormat | null;
      hash: string;
      method: 'ai' | 'saved' | 'local';
    } | null>(null),
    [ipoReview, setIpoReview] = useState<{
      items: IpoAllotment[];
      fileName: string;
    } | null>(null),
    [editing, setEditing] = useState<string | null>(null),
    [stockSplit, setStockSplit] = useState<StockSplit | null>(null),
    [editingStockSplit, setEditingStockSplit] = useState<string | null>(null),
    [dividend, setDividend] = useState<Dividend | null>(null),
    [receipt, setReceipt] = useState<{
      dividend: Dividend;
      paymentDate: string;
      gross: string;
      tax: string;
    } | null>(null),
    [editingDividend, setEditingDividend] = useState<string | null>(null),
    [company, setCompany] = useState<Company | null>(null),
    [creatingCompany, setCreatingCompany] = useState(false),
    [txType, setTxType] = useState<TxType>('buy'),
    [quoteTicker, setQuoteTicker] = useState(''),
    [quotePrice, setQuotePrice] = useState(''),
    [quoteDate, setQuoteDate] = useState(today()),
    [usage, setUsage] = useState<{
      inputTokens: number;
      outputTokens: number;
      costUsd: number;
    } | null>(null),
    [pendingCompanies, setPendingCompanies] = useState<string[]>([]),
    [encryptedRestore, setEncryptedRestore] = useState<BackupPackage | null>(
      null,
    );
  // Add Company: the ticker is the only typed identity field; name and sector come from the shared directory.
  // In All, the entry goes to the chosen destination portfolio, so "not yet in your companies" is judged against that
  // one: a symbol held in another portfolio is still new here (p is the union of every portfolio).
  const txBook =
    isAll && txDestination
      ? (p?.[DISPLAY_PARTS]?.find((entry) => entry.id === txDestination)
          ?.portfolio ?? p)
      : p;
  const txNewTicker =
    !txBook ||
    !trade ||
    editing ||
    editingDividend ||
    editingStockSplit ||
    txType === 'sell' ||
    txType === 'dividend' ||
    txType === 'split' ||
    txBook.companies.some((c) => c.ticker === trade.ticker)
      ? ''
      : trade.ticker;
  const txLookup = useCompanyLookup(txNewTicker);
  // The directory entry behind the symbol you picked. It stands in while the background lookup has not verified the
  // company (that lookup cannot run on staging), so a listed company can always be added; a missing sector is chosen.
  const [txHint, setTxHint] = useState<{
    ticker: string;
    name: string;
    sector: string;
  } | null>(null);
  const [txSector, setTxSector] = useState('');
  const txFromLookup = lookupReady(txLookup, txNewTicker);
  const txHinted =
    !txFromLookup && txHint?.ticker === txNewTicker && !!txHint.name.trim();
  const txResolved = txFromLookup
    ? txLookup.company
    : txHinted
      ? { name: txHint.name, sector: txHint.sector || txSector }
      : null;
  const txCompanyReady = !!txResolved?.name.trim() && !!txResolved.sector.trim();
  const companyLookup = useCompanyLookup(
    creatingCompany && company ? company.ticker : '',
  );
  useEffect(() => {
    if (!creatingCompany) return;
    const name = companyLookup.company?.name ?? '';
    const sector = companyLookup.company?.sector ?? '';
    setCompany((c) =>
      c && (c.name !== name || c.sector !== sector)
        ? { ...c, name, sector }
        : c,
    );
  }, [creatingCompany, companyLookup.company]);
  const [holdingsSort, setHoldingsSort] = useState<{
      key: HoldingsSortKey;
      dir: 'asc' | 'desc';
    } | null>(null),
    [sectorFilter, setSectorFilter] = useState<string>(''),
    [showSoldOut, setShowSoldOut] = useState(false),
    [targetsOpen, setTargetsOpen] = useState(false);
  // Status messages surface as toasts instead of an inline banner: errors
  // persist until dismissed, successes auto-dismiss. Before the first
  // portfolio load, the full-page LoadError screen shows `message` itself.
  const loadedRef = useRef(false);
  const quoteAlive = useRef(true);
  const quoteRunning = useRef(false);
  useEffect(() => {
    quoteAlive.current = true;
    return () => {
      quoteAlive.current = false;
    };
  }, []);
  useEffect(() => {
    loadedRef.current = !!p;
  }, [p]);
  function showToast(s: string, error: boolean) {
    if (!s || !loadedRef.current) return;
    toast.add({
      description: s,
      type: error ? 'error' : 'success',
      priority: error ? 'high' : 'low',
      timeout: error ? 0 : 5000,
    });
  }
  function notify(s: string, error = false) {
    if (error) reportError(s);
    setMessageState(s);
    setFailed(error);
    showToast(s, error);
  }
  /** Applies refreshed prices locally. They are already in the shared cache the next load merges in, so no save is needed. */
  function applyQuotes(
    quotes: Portfolio['quotes'],
    stale: Record<string, string> = {},
  ) {
    setP((current) => {
      if (current?.[DISPLAY_PARTS]) {
        const parts = current[DISPLAY_PARTS]!.map((part) => ({
          ...part,
          portfolio: {
            ...part.portfolio,
            quotes: {
              ...part.portfolio.quotes,
              ...Object.fromEntries(
                Object.entries(quotes).filter(
                  ([ticker, q]) =>
                    part.portfolio.companies.some((c) => c.ticker === ticker) &&
                    isValidQuote(q) &&
                    quoteSupersedes(q, part.portfolio.quotes[ticker]),
                ),
              ),
            },
          },
        }));
        return dashboardPortfolio({
          kind: 'sipwise-portfolio-account',
          version: 1,
          portfolios: parts,
        });
      }
      if (!current) return current;
      const fresh = Object.fromEntries(
        Object.entries(quotes).filter(
          ([ticker, quote]) =>
            isValidQuote(quote) &&
            !(stale[ticker] && current.quotes[ticker]) &&
            quoteSupersedes(quote, current.quotes[ticker]),
        ),
      );
      return Object.keys(fresh).length
        ? { ...current, quotes: { ...current.quotes, ...fresh } }
        : current;
    });
  }
  /** POST starts (or joins) a refresh; GET with `since` (even empty) only reads its state. */
  async function quoteCall(tickers: string[], since?: string) {
    if (!tickers.length) throw Error('No companies to price.');
    // Remember a refresh was started here, so a reload can pick it up (see resumeRefresh).
    if (since === undefined) markQuoteJobStarted();
    const r =
      since === undefined
        ? await fetch('/api/quotes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tickers }),
          })
        : await fetch(
            `/api/quotes?tickers=${tickers.join(',')}${since ? `&since=${encodeURIComponent(since)}` : ''}`,
          );
    const d = (await readJson(r)) as QuotesResponse & { error?: string };
    if (!r.ok) throw Error(d.error);
    return d;
  }
  /** Follows a refresh job to its end and reports it with the single user-facing message for its state. */
  async function followRefresh(tickers: string[], start: boolean) {
    const final = await followQuoteJob({
      start: start ? () => quoteCall(tickers) : undefined,
      poll: (since) => quoteCall(tickers, since ?? ''),
      cancelled: () => !quoteAlive.current,
      onPending: (d) => applyQuotes(d.quotes, d.stale),
    });
    if (!quoteAlive.current) return;
    applyQuotes(final.quotes, final.stale);
    if (isPending(final.job)) return notify(QUOTE_MESSAGES.pending);
    if (final.job) notify(jobMessage(final.job), isProblem(final.job));
  }
  async function refreshImported(tickers: string[]) {
    setImportRefreshError('');
    if (!tickers.length) return;
    try {
      notify('Import saved. Refreshing PSX prices…');
      const result = await refreshImportQuotes({
        start: () => quoteCall(tickers),
        poll: (since) => quoteCall(tickers, since ?? ''),
        cancelled: () => !quoteAlive.current,
        onPending: (d) => applyQuotes(d.quotes, d.stale),
      });
      if (quoteAlive.current) {
        applyQuotes(result.quotes, result.stale);
        notify('Import saved. PSX prices refreshed.');
      }
    } catch (e) {
      setImportRefreshError(
        e instanceof Error ? e.message : 'PSX prices could not be refreshed.',
      );
    }
  }
  async function refresh() {
    if (!p || quoteRunning.current) return;
    track('price_refresh_requested');
    quoteRunning.current = true;
    setBusy(true);
    try {
      notify(QUOTE_MESSAGES.pending);
      void pulseRef.current?.refresh();
      await followRefresh(
        p.companies.map((c) => c.ticker),
        true,
      );
    } catch (e) {
      notify(
        e instanceof Error && e.message ? e.message : QUOTE_MESSAGES.failed,
        true,
      );
    } finally {
      quoteRunning.current = false;
      setBusy(false);
    }
  }
  /** After a reload, picks up a refresh that is still queued or running instead of starting another. */
  async function resumeRefresh(tickers: string[]) {
    // Only a refresh this device started can still be waiting; every other load skips the extra request.
    if (quoteRunning.current || !tickers.length || !quoteJobRecentlyStarted()) return;
    try {
      const d = await quoteCall(tickers, '');
      if (!isPending(d.job)) return;
      quoteRunning.current = true;
      notify(QUOTE_MESSAGES.pending);
      await followRefresh(tickers, false);
    } catch {
      /* nothing to resume */
    } finally {
      quoteRunning.current = false;
    }
  }
  /** Asks for the payout history of companies never fetched, once per tab, then reloads so the sync can use it. */
  const payoutsAsked = useRef(new Set<string>());
  async function fetchFirstPayouts(tickers: string[]) {
    try {
      const fresh = tickers.filter((t) => !payoutsAsked.current.has(t));
      if (!fresh.length) return;
      const query = encodeURIComponent(fresh.join(','));
      const status = (await readJson(await fetch(`/api/dividends/refresh?tickers=${query}`))) as DividendRefreshResponse;
      const need = tickersNeedingFirstFetch(status);
      fresh.forEach((t) => payoutsAsked.current.add(t));
      if (!need.length) return;
      await fetch('/api/dividends/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: need }) });
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve, 20_000));
        const next = (await readJson(await fetch(`/api/dividends/refresh?tickers=${encodeURIComponent(need.join(','))}`))) as DividendRefreshResponse;
        if (next.overall !== 'queued' && next.overall !== 'running') {
          if (next.overall === 'completed' || next.overall === 'partial') await load();
          return;
        }
      }
    } catch {
      /* a background aid: the next open tries again */
    }
  }
  /** Asks once per tab for the verified face value of companies that have none, so a new company's payouts and yield resolve without waiting for the weekly job. */
  const faceValuesAsked = useRef(new Set<string>());
  async function fetchFirstFaceValues(tickers: string[]) {
    try {
      const fresh = tickers.filter((t) => !faceValuesAsked.current.has(t)).slice(0, 40);
      if (!fresh.length) return;
      const status = (await readJson(await fetch(`/api/face-values?tickers=${encodeURIComponent(fresh.join(','))}`))) as FaceValuesResponse;
      fresh.forEach((t) => faceValuesAsked.current.add(t));
      const need = tickersNeedingFaceValue(status);
      if (!need.length) return;
      await fetch('/api/face-values', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tickers: need }) });
    } catch {
      /* a background aid: the next open tries again */
    }
  }
  async function load() {
    setBusy(true);
    try {
      // Decrypts locally, then overlays the shared public caches (quotes, announcements, face values).
      const d = isAll
        ? await loadAccountView(vault!.session, webPublicData, true).then(
            (out) => ({
              portfolio: dashboardPortfolio(out.account),
              revision: out.revision,
              pendingCompanies: [],
              announcements: [],
              faceValues: {},
            }),
          )
        : await loadPortfolioView(vault!.session, webPublicData, target);
      setP(d.portfolio);
      setRevision(d.revision);
      setPendingCompanies(d.pendingCompanies ?? []);
      void resumeRefresh(d.portfolio.companies.map((c) => c.ticker));
      if (!isAll && !locked && !target?.name) {
        await recordAutoDividends(
          d.portfolio,
          d.revision,
          d.announcements ?? [],
          d.faceValues ?? {},
        );
        void fetchFirstPayouts(historicalTickers(d.portfolio));
        void fetchFirstFaceValues(historicalTickers(d.portfolio));
      }
    } catch (e) {
      // A lock mid-load is not an error to show: the unlock screen takes over.
      if (!(e instanceof VaultLockedError)) notify(String(e), true);
    } finally {
      setBusy(false);
    }
  }
  /**
   * Records cash dividends PSX announced for held companies (as expected, unconfirmed
   * dividends) and posts payout news, in one revisioned save. If the portfolio changed
   * meanwhile (409), it reloads the fresh copy and recomputes against that revision
   * instead of giving up, so a background save never silently loses the update.
   */
  async function recordAutoDividends(
    loaded: Portfolio,
    loadedRevision: number,
    announcements: PayoutAnnouncement[],
    faceValues: NonNullable<PortfolioResponse['faceValues']>,
  ) {
    const result = await syncAutoDividends(
      { portfolio: loaded, revision: loadedRevision },
      announcements,
      {
        save: async (next, revision) => {
          try {
            return {
              revision: await vault!.session.save(next, revision, target),
            };
          } catch (e) {
            if (e instanceof ConflictError) return { conflict: true };
            throw e;
          }
        },
        reload: async () => {
          try {
            const d = await loadPortfolioView(
              vault!.session,
              webPublicData,
              target,
            );
            return { portfolio: d.portfolio, revision: d.revision };
          } catch {
            return null;
          }
        },
      },
      { faceValues },
    );
    if (result.portfolio !== loaded) {
      setP(result.portfolio);
      setRevision(result.revision);
    }
    if (result.status === 'failed')
      notify('Could not record PSX dividends: ' + result.error, true);
    else if (result.status === 'saved' && result.update) {
      const { next, pending, voided } = result.update;
      if (voided.length)
        notify(
          `${voided.length} past expected dividend${voided.length === 1 ? '' : 's'} voided: expected dividends now start from ${next.dividendTrackingFrom}.`,
        );
      else if (result.update.history.length || result.update.settled.length)
        notify(
          `${result.update.history.length + result.update.settled.length} dividend${result.update.history.length + result.update.settled.length === 1 ? '' : 's'} added automatically with estimated payment dates. Review them in Notifications; undo in Settings > Sync dividends.`,
        );
      else if (pending.length)
        notify(
          `${pending.length} expected dividend${pending.length === 1 ? '' : 's'} added from PSX announcements: ${pending.map((d) => d.ticker).join(', ')}. They are marked received automatically after the estimated payment date; void one if the money never arrives.`,
        );
    }
  }
  /** Persists read/cleared state of the notification list. */
  function updateNotifications(
    change: (list: AppNotification[]) => AppNotification[],
  ) {
    attempt(async () => {
      if (isAll) {
        const changed = change(p!.notifications ?? []);
        const account = vault!.session.account;
        await vault!.session.saveAccount(
          {
            ...account,
            portfolios: account.portfolios.map((part) =>
              part.locked
                ? part
                : {
                    ...part,
                    portfolio: {
                      ...part.portfolio,
                      notifications: changed
                        .filter((n) => n.id.startsWith(part.id + '::'))
                        .map((n) => ({
                          ...n,
                          id: n.id.slice(part.id.length + 2),
                          title: n.title.replace(part.name + ' · ', ''),
                        })),
                    },
                  },
            ),
          },
          revision,
        );
        await load();
        return;
      }
      const next = clone(p!);
      next.notifications = change(next.notifications ?? []);
      await save(next, 'Notifications updated.');
    });
  }
  useEffect(() => {
    if (email) void load();
  }, [email]);
  useEffect(() => {
    if (tab !== 'settings' || usage) return;
    void fetch('/api/usage')
      .then(
        (r) =>
          r.json() as Promise<{
            inputTokens: number;
            outputTokens: number;
            costUsd: number;
          }>,
      )
      .then((d) => setUsage(d))
      .catch(() => {});
  }, [tab, usage]);
  useEffect(() => {
    if (tab === 'reports') tickOnboarding('insights');
  }, [tab, tickOnboarding]);
  async function save(
    next: Portfolio,
    success = 'Saved to your private portfolio.',
    options: {
      createCompanies?: string[];
      target?: import('@/lib/portfolio-account').PortfolioTarget;
      /** Reload the selected view after saving a different portfolio than the one on screen. */
      reload?: boolean;
    } = {},
  ) {
    if (!mounted.current)
      throw Error('This portfolio view was closed. Reopen it before saving.');
    if (busy) throw Error('Wait for the current operation to finish.');
    if (target?.name && !importActive.current)
      throw Error('Save the import first to create this portfolio.');
    const saveTarget = options.target ?? (isAll ? undefined : target);
    if (!saveTarget || saveTarget.id === ALL_PORTFOLIOS)
      throw Error('Choose a portfolio before saving.');
    const wasImport = importActive.current;
    validate(next);
    if (importActive.current && target) {
      const matches = importMatches(
        vault!.session.account,
        target.id,
        next,
        importHash.current,
      );
      if (
        matches.length &&
        !(await confirm({
          title: 'This import appears in another portfolio',
          description: `Matching records were found in ${matches.map((p) => p.name).join(', ')}. Importing here too will count them twice in All portfolios.`,
          confirmLabel: 'Import here anyway',
        }))
      )
        throw Error('Import cancelled. Nothing was saved.');
      if (importHash.current)
        next.brokerFileHashes = [
          ...new Set([...(next.brokerFileHashes ?? []), importHash.current]),
        ];
    }
    setBusy(true);
    try {
      // Validates, fills company details from the public directory, encrypts here and stores ciphertext only.
      const d = await savePortfolioView(
        vault!.session,
        webPublicData,
        next,
        revision,
        options.createCompanies,
        saveTarget,
      );
      // Show the name and sector filled in from the company directory.
      for (const detail of d.details ?? []) {
        const company = next.companies.find((c) => c.ticker === detail.ticker);
        if (company) {
          company.name = detail.name;
          company.sector = detail.sector;
        }
      }
      if (isAll || options.reload) await load();
      else setP(next);
      setRevision(d.revision);
      setPendingCompanies(d.pendingCompanies ?? []);
      if (importActive.current) {
        importActive.current = false;
        importHash.current = undefined;
        workspace?.onSaved();
      }
      if (wasImport) void refreshImported(next.companies.map((c) => c.ticker));
      for (const e of eventsForSave(p, next, wasImport ? importSourceOf(p, next) : undefined)) track(e.event, e.props);
      notify(
        d.pendingCompanies?.length
          ? `${success} Company details for ${d.pendingCompanies.join(', ')} are still being looked up; your transactions are saved and the details will fill in on a later load.`
          : success,
      );
    } catch (e) {
      if (wasImport && !(e instanceof VaultLockedError)) track('import_failed', { source: importSourceOf(p, next) });
      if (e instanceof ConflictError) {
        importActive.current = false;
        importHash.current = undefined;
        setAhlStatement(null);
        setFinqalabReview(null);
        setBrokerReview(null);
        setIpoReview(null);
        await load();
      }
      if (!(e instanceof VaultLockedError))
        notify(e instanceof Error ? e.message : String(e), true);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  function attempt(action: () => Promise<unknown>) {
    void action().catch((e) =>
      notify(e instanceof Error ? e.message : String(e), true),
    );
  }
  function unknownCostWarning(next: Portfolio) {
    const tickers = [
      ...new Set(
        taxSummary(next)
          .sales.filter((s) => s.costBasis === null)
          .map((s) => s.ticker),
      ),
    ];
    if (!tickers.length) return '';
    return ` Warning: ${tickers.length === 1 ? 'a sale has' : tickers.length + ' sales have'} unknown cost basis (${tickers.join(', ')}). Review the acquisition history before relying on tax figures.`;
  }
  useEffect(() => {
    hookGlobalErrors();
    hookWebVitals();
  }, []);
  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (tool: unknown, opts: unknown) => Promise<void> | void;
        };
      }
    ).modelContext;
    if (!context?.registerTool || !p || !webMcpEnabled()) return;
    const abort = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: 'read_psx_portfolio',
            description:
              'Read holdings, quote dates and monthly SIP plan. Does not place orders or modify records.',
            inputSchema: {
              type: 'object',
              properties: {
                month: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' },
              },
              required: ['month'],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: true, untrustedContentHint: true },
            execute: (input: unknown) => {
              const m = (input as { month: string })?.month;
              if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))
                throw Error('Invalid month');
              return {
                holdings: cachedHoldings(p),
                plan: plan(p, m, fees, allowOld),
              };
            },
          },
          { signal: abort.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => abort.abort();
  }, [p, fees, allowOld]);
  const workspaceBusy = workspace?.onBusy;
  useEffect(() => {
    workspaceBusy?.(
      busy ||
        readingImport ||
        !!ahlStatement ||
        !!finqalabReview ||
        !!brokerReview ||
        !!ipoReview ||
        !!trade ||
        !!company ||
        !!receipt ||
        targetsOpen ||
        !!quoteTicker,
    );
  }, [
    workspaceBusy,
    busy,
    readingImport,
    ahlStatement,
    finqalabReview,
    brokerReview,
    ipoReview,
    trade,
    company,
    receipt,
    targetsOpen,
    quoteTicker,
  ]);
  const metalRates = useMetalRates(
    tab === 'sip-tracker' ||
      tab === 'future' ||
      tab === 'zakat' ||
      !!(isAll
        ? p?.[DISPLAY_PARTS]?.some((part) =>
            part.portfolio.assets?.some((a) => a.kind === 'metal'),
          )
        : p?.assets?.some((a) => a.kind === 'metal')),
  );
  const fxData = useFxRates(
    tab === 'sip-tracker' ||
      tab === 'future' ||
      tab === 'zakat' ||
      !!(isAll
        ? p?.[DISPLAY_PARTS]?.some((part) =>
            part.portfolio.assets?.some((a) => a.kind === 'currency'),
          )
        : p?.assets?.some((a) => a.kind === 'currency')),
  );
  const fxHistory = useMemo(() => fxRowsWithHistory(fxData.data), [fxData.data]);
  const [holdingsTab, setHoldingsTab] = useState<HoldingsTab | null>(null);
  const [showAllHoldings, setShowAllHoldings] = useState(false);
  const [assetAdd, setAssetAdd] = useState<{
    kind: 'metal' | 'plan' | 'fund' | 'currency' | 'cash';
    n: number;
  }>({ kind: 'metal', n: 0 });
  useEffect(() => {
    const tab = ({ fund: 'funds', metal: 'metal', currency: 'currency', plan: 'plan', cash: 'cash' } as Record<string, HoldingsTab>)[assetAdd.kind ?? ''];
    if (tab && assetAdd.n > 0) setHoldingsTab(tab);
  }, [assetAdd]);
  // The Zakat page values the whole account (every portfolio) on past days, whichever portfolio is selected.
  const accountAssets = workspace?.account.portfolios.flatMap((x) => x.portfolio.assets ?? []) ?? [];
  const hasFund = accountAssets.some((a) => a.kind === 'fund');
  const hasPlanFund = accountAssets.some((a) => a.kind === 'plan' && !!a.subFund);
  const fundData = useFundCatalog(
    (tab === 'zakat' && hasFund) ||
      !!(isAll
      ? p?.[DISPLAY_PARTS]?.some((part) =>
          part.portfolio.assets?.some((a) => a.kind === 'fund'),
        )
      : p?.assets?.some((a) => a.kind === 'fund')) || holdingsTab === 'funds',
  );
  const planNavData = usePlanNavs(
    (tab === 'zakat' && hasPlanFund) ||
      (isAll
      ? (p?.[DISPLAY_PARTS]?.flatMap((part) => part.portfolio.assets ?? []) ??
        [])
      : (p?.assets ?? [])
    ).some((a) => a.kind === 'plan' && !!a.subFund),
  );
  const planNavs = planNavData.navs;
  const tracking = useTrackFunds(
    (isAll
      ? (p?.[DISPLAY_PARTS]?.flatMap((part) => part.portfolio.assets ?? []) ??
        [])
      : (p?.assets ?? [])
    ).flatMap((a) => (a.kind === 'fund' ? [a.mufapId] : [])),
    fundData.reload,
  );
  // A holding's page opened by its link (or refreshed) while the All view is selected: the link carries only the
  // holding's id, so open the one portfolio that owns it instead of showing "not in your portfolio".
  const pageAssetId =
    tab === 'currency'
      ? currencyFocus
      : tab === 'metal'
        ? metalFocus
        : tab === 'plan'
          ? planFocus
          : '';
  const chooseOwner = useEffectEvent((id: string) => {
    const path = window.location.pathname;
    workspace?.choose(id);
    // Choosing a portfolio sends the page to Holdings; the dashboard remounts from the URL, so put the holding's link back.
    window.history.replaceState(null, '', path);
  });
  useEffect(() => {
    if (!workspace?.isAll || !pageAssetId || pageAssetId.includes('@')) return;
    const owners = workspace.account.portfolios.filter((part) =>
      part.portfolio.assets?.some((a) => a.id === pageAssetId),
    );
    if (owners.length === 1) chooseOwner(owners[0].id);
  }, [workspace?.isAll, workspace?.account, pageAssetId]);
  // Monthly Picks is a general stock-picking tool: it always works on the companies and holdings of every
  // portfolio, whichever one is selected. Its saved inputs and runs live in the account's first portfolio.
  useEffect(() => {
    if (!email) return;
    track('app_opened');
  }, [email]);
  // Once per page load, after the account is unlocked: its size as buckets (lib/analytics-snapshot.ts).
  const snapshotAccount = workspace?.account;
  useEffect(() => {
    if (!email || !snapshotAccount || snapshotSent) return;
    snapshotSent = true;
    try {
      track('account_snapshot', accountSnapshot(snapshotAccount, today()));
    } catch { /* analytics must never get in the way */ }
  }, [email, snapshotAccount]);
  useEffect(() => {
    if (!email) return;
    const screen = companyTicker
      ? 'company'
      : tab === 'holdings'
        ? isAll
          ? 'overview'
          : 'holdings'
        : (SCREEN_OF_TAB[tab] ?? null);
    if (screen) track('screen_viewed', { screen });
  }, [email, tab, companyTicker, isAll]);
  const importOpen = ahlStatement ? 'ahl' : finqalabReview ? 'finqalab' : brokerReview ? 'broker' : ipoReview ? 'ipo' : null;
  useEffect(() => {
    if (importOpen) track('import_started', { source: importOpen });
  }, [importOpen]);
  const picksHome = workspace?.account.portfolios[0];
  const picksPortfolio = useMemo(() => {
    if (!workspace || !picksHome) return p;
    const combined = dashboardPortfolio(workspace.account, ALL_PORTFOLIOS);
    if (workspace.account.portfolios.length < 2) return p ?? combined;
    const quotes = { ...combined.quotes };
    for (const [ticker, quote] of Object.entries(p?.quotes ?? {}))
      if (!quotes[ticker] || quote.date >= quotes[ticker].date)
        quotes[ticker] = quote;
    return {
      ...combined,
      quotes,
      budgets: picksHome.portfolio.budgets,
      monthlyPicksShortlist: picksHome.portfolio.monthlyPicksShortlist,
      monthlyPicksFeePct: picksHome.portfolio.monthlyPicksFeePct,
      monthlyPicksList: picksHome.portfolio.monthlyPicksList,
      monthlyPicksRuns: picksHome.portfolio.monthlyPicksRuns,
    };
  }, [workspace, picksHome, p]);
  // The fee estimate is saved with the Monthly Picks inputs; until one is saved the default applies.
  const savedPicksFee = picksHome?.portfolio.monthlyPicksFeePct;
  useEffect(() => {
    if (savedPicksFee !== undefined) setFees(savedPicksFee);
  }, [savedPicksFee]);
  // What the SIP Blueprint still wants spent on stocks this month: the starting amount for Monthly Picks.
  const picksAmount = useMemo(
    () =>
      p?.sipBlueprint && workspace
        ? picksBudget(p.sipBlueprint, workspace.account.portfolios, today(), {
            metalRates: metalRates.rates,
            fundNavs: fundData.navs,
            planNavs,
            fxRates: fxData.data.rates,
          })
        : null,
    [p?.sipBlueprint, workspace, metalRates.rates, fundData.navs, planNavs, fxData.data.rates],
  );
  if (!p && email && !(failed && message))
    return <DashboardSkeleton />;
  // Signed-out visitors never reach the dashboard: DashboardRoute (a Server Component) renders the landing.
  if (!p && !email) return null;
  if (!p) return <LoadError message={message} busy={busy} onRetry={load} />;
  // The market pulse sends only these tickers to the server; names and saved quotes are merged back in locally.
  // The All view shows the index only; a single portfolio follows what it holds.
  const pulseWatch = {
    mode: (isAll ? 'index' : 'holdings') as 'index' | 'holdings',
    tickers: isAll
      ? []
      : cachedHoldings(p)
          .filter((h) => h.shares > 0)
          .sort((a, b) => (b.value ?? -1) - (a.value ?? -1))
          .map((h) => h.ticker)
          .slice(0, MAX_WATCH_TICKERS),
    names: Object.fromEntries(p.companies.map((c) => [c.ticker, c.name])),
    saved: p.quotes,
  };
  const destinationName =
    target?.name ??
    vault?.session.account?.portfolios.find((entry) => entry.id === target?.id)
      ?.name ??
    'My Portfolio';
  function restoreBackup(f: File) {
    attempt(async () => {
      // Either an encrypted package (asks for its password) or a readable ledger from an older version. Both are
      // decrypted/validated here and re-encrypted into the current vault; nothing readable is uploaded.
      try {
        const parsed = parseBackup(await f.text());
        if (parsed.type === 'encrypted')
          return setEncryptedRestore(parsed.backup);
        if (parsed.type === 'account')
          throw Error('Restore this collection from All portfolios.');
        await save(parsed.portfolio, 'Portfolio backup restored.');
      } finally {
        importActive.current = false;
      }
    });
  }
  const runCdc = async (raw: unknown) => {
    const { importCdcDividends } = await import('./import-parsers');
    const result = importCdcDividends(raw, p.companies, p.dividends ?? []);
    if (!result.imported) {
      if (result.skippedDuplicate)
        void refreshImported(p.companies.map((c) => c.ticker));
      notify(
        `No dividends imported. Skipped: ${result.skippedNotPaid} not paid, ${result.skippedDuplicate} duplicate, ${result.skippedUnknownTicker} unknown ticker, ${result.skippedInvalid} invalid.`,
        true,
      );
      return;
    }
    const next = clone(p);
    const { voided: replaced, ambiguous } = supersedeAutoWithImports(
      next,
      next.dividends ?? [],
      result.dividends,
    );
    if (ambiguous.length)
      throw Error(
        `Nothing was imported: ${ambiguous.map((d) => `${d.ticker} ${d.date}`).join(', ')} could belong to more than one expected PSX dividend. Void the expected record that does not apply (Activity), then import again.`,
      );
    const superseded = replaced.length;
    const at = new Date().toISOString();
    addNotifications(next, [
      ...dividendNotifications(result.dividends, at),
      ...replaced.map(
        (d): AppNotification => ({
          id: `replaced:${d.id}`,
          at,
          kind: 'dividend-replaced',
          ticker: d.ticker,
          title: `${d.ticker} PSX estimate replaced`,
          body: `The PSX-announced dividend for ${d.date} was replaced by the actual CDC payment.`,
          read: false,
        }),
      ),
    ]);
    next.dividends = [...(next.dividends ?? []), ...result.dividends];
    if (
      !(await confirm({
        title: 'Review CDC import',
        description: `${result.imported} paid dividends will be added to ${destinationName}; ${superseded} PSX estimates will be replaced.`,
        confirmLabel: 'Import dividends',
      }))
    )
      return;
    await save(
      next,
      `${result.imported} dividend${result.imported === 1 ? '' : 's'} imported${superseded ? `, replacing ${superseded} PSX auto record${superseded === 1 ? '' : 's'}` : ''}. Skipped: ${result.skippedNotPaid} not paid, ${result.skippedDuplicate} duplicate, ${result.skippedUnknownTicker} unknown ticker, ${result.skippedInvalid} invalid.`,
    );
  };
  const runFinqalab = async (text: string, fileName: string) => {
    // Read locally, then review: nothing is saved until the preview is confirmed.
    const { parseFinqalabReport } = await import('./import-parsers');
    setFinqalabReview({ rows: parseFinqalabReport(text), fileName });
  };
  const runAhlJson = async (raw: unknown) => {
    const { parseAhlHistory, importAhlTrades } = await import('./import-parsers');
    const rows = parseAhlHistory(raw);
    const result = importAhlTrades(p, rows);
    if (!result.imported) {
      if (result.skippedDuplicate || result.skippedManualMatch)
        void refreshImported(p.companies.map((c) => c.ticker));
      notify(
        `No AHL trades imported. Skipped: ${result.skippedDuplicate} already imported, ${result.skippedManualMatch} matching manual entries.`,
        true,
      );
      return;
    }
    const next = clone(p);
    next.companies = result.companies;
    for (const trade of next.trades) {
      if (result.voidedTradeIds.includes(trade.id)) trade.voided = true;
    }
    next.trades = [...next.trades, ...result.trades];
    if (
      !(await confirm({
        title: 'Review AHL import',
        description: `${result.imported} trades and ${result.addedCompanies} companies will be added to ${destinationName}. ${result.skippedDuplicate} duplicates will be skipped.`,
        confirmLabel: 'Import trades',
      }))
    )
      return;
    await save(
      next,
      `${result.imported} AHL trade${result.imported === 1 ? '' : 's'} imported. Skipped: ${result.skippedDuplicate} already imported, ${result.skippedManualMatch} matching manual entries.${result.voidedTradeIds.length ? ` Reconciled ${result.voidedTradeIds.length} duplicate opening balance${result.voidedTradeIds.length === 1 ? '' : 's'}.` : ''}${result.addedCompanies ? ` Added ${result.addedCompanies} unapproved compan${result.addedCompanies === 1 ? 'y' : 'ies'}.` : ''}${unknownCostWarning(next)}`,
    );
  };
  /** One entry point for every import file: works out what it is, then opens that import's review. */
  const importFile = (f: File, expected?: ImportKind) =>
    workspace
      ? workspace.requestImport(f, expected)
      : processImportFile(f, expected);
  function processImportFile(f: File, expected?: ImportKind) {
    if (!p) return;
    attempt(async () => {
      setReadingImport(true);
      let reviewing = false;
      try {
        const parsers = await import('./import-parsers');
        const bytes = await f.arrayBuffer();
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
          (b) => b.toString(16).padStart(2, '0'),
        ).join('');
        if (!mounted.current) return;
        importHash.current = hash;
        importActive.current = true;
        if (p.brokerFileHashes?.includes(hash)) {
          notify('This statement was already imported. Refreshing PSX prices…');
          void refreshImported(p.companies.map((c) => c.ticker));
          return;
        }
        let kind: ImportKind | null;
        let pdf: { text: string; pages: number } | null = null;
        let raw: unknown;
        let table: BrokerTable | null = null;
        let unknownText = '';
        if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
          // Read locally, then review: nothing is saved until the preview is confirmed.
          pdf = await extractPdfText(new Uint8Array(bytes));
          kind = parsers.detectPdfImport(pdf.text);
          unknownText = pdf.text;
        } else if (/\.(csv|xlsx)$/i.test(f.name)) {
          table = await parsers.readBrokerTable(f);
          kind = null;
          unknownText = table.text;
          const saved = (p.brokerFormats ?? []).find(
            (format) =>
              format.signature === table!.signature &&
              new RegExp(
                format.broker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
                'i',
              ).test(`${f.name} ${table!.text.slice(0, 500)}`),
          );
          if (saved) {
            try {
              reviewing = true;
              setBrokerReview({
                statement: parsers.parseSavedFormat(table, saved),
                fileName: f.name,
                format: null,
                hash,
                method: 'saved',
              });
              return;
            } catch {
              /* A changed layout needs fresh extraction and review. */
            }
          }
        } else {
          try {
            raw = JSON.parse(await f.text());
            kind = parsers.detectJsonImport(raw);
            unknownText = JSON.stringify(raw);
          } catch {
            throw Error(UNSUPPORTED_FILE);
          }
        }
        if (!kind && pdf && !expected && parsers.detectPsxConfirmation(pdf.text)) {
          // Youngs Capital, Syed Faraz Equities and other brokers on the same PSX confirmation template.
          reviewing = true;
          setBrokerReview({
            statement: parsers.validateBrokerStatement(parsers.parsePsxConfirmation(pdf.text)),
            fileName: f.name,
            format: null,
            hash,
            method: 'local',
          });
          return;
        }
        if (!kind && pdf && !expected && parsers.detectPsxLedger(pdf.text)) {
          reviewing = true;
          setBrokerReview({
            statement: parsers.validateBrokerStatement(parsers.parsePsxLedger(pdf.text)),
            fileName: f.name,
            format: null,
            hash,
            method: 'local',
          });
          return;
        }
        if (!kind && pdf && !expected && parsers.detectJsGlobalLedger(pdf.text)) {
          reviewing = true;
          setBrokerReview({
            statement: parsers.validateBrokerStatement(parsers.parseJsGlobalLedger(pdf.text)),
            fileName: f.name,
            format: null,
            hash,
            method: 'local',
          });
          return;
        }
        if (!kind) {
          if (expected) throw Error(UNSUPPORTED_FILE);
          if (pdf && unknownText.trim())
            // AI reading of PDFs is paused: only recognized brokers are parsed.
            throw Error(
              'We don’t recognize this broker’s statement yet. We’re working on adding your broker to Sipwise.',
            );
          if (!unknownText.trim())
            throw Error(
              'No readable text was found. Scanned statements are not supported yet.',
            );
          const ok = await confirm({
            title: 'Read this statement with AI?',
            description:
              'Statement text will be sent to the app’s configured AI provider for extraction. It may contain personal details. Your saved portfolio stays on this device, and nothing is added until you review the result.',
            confirmLabel: 'Read statement',
          });
          if (!ok) return;
          const response = await fetch('/api/broker-import/extract', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: parsers.redactBrokerText(unknownText) }),
            credentials: 'same-origin',
          });
          const data = (await response.json()) as {
            statement?: unknown;
            error?: string;
          };
          if (!response.ok)
            throw Error(data.error ?? 'Statement extraction failed.');
          const statement = parsers.validateBrokerStatement(data.statement);
          reviewing = true;
          setBrokerReview({
            statement,
            fileName: f.name,
            format: table ? parsers.formatFromReviewed(table, statement) : null,
            hash,
            method: 'ai',
          });
          return;
        }
        if (!isAdmin && (kind === 'cdc' || kind === 'ipo'))
          throw Error(
            'IPO and dividend imports are available to super admins only.',
          );
        if (expected && kind !== expected)
          throw Error(
            `That looks like a ${IMPORT_LABEL[kind]} file, not ${IMPORT_LABEL[expected]}. Use the matching card, or the drop box, which picks the right import itself.`,
          );
        if (kind === 'finqalab') {
          reviewing = true;
          await runFinqalab(pdf!.text, f.name);
        } else if (kind === 'ahl' && pdf) {
          reviewing = true;
          setAhlStatement({
            statement: await parsers.parseAhlLedgerText(pdf.text, pdf.pages),
            fileName: f.name,
          });
        } else if (kind === 'ahl') await runAhlJson(raw);
        else if (kind === 'cdc') await runCdc(raw);
        else {
          reviewing = true;
          setIpoReview({ items: parsers.parseIpoList(raw), fileName: f.name });
        }
      } finally {
        if (!reviewing) {
          importActive.current = false;
          importHash.current = undefined;
        }
        setReadingImport(false);
      }
    });
  }
  const exportEncryptedBackup = () =>
    attempt(async () => {
      const pkg = await vault!.session.backupPackage();
      track('backup_exported');
      tickOnboarding('backup');
      download(
        `sipwise-backup-${today()}.encrypted.json`,
        JSON.stringify(pkg, null, 2),
      );
      notify(
        'Encrypted backup downloaded. It opens only with your vault password or recovery key.',
      );
    });
  const exportBackup = () =>
    void confirm({
      title: 'Export a readable file?',
      description:
        'This file is NOT encrypted. Anyone who gets it can read every holding and trade in it. Choose the encrypted backup if you only need a safe copy.',
      confirmLabel: 'Export readable file',
    }).then((ok) => {
      if (ok) exportReadable();
    });
  const exportReadable = () =>
    download(
      `psx-portfolio-${today()}.json`,
      JSON.stringify(
        isAll
          ? {
              kind: 'sipwise-portfolio-account-backup',
              schemaVersion: 1,
              account: vault!.session.account,
            }
          : {
              schemaVersion: 1,
              kind: 'psx-portfolio-ledger',
              exportedAt: new Date().toISOString(),
              portfolio: p,
            },
        null,
        2,
      ),
    );
  const saveResearchSettings = (patch: Partial<ResearchSettings>) =>
    attempt(() =>
      save(
        {
          ...p,
          researchSettings: {
            ...(p.researchSettings ?? DEFAULT_RESEARCH_SETTINGS),
            ...patch,
          },
        },
        'AI model settings saved.',
      ),
    );
  /** From Insights: open Monthly Picks leaving the heavy holdings out of this month's shortlist (memory only, never saved or sent). */
  const balanceInPicks = (avoid: string[]) => {
    setPicksHint({ avoid });
    setTab('sip');
  };
  /** Optional monthly spending, written into every portfolio like the tax status. Stays inside the encrypted account. */
  const saveMonthlyExpenses = (amount: number | null) =>
    attempt(async () => {
      await vault!.session.saveAccount(
        setAccountMonthlyExpenses(vault!.session.account, amount),
        revision,
        { replaceAll: true },
      );
      await load();
      notify(amount === null ? 'Monthly expenses cleared.' : 'Monthly expenses saved.');
    });
  /** SIP Blueprint: one setting for the whole account, written into every portfolio like the tax status. Rejects so the page can show why. */
  const saveSipBlueprint = async (next: SipBlueprint, message: string) => {
    await vault!.session.saveAccount(
      setAccountSipBlueprint(vault!.session.account, next),
      revision,
      { replaceAll: true },
    );
    await load();
    notify(message);
  };
  /** Zakat: one book for the whole account, written into every portfolio like the tax status. An empty message saves quietly. */
  const saveZakat = async (next: ZakatBook | null, message: string) => {
    await vault!.session.saveAccount(
      setAccountZakat(vault!.session.account, next),
      revision,
      { replaceAll: true },
    );
    await load();
    if (message) notify(message);
  };
  /** SIP Blueprint: add a purchase to one portfolio and save the ticked step in the same encrypted write. */
  const logSipEntry = async (entry: QuickEntry, next: SipBlueprint) => {
    const account = vault!.session.account;
    const open = account.portfolios.filter((part) => !part.locked);
    const chosen =
      open.find((part) => part.id === workspace?.selected) ?? open[0];
    if (!chosen) throw Error('Every portfolio is locked, so nothing can be added.');
    const logged = withQuickEntry(chosen.portfolio, entry);
    validate(logged);
    const written = {
      ...account,
      portfolios: account.portfolios.map((part) =>
        part.id === chosen.id ? { ...part, portfolio: logged } : part,
      ),
    };
    await vault!.session.saveAccount(
      setAccountSipBlueprint(written, next),
      revision,
      { replaceAll: true },
    );
    await load();
    notify(`Purchase added to ${chosen.name} and step ticked.`);
  };
  /** One tax status for the whole account: written into every portfolio, whichever view is open. */
  const saveFilerStatus = (filerStatus: 'filer' | 'non-filer') =>
    attempt(async () => {
      await vault!.session.saveAccount(
        setAccountFilerStatus(vault!.session.account, filerStatus),
        revision,
        { replaceAll: true },
      );
      await load();
      notify('Tax status saved for all portfolios.');
    });
  const hs = cachedHoldings(p)
      .slice()
      .sort((a, b) => (b.value ?? -1) - (a.value ?? -1)),
    held = hs.filter((h) => h.shares > 0),
    {
      value,
      cost,
      gain,
      missingPrice: missing,
      unknownCost: unknown,
    } = portfolioSummary(hs);
  const overviewParts = isAll ? p[DISPLAY_PARTS] : undefined;
  const allAssets = isAll
    ? (overviewParts ?? []).flatMap((part) =>
        (part.portfolio.assets ?? []).map((asset) => ({
          asset,
          portfolioId: part.id,
          portfolioName: part.name,
        })),
      )
    : (p.assets ?? []).map((asset) => ({
        asset,
        portfolioId: undefined,
        portfolioName: undefined,
      }));
  const ownedMetals: OwnedMetal[] = allAssets.flatMap((o) =>
    o.asset.kind === 'metal' ? [{ ...o, asset: o.asset }] : [],
  );
  const ownedCurrencies: OwnedCurrency[] = allAssets.flatMap((o) =>
    o.asset.kind === 'currency' ? [{ ...o, asset: o.asset }] : [],
  );
  const ownedCash: OwnedCash[] = allAssets.flatMap((o) =>
    o.asset.kind === 'cash' ? [{ ...o, asset: o.asset }] : [],
  );
  const ownedPlans: OwnedPlan[] = allAssets.flatMap((o) =>
    o.asset.kind === 'plan' ? [{ ...o, asset: o.asset }] : [],
  );
  const ownedFunds: OwnedFund[] = allAssets.flatMap((o) =>
    o.asset.kind === 'fund' ? [{ ...o, asset: o.asset }] : [],
  );
  const hasAssets = allAssets.length > 0;
  const searchItems: SearchItem[] = [
    ...p.companies.map((c) => ({ kind: 'company' as const, key: c.ticker, label: c.name || c.ticker, sub: [c.ticker, c.sector].filter(Boolean).join(' · '), owned: true })),
    ...ownedFunds.map((o) => ({ kind: 'fund' as const, key: ownedKey(o), label: o.asset.name, sub: [o.asset.amc, o.asset.category, o.portfolioName].filter(Boolean).join(' · '), haystack: o.asset.fundName, owned: true })),
    ...ownedMetals.map((o) => ({ kind: 'metal' as const, key: ownedKey(o), label: o.asset.name, sub: [o.asset.metal === 'silver' ? 'Silver' : 'Gold', o.portfolioName].filter(Boolean).join(' · '), haystack: `${o.asset.metal} gold silver`, owned: true })),
    ...ownedCurrencies.map((o) => ({ kind: 'currency' as const, key: ownedKey(o), label: o.asset.name, sub: [o.asset.currency, o.portfolioName].filter(Boolean).join(' · '), haystack: o.asset.currency, owned: true })),
    ...ownedPlans.map((o) => ({ kind: 'plan' as const, key: ownedKey(o), label: o.asset.name, sub: ['Savings plan', o.portfolioName].filter(Boolean).join(' · '), owned: true })),
  ];
  // Monthly Picks is stock-only, so the tab shows once any portfolio holds a stock.
  const hasStocks = workspace
    ? workspace.account.portfolios.some((part) => part.portfolio.companies.length > 0)
    : p.companies.length > 0;
  const newBuys = round(
    p.trades
      .filter((t) => t.kind === 'buy' && !t.voided)
      .reduce((a, t) => a + t.shares * t.price! + t.fees, 0),
  );
  const soldOut = hs.filter(
      (h) =>
        h.shares === 0 &&
        p.trades.some(
          (t) => t.ticker === h.ticker && t.kind === 'buy' && !t.voided,
        ),
    ),
    sectorsInUse = Array.from(
      new Set(hs.map((h) => h.sector).filter((s): s is string => !!s)),
    ),
    rowsBase = showSoldOut ? held.concat(soldOut) : held,
    rowsBySector = !sectorFilter
      ? rowsBase
      : sectorFilter === SHORTLISTED
        ? rowsBase.filter((h) => h.target > 0)
        : rowsBase.filter((h) => h.sector === sectorFilter),
    rowsFiltered = rowsBySector,
    holdingsSortAccessor: Record<
      HoldingsSortKey,
      (h: (typeof hs)[number]) => number | string
    > = {
      name: (h) => h.name || h.ticker,
      shares: (h) => h.shares,
      average: (h) => h.average ?? -Infinity,
      price: (h) => h.quote?.price ?? -Infinity,
      value: (h) => h.value ?? -Infinity,
      gain: (h) => h.gain ?? -Infinity,
      weight: (h) => (value > 0 ? (h.value ?? 0) / value : -Infinity),
    },
    displayedHoldings = holdingsSort
      ? rowsFiltered.slice().sort((a, b) => {
          const acc = holdingsSortAccessor[holdingsSort.key],
            av = acc(a),
            bv = acc(b),
            cmp =
              typeof av === 'string'
                ? av.localeCompare(bv as string)
                : (av as number) - (bv as number);
          return holdingsSort.dir === 'asc' ? cmp : -cmp;
        })
      : rowsFiltered;
  const shownHoldings = showAllHoldings
    ? displayedHoldings
    : displayedHoldings.slice(0, HOLDINGS_PREVIEW);
  const tabNow: HoldingsTab =
    holdingsTab ??
    (held.length
      ? 'stocks'
      : ownedFunds.length
        ? 'funds'
        : ownedMetals.length
          ? 'metal'
          : ownedCurrencies.length
            ? 'currency'
            : ownedPlans.length
              ? 'plan'
              : ownedCash.length
                ? 'cash'
                : 'stocks');
  function toggleHoldingsSort(key: HoldingsSortKey) {
    setHoldingsSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'desc' },
    );
  }
  const gainPct = (h: (typeof hs)[number]) =>
    h.gain !== null && h.cost !== null && h.cost > 0
      ? (h.gain / h.cost) * 100
      : null;
  const gainText = (h: (typeof hs)[number]) => {
    const pct = gainPct(h);
    return pct === null
      ? ''
      : `${pct >= 0 ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`;
  };
  const gainClass = (h: (typeof hs)[number]) =>
    h.gain === null ? undefined : h.gain >= 0 ? 'pos-text' : 'neg-text';
  const openQuoteEntry = (h: (typeof hs)[number]) => {
    setQuoteTicker(h.ticker);
    setQuotePrice(h.quote?.price.toString() ?? '');
    setQuoteDate(h.quote?.date ?? today());
  };
  const metalSection = (
            <GoldSilverSection
              addRequest={assetAdd.kind === 'metal' ? assetAdd.n : 0}
              owned={ownedMetals}
              rates={metalRates.rates}
              ratesError={metalRates.error}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(assets, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'metal'),
                      ...assets,
                    ],
                  },
                  message,
                )
              }
              onOpenAsset={(key) =>
                openOwnedAsset(
                  'metal',
                  key,
                  ownedMetals.find((o) => ownedKey(o) === key),
                )
              }
            />
  );
  const cashSection = (
    <CashAccountsSection
      addRequest={assetAdd.kind === 'cash' ? assetAdd.n : 0}
      owned={ownedCash}
      canEdit={!isAll && !locked}
      busy={busy}
      onChange={(assets, message) =>
        save(
          {
            ...clone(p),
            assets: [...(p.assets ?? []).filter((a) => a.kind !== 'cash'), ...assets],
          },
          message,
        )
      }
    />
  );
  const currencySection = (
            <ForeignCurrencySection
              addRequest={assetAdd.kind === 'currency' ? assetAdd.n : 0}
              onOpenAsset={(key) =>
                openOwnedAsset(
                  'currency',
                  key,
                  ownedCurrencies.find((o) => ownedKey(o) === key),
                )
              }
              owned={ownedCurrencies}
              fx={fxData.data}
              fxError={fxData.error}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(assets, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'currency'),
                      ...assets,
                    ],
                  },
                  message,
                )
              }
            />
  );
  const plansSection = (
            <SavingsPlansSection
              addRequest={assetAdd.kind === 'plan' ? assetAdd.n : 0}
              owned={ownedPlans}
              planNavs={planNavs}
              planNavsError={planNavData.loaded ? planNavData.error : ''}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(plans, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'plan'),
                      ...plans,
                    ],
                  },
                  message,
                )
              }
              onOpenAsset={(key) =>
                openOwnedAsset(
                  'plan',
                  key,
                  ownedPlans.find((o) => ownedKey(o) === key),
                )
              }
            />
  );
  const fundsSection = (
            <MutualFundsSection
              addRequest={assetAdd.kind === 'fund' ? assetAdd.n : 0}
              owned={ownedFunds}
              catalog={fundData.funds}
              navs={fundData.navs}
              catalogError={fundData.error || tracking.error}
              onRetryPrice={tracking.retry}
              retrying={tracking.retrying}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(funds, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'fund'),
                      ...funds,
                    ],
                  },
                  message,
                )
              }
              onOpenFund={openFund}
            />
  );
  const holdingActions = (h: (typeof hs)[number]) => (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="secondary compact icon-btn"
        aria-label={`Actions for ${h.ticker}`}
      >
        <MoreHorizontal size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => openCompany(h.ticker)}>
          View company
        </DropdownMenuItem>
        {h.shares > 0 && (
          <DropdownMenuItem
            onClick={() => openTx('sell', h.ticker, h.quote?.price ?? null)}
          >
            Sell
          </DropdownMenuItem>
        )}
        {h.shares > 0 && (
          <DropdownMenuItem onClick={() => openTx('dividend', h.ticker)}>
            Dividend
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => {
            if (isAll) {
              setNamedAction(true);
              return;
            }
            if (locked) return;
            setCreatingCompany(false);
            setCompany({
              ...p.companies.find((c) => c.ticker === h.ticker)!,
            });
          }}
        >
          Edit
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  function sortIndicator(key: HoldingsSortKey) {
    if (!holdingsSort || holdingsSort.key !== key) return null;
    return holdingsSort.dir === 'asc' ? ' ▲' : ' ▼';
  }
  const allNotifications = p.notifications ?? [];
  const notifications = allNotifications.filter((n) => !n.clearedAt);
  const unreadCount = notifications.filter((n) => !n.read).length;
  const chromeless =
    tab === 'settings' ||
    tab === 'company' ||
    tab === 'fund' ||
    tab === 'metal' ||
    tab === 'currency' ||
    tab === 'plan' ||
    tab === 'notifications';
  // A new account with nothing in it has no pages to open yet: the sidebar keeps only pin, Settings and the profile.
  // An empty portfolio beside others keeps the full sidebar, so the others stay one click away.
  const emptyStart = p.companies.length === 0 && !hasAssets && (workspace?.account.portfolios.length ?? 0) <= 1;
  const onbItems = checklistItems(onb.state, {
    hasHolding: p.companies.length > 0 || hasAssets,
    hasSipBudget: (p.sipBlueprint?.budget ?? 0) > 0,
  });
  const pageTip = (id: TipId) =>
    tourSource || !tipVisible(onb.state, id) ? null : <PageTip key={id} id={id} onDismiss={() => onb.dismissTip(id)} />;
  const onbActions = {
    busy,
    onGo: (id: ChecklistId) => {
      if (id === 'first_holding') pickAsset('stock');
      else if (id === 'backup') {
        setSettingsEntry((e) => ({ n: e.n + 1, section: 'data' }));
        setTab('settings');
      } else if (id === 'sip_budget') setTab('sip-tracker');
      else if (id === 'insights') setTab('reports');
    },
    onTax: (status: 'filer' | 'non-filer') => {
      saveFilerStatus(status);
      onb.tick('tax');
    },
    onHide: onb.hide,
  };
  const taxedDividends = cachedTaxSummary(p).dividends;
  const ledgerEntries = (ticker: string | undefined) =>
    [
      ...buildAssetEntries(ticker ? [] : allAssets, () => setTab('holdings')),
      ...buildEntries({
        trades: p.trades.filter((t) => !ticker || t.ticker === ticker),
        dividends: (p.dividends ?? []).filter(
          (d) => !ticker || d.ticker === ticker,
        ),
        splits: (p.stockSplits ?? []).filter(
          (x) => !ticker || x.ticker === ticker,
        ),
        taxed: taxedDividends,
        onCorrectTrade: correctTrade,
        onCorrectDividend: correctDividend,
        onCorrectSplit: correctStockSplit,
        onConfirmDividend: openReceipt,
      }),
    ].sort(
      (a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key),
    );
  const companySummary = (ticker: string) => {
    const h = hs.find((x) => x.ticker === ticker);
    const div = taxedDividends.filter(
      (d) => d.ticker === ticker && d.status === 'received',
    );
    const dividendGross = round(div.reduce((a, d) => a + d.grossAmount, 0));
    const dividendNet = div.some((d) => d.netAmount === null)
      ? null
      : round(div.reduce((a, d) => a + (d.netAmount ?? 0), 0));
    return {
      cost: h?.cost ?? null,
      value: h?.value ?? null,
      gain: h?.gain ?? null,
      gainPercent:
        h?.gain !== null && h?.gain !== undefined && h.cost
          ? round((h.gain / h.cost) * 100)
          : null,
      dividendGross,
      dividendNet,
    };
  };
  function openCompany(ticker: string) {
    setCompanyTicker(ticker);
    const path = '/company/' + encodeURIComponent(ticker);
    setTabState('company');
    if (window.location.pathname !== path)
      window.history.pushState(null, '', path);
    window.scrollTo({ top: 0 });
  }
  function openSearchResult(item: SearchItem) {
    if (item.kind === 'company') return openCompany(item.key);
    if (item.kind === 'fund') return openFund(item.key);
    const owned = item.kind === 'metal' ? ownedMetals : item.kind === 'currency' ? ownedCurrencies : ownedPlans;
    openOwnedAsset(item.kind, item.key, owned.find((o) => ownedKey(o) === item.key));
  }
  function openFund(key: string) {
    // From the All view a fund opens inside its own portfolio, where it can be edited.
    const owner = ownedFunds.find((o) => ownedKey(o) === key) as
      | (OwnedFund & { portfolioId?: string })
      | undefined;
    if (isAll && owner?.portfolioId) {
      workspace?.choose(owner.portfolioId);
      key = owner.asset.id;
    }
    setFundFocus(key);
    const path = '/funds/' + encodeURIComponent(key);
    setTabState('fund');
    if (window.location.pathname !== path)
      window.history.pushState(null, '', path);
    window.scrollTo({ top: 0 });
  }
  /** Opens a gold holding or savings plan's own page; from the All view, inside the portfolio that owns it. */
  function openOwnedAsset(
    kind: 'metal' | 'plan' | 'currency',
    key: string,
    owner: { portfolioId?: string; asset: { id: string } } | undefined,
  ) {
    if (isAll && owner?.portfolioId) {
      workspace?.choose(owner.portfolioId);
      key = owner.asset.id;
    }
    if (kind === 'metal') setMetalFocus(key);
    else if (kind === 'currency') setCurrencyFocus(key);
    else setPlanFocus(key);
    const path = `/${ASSET_PATHS[kind]}/${encodeURIComponent(key)}`;
    setTabState(kind);
    if (window.location.pathname !== path)
      window.history.pushState(null, '', path);
    window.scrollTo({ top: 0 });
  }
  /** Moves a gold or plan page that was opened on the All view into its own portfolio so it can be edited. */
  function switchToOwner(
    kind: 'metal' | 'plan' | 'currency',
    owner: { portfolioId?: string; asset: { id: string } } | undefined,
  ) {
    if (!owner?.portfolioId) return;
    workspace?.choose(owner.portfolioId);
    if (kind === 'metal') setMetalFocus(owner.asset.id);
    else if (kind === 'currency') setCurrencyFocus(owner.asset.id);
    else setPlanFocus(owner.asset.id);
    window.history.replaceState(
      null,
      '',
      `/${ASSET_PATHS[kind]}/${encodeURIComponent(owner.asset.id)}`,
    );
  }
  function pickAsset(kind: AssetPick) {
    if (kind === 'stock') openTx('buy');
    else setAssetAdd((s) => ({ kind, n: s.n + 1 }));
  }
  /** Opens the one Add transaction dialog, preset to a type and (optionally) a company. */
  function openTx(type: TxType, ticker = '', price: number | null = null) {
    if (locked) {
      notify(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
        true,
      );
      return;
    }
    txDialog.current = 'add_entry';
    track('dialog_opened', { dialog: 'add_entry' });
    setTxDestination(isAll ? '' : (target?.id ?? ''));
    setEditing(null);
    setEditingDividend(null);
    setEditingStockSplit(null);
    setTxType(type);
    setTxHint(null);
    setTxSector('');
    setTrade(
      blankTrade(
        ticker,
        type === 'sell' || type === 'opening' ? type : 'buy',
        price,
      ),
    );
    setDividend(blankDividend(ticker));
    setStockSplit(blankStockSplit(ticker));
  }
  /** Closes the transaction dialog; `cancel` when the person dismissed it without saving. */
  function closeTx(outcome: 'done' | 'cancel' = 'done') {
    if (txDialog.current) track('dialog_closed', { dialog: txDialog.current, outcome });
    txDialog.current = null;
    setTrade(null);
    setDividend(null);
    setStockSplit(null);
    setEditing(null);
    setEditingDividend(null);
    setEditingStockSplit(null);
  }
  /** Keeps the fields every type shares (company, date, note) in step across the forms. */
  function patchTx(patch: { ticker?: string; date?: string; note?: string }) {
    setTrade((x) => x && { ...x, ...patch });
    setDividend((x) => x && { ...x, ...patch });
    setStockSplit((x) => x && { ...x, ...patch });
  }
  function switchTx(next: TxType) {
    if (!p) return;
    setTxType(next);
    if (next === 'buy' || next === 'sell' || next === 'opening') {
      setTrade(
        (t) =>
          t && {
            ...t,
            kind: next,
            month: next === 'buy' ? today().slice(0, 7) : '',
            price:
              next === 'sell'
                ? (t.price ?? p.quotes[t.ticker]?.price ?? null)
                : t.price,
          },
      );
    }
    if (
      next !== 'buy' &&
      next !== 'opening' &&
      !p.companies.some((c) => c.ticker === trade?.ticker)
    )
      patchTx({ ticker: '' });
  }
  function correctTrade(t: Trade) {
    if (isAll) {
      const owner = p![DISPLAY_PARTS]?.find((part) =>
        t.id.startsWith(part.id + '::'),
      );
      if (
        !owner ||
        workspace?.account.portfolios.find((part) => part.id === owner.id)
          ?.locked
      ) {
        notify(
          'This portfolio is locked. Unlock it in Settings → Portfolios.',
          true,
        );
        return;
      }
      const original = owner.portfolio.trades?.find(
        (row) => owner.id + '::' + row.id === t.id,
      );
      if (!original) return;
      setTxDestination(owner.id);
      t = original;
    } else if (locked) {
      notify(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
        true,
      );
      return;
    }
    if (t.kind === 'adjustment') {
      void confirm({
        title: 'Void this holding adjustment?',
        description:
          'The original adjustment stays in the audit history. Re-import the corrected statement to add a replacement.',
        confirmLabel: 'Void',
        destructive: true,
      }).then((ok) => {
        if (!ok) return;
        attempt(async () => {
          const owner = isAll
            ? p![DISPLAY_PARTS]?.find((part) =>
                part.portfolio.trades.some((row) => row === t),
              )
            : undefined;
          const next = clone(owner?.portfolio ?? p!);
          const entry = next.trades.find((x) => x.id === t.id);
          if (entry) entry.voided = true;
          await save(
            next,
            'Holding adjustment voided.',
            owner ? { target: { id: owner.id } } : {},
          );
        });
      });
      return;
    }
    txDialog.current = 'trade';
    track('dialog_opened', { dialog: 'trade' });
    setEditing(t.id);
    setTxType(t.kind);
    setTrade({ ...t });
  }
  function correctDividend(d: Dividend) {
    if (isAll) {
      const owner = p![DISPLAY_PARTS]?.find((part) =>
        d.id.startsWith(part.id + '::'),
      );
      if (
        !owner ||
        workspace?.account.portfolios.find((part) => part.id === owner.id)
          ?.locked
      ) {
        notify(
          'This portfolio is locked. Unlock it in Settings → Portfolios.',
          true,
        );
        return;
      }
      const original = owner.portfolio.dividends?.find(
        (row) => owner.id + '::' + row.id === d.id,
      );
      if (!original) return;
      setTxDestination(owner.id);
      d = original;
    } else if (locked) {
      notify(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
        true,
      );
      return;
    }
    setEditingDividend(d.id);
    setTxType('dividend');
    setDividend(
      d.source === 'auto'
        ? {
            ...d,
            source: 'manual',
            externalId: undefined,
            status: undefined,
            entitlementDate: undefined,
            entitlementCertain: undefined,
            paymentDate: undefined,
            paymentDateUnknown: undefined,
            paymentDateEstimated: undefined,
            autoBatch: undefined,
            receiptConfirmedAt: undefined,
            entitlement: undefined,
          }
        : { ...d },
    );
  }
  function openReceipt(d: Dividend) {
    if (isAll) {
      const owner = p![DISPLAY_PARTS]?.find((part) =>
        d.id.startsWith(part.id + '::'),
      );
      if (
        !owner ||
        workspace?.account.portfolios.find((part) => part.id === owner.id)
          ?.locked
      ) {
        notify(
          'This portfolio is locked. Unlock it in Settings → Portfolios.',
          true,
        );
        return;
      }
      const original = owner.portfolio.dividends?.find(
        (row) => owner.id + '::' + row.id === d.id,
      );
      if (!original) return;
      setTxDestination(owner.id);
      d = original;
    } else if (locked) {
      notify(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
        true,
      );
      return;
    }
    setReceipt({ dividend: d, paymentDate: today(), gross: '', tax: '' });
  }
  async function confirmReceipt(e: { preventDefault: () => void }) {
    e.preventDefault();
    if (!receipt) return;
    const next = clone(transactionPortfolio());
    const target = next.dividends?.find((d) => d.id === receipt.dividend.id);
    if (!target) return;
    const gross =
      receipt.gross.trim() === '' ? undefined : Number(receipt.gross);
    const tax = receipt.tax.trim() === '' ? undefined : Number(receipt.tax);
    if (
      (gross !== undefined && !(gross >= 0)) ||
      (tax !== undefined && !(tax >= 0))
    )
      throw Error('Enter amounts as positive numbers, or leave them blank.');
    Object.assign(
      target,
      confirmDividendReceipt(target, {
        paymentDate: receipt.paymentDate,
        grossAmount: gross,
        taxWithheld: tax,
      }),
    );
    await save(
      next,
      `${target.ticker} dividend marked as received.`,
      isAll ? { target: { id: txDestination } } : {},
    );
    setReceipt(null);
  }
  function correctStockSplit(entry: StockSplit) {
    if (isAll) {
      const owner = p![DISPLAY_PARTS]?.find((part) =>
        entry.id.startsWith(part.id + '::'),
      );
      if (
        !owner ||
        workspace?.account.portfolios.find((part) => part.id === owner.id)
          ?.locked
      ) {
        notify(
          'This portfolio is locked. Unlock it in Settings → Portfolios.',
          true,
        );
        return;
      }
      const original = owner.portfolio.stockSplits?.find(
        (row) => owner.id + '::' + row.id === entry.id,
      );
      if (!original) return;
      setTxDestination(owner.id);
      entry = original;
    } else if (locked) {
      notify(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
        true,
      );
      return;
    }
    setEditingStockSplit(entry.id);
    setTxType('split');
    setStockSplit({ ...entry });
  }
  function transactionPortfolio(): Portfolio {
    if (!isAll) return p!;
    const part = p?.[DISPLAY_PARTS]?.find(
      (entry) => entry.id === txDestination,
    );
    if (!part) throw Error('Choose a destination portfolio.');
    return part.portfolio;
  }
  const pickDestinations = (workspace?.account.portfolios ?? []).map((part) => ({
    id: part.id,
    name: part.name,
    locked: part.locked,
  }));
  /** Monthly Picks "Record these buys": every checked buy becomes a ledger entry in one save. */
  async function recordPickBatch(input: {
    rows: { ticker: string; name: string; shares: number; price: number; fees: number }[];
    month: string;
    date: string;
    destinationId: string;
    run: StoredPicksRun | null;
  }) {
    const part = workspace?.account.portfolios.find(
      (entry) => entry.id === input.destinationId,
    );
    if (!part) throw Error('Choose a portfolio to record into.');
    if (part.locked)
      throw Error(
        'This portfolio is locked. Unlock it in Settings → Portfolios.',
      );
    const next = clone(part.portfolio);
    const added: string[] = [];
    for (const row of input.rows) {
      if (!next.companies.some((c) => c.ticker === row.ticker)) {
        if (!/^[A-Z0-9]{2,12}$/.test(row.ticker))
          throw Error('Enter a valid PSX symbol (2-12 letters or digits).');
        // Name and sector are filled in from the public company directory when this saves.
        next.companies.push({
          ticker: row.ticker,
          name: row.name || row.ticker,
          sector: '',
          target: 0,
          approved: false,
          screenDate: '',
          note: '',
        });
        added.push(row.ticker);
      }
      next.trades.push({
        id: crypto.randomUUID(),
        ticker: row.ticker,
        kind: 'buy',
        date: input.date,
        shares: row.shares,
        price: row.price,
        fees: row.fees,
        month: input.month,
        note: 'Monthly Picks',
        ...(input.run ? { picksRunId: input.run.id } : {}),
      });
    }
    // The ranking is kept beside the buys when they go to the portfolio that holds the Monthly Picks settings.
    if (input.run && picksHome?.id === part.id)
      next.monthlyPicksRuns = recordRun(next.monthlyPicksRuns, input.run);
    await save(
      next,
      `${input.rows.length} ${input.rows.length === 1 ? 'buy' : 'buys'} recorded. Holdings and average cost updated.`,
      { target: { id: part.id }, reload: true },
    );
    if (added.length) void queueQuoteRefresh(added);
  }
  async function record(e: React.FormEvent) {
    e.preventDefault();
    if (!trade) return;
    if (!trade.ticker) throw Error('Choose a company first.');
    const next = clone(transactionPortfolio());
    const isNew = !next.companies.some((c) => c.ticker === trade.ticker);
    if (isNew) {
      if (!/^[A-Z0-9]{2,12}$/.test(trade.ticker))
        throw Error('Enter a valid PSX symbol (2-12 letters or digits).');
      if (!txCompanyReady || !txResolved)
        throw Error(
          txHinted
            ? 'Choose the company sector before saving a new company.'
            : 'Wait for the company details to be found before saving a new company.',
        );
      next.companies.push({
        ticker: trade.ticker,
        name: txResolved.name,
        sector: txResolved.sector,
        target: 0,
        approved: false,
        screenDate: '',
        note: '',
      });
    }
    if (editing) {
      const old = next.trades.find((t) => t.id === editing);
      if (old) old.voided = true;
    }
    const entry = { ...trade, id: crypto.randomUUID() };
    if (editing) {
      const index = next.trades.findIndex((t) => t.id === editing);
      next.trades.splice(index + 1, 0, entry);
    } else next.trades.push(entry);
    await save(
      next,
      editing
        ? 'Correction saved. Previous entry retained as voided.'
        : `${isNew ? `${trade.ticker} added to your companies. ` : ''}Transaction saved as a new line item. Holdings and average cost updated.`,
      {
        ...(isNew ? { createCompanies: [trade.ticker] } : {}),
        ...(isAll ? { target: { id: txDestination } } : {}),
      },
    );
    if (isNew) void queueQuoteRefresh([trade.ticker]);
    if (addAnother.current && !editing) {
      // Keep the dialog open for the next entry of the same kind and date; only the company and amounts are cleared.
      addAnother.current = false;
      setTrade({ ...blankTrade('', trade.kind), date: trade.date, month: trade.month, note: '' });
      return;
    }
    addAnother.current = false;
    closeTx();
  }
  async function recordStockSplit(e: { preventDefault(): void }) {
    e.preventDefault();
    if (!stockSplit) return;
    if (
      !transactionPortfolio().companies.some(
        (c) => c.ticker === stockSplit.ticker,
      )
    )
      throw Error('Choose a company you own.');
    const next = clone(transactionPortfolio());
    next.stockSplits ??= [];
    if (editingStockSplit) {
      const old = next.stockSplits.find(
        (entry) => entry.id === editingStockSplit,
      );
      if (old) old.voided = true;
    }
    const entry = { ...stockSplit, id: crypto.randomUUID() };
    if (editingStockSplit) {
      const index = next.stockSplits.findIndex(
        (item) => item.id === editingStockSplit,
      );
      next.stockSplits.splice(index + 1, 0, entry);
    } else next.stockSplits.push(entry);
    await save(
      next,
      editingStockSplit
        ? 'Stock split correction saved. Previous entry retained as voided.'
        : 'Stock split saved. Shares and average costs were recalculated.',
      isAll ? { target: { id: txDestination } } : {},
    );
    closeTx();
  }
  async function recordDividend(e: React.FormEvent) {
    e.preventDefault();
    if (!dividend) return;
    if (
      !transactionPortfolio().companies.some(
        (c) => c.ticker === dividend.ticker,
      )
    )
      throw Error('Choose a company you own.');
    const next = clone(transactionPortfolio());
    next.dividends = next.dividends ?? [];
    if (editingDividend) {
      const old = next.dividends.find((d) => d.id === editingDividend);
      if (old) old.voided = true;
    }
    const entry: Dividend = {
      ...dividend,
      id: crypto.randomUUID(),
      grossAmount: round(
        (dividend.perShare ?? 0) *
          sharesHeldOn(next, dividend.ticker, dividend.date),
      ),
    };
    if (editingDividend) {
      const index = next.dividends.findIndex((d) => d.id === editingDividend);
      next.dividends.splice(index + 1, 0, entry);
    } else next.dividends.push(entry);
    addNotifications(
      next,
      dividendNotifications([entry], new Date().toISOString()),
    );
    await save(
      next,
      editingDividend
        ? 'Correction saved. Previous dividend record retained as voided.'
        : 'Dividend recorded.',
      isAll ? { target: { id: txDestination } } : {},
    );
    closeTx();
  }
  async function saveTickerRename(e: React.FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    const { from } = renaming;
    const to = renaming.to.trim().toUpperCase();
    // Strict create: the new symbol must exist in the PSX directory, so a typo can't be saved.
    await save(renameTicker(p!, from, to), `${from} is now ${to}.`, {
      createCompanies: [to],
    });
    void queueQuoteRefresh([to]);
    setRenaming(null);
    if (companyTicker === from) openCompany(to);
  }
  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    if (!company) return;
    const next = clone(p!);
    const at = next.companies.findIndex((c) => c.ticker === company.ticker);
    if (creatingCompany) {
      if (at >= 0)
        throw Error(`${company.ticker} is already in your portfolio.`);
      if (!lookupReady(companyLookup, company.ticker))
        throw Error('Wait for the company details to be found before saving.');
    }
    const entry = creatingCompany
      ? {
          ...company,
          name: companyLookup.company!.name,
          sector: companyLookup.company!.sector,
        }
      : company;
    if (at >= 0) next.companies[at] = entry;
    else next.companies.push(entry);
    await save(
      next,
      creatingCompany
        ? `${company.ticker} added to your portfolio.`
        : undefined,
      creatingCompany ? { createCompanies: [company.ticker] } : {},
    );
    if (creatingCompany) void queueQuoteRefresh([company.ticker]);
    setCompany(null);
    setCreatingCompany(false);
  }
  const navItems: NavItem[] = [
    { tab: 'holdings', href: '/', label: 'Holdings', short: 'Holdings', icon: <Wallet className="tab-icon" aria-hidden="true" /> },
    { tab: 'reports', href: '/reports', label: 'Insights', short: 'Insights', icon: <BarChart3 className="tab-icon" aria-hidden="true" /> },
    ...(hasStocks && isAdmin
      ? [{ tab: 'sip-plan', href: '/plan', label: 'Target plan', short: 'Targets', icon: <TrendingUp className="tab-icon" aria-hidden="true" /> }]
      : []),
    { tab: 'sip-tracker', href: '/sip-tracker', label: 'Plan', short: 'Plan', title: 'SIP Blueprint, Future you and Monthly Picks', group: ['future', 'sip'], icon: <Target className="tab-icon" aria-hidden="true" /> },
    { tab: 'zakat', href: '/zakat', label: 'Zakat', short: 'Zakat', title: 'New feature', badge: 'Beta', extra: true, icon: <HandCoins className="tab-icon" aria-hidden="true" /> },
    { tab: 'history', href: '/activity', label: 'Activity', short: 'Activity', icon: <ScrollText className="tab-icon" aria-hidden="true" /> },
    { tab: 'feedback', href: '/feedback', label: 'Feedback', short: 'Feedback', extra: true, divider: true, icon: <MessageSquareText className="tab-icon" aria-hidden="true" /> },
    ...(isAdmin
      ? [
          { tab: 'research-desk', href: '/research-desk', label: 'Research desk', short: 'Research', badge: 'Admin', extra: true, divider: true, icon: <FlaskConical className="tab-icon" aria-hidden="true" /> },
          { tab: 'ai-lab', href: '/ai-lab', label: 'AI Lab', short: 'AI Lab', extra: true, icon: <Microscope className="tab-icon" aria-hidden="true" /> },
        ]
      : []),
  ];
  function signOut() {
    track('signed_out');
    void flushAnalytics().finally(() => {
      window.location.href = '/api/auth/logout';
    });
  }
  const accountMenu = (withName: boolean) => email ? (
    <AccountMenu
      name={name}
      email={email}
      picture={picture}
      isAdmin={isAdmin}
      unlocked={!!vault}
      sideMode={withName ? side.mode : 'phone'}
      onSettings={() => setTab('settings')}
      onHelp={() => {
        track('help_opened', { item: 'panel' });
        setHelpOpen(true);
      }}
      onFeedback={() => setTab('feedback')}
      onAdmin={isAdmin ? () => window.open('/admin', '_blank', 'noopener') : undefined}
      onLock={vault?.lock}
      onSignOut={signOut}
    />
  ) : null;

  return (
    <CompanyNavProvider value={openCompany}>
      <main className="desk">
        <HelpPanel
          open={helpOpen}
          onOpenChange={setHelpOpen}
          onTour={
            emptyStart
              ? undefined
              : () => {
                  setHelpOpen(false);
                  setTab('holdings');
                  window.setTimeout(() => setTourSource('help'), 450);
                }
          }
          onChecklist={
            emptyStart
              ? undefined
              : () => {
                  setHelpOpen(false);
                  setTab('holdings');
                  markFresh(today());
                  onb.show();
                }
          }
          onFeedback={() => {
            track('help_opened', { item: 'contact' });
            setHelpOpen(false);
            setTab('feedback');
          }}
          checklistNote={`${onbItems.filter((i) => i.done).length} of ${onbItems.length} done`}
          onTips={() => {
            onb.resetTips();
            notify('Page tips are back. They show once on each page.');
          }}
        />
        {tourSource && <ProductTour source={tourSource} onClose={endTour} />}
        {!tourSource &&
          shouldOfferTour(onb.state, { hasHolding: p.companies.length > 0 || hasAssets, onHoldings: tab === 'holdings' }) && (
            <TourOffer
              onStart={() => setTourSource('auto')}
              onDecline={() => {
                track('tour_finished', { outcome: 'declined', at_step: 'offer' });
                setTour('declined');
              }}
            />
          )}
        {email && (
          <MoreSheet
            open={moreOpen}
            onOpenChange={setMoreOpen}
            items={navItems.filter((i) => i.extra)}
            active={tab}
            onNavigate={setTab}
            onSettings={() => setTab('settings')}
            onHelp={() => {
              track('help_opened', { item: 'panel' });
              setHelpOpen(true);
            }}
            onLock={vault?.lock}
            onSignOut={signOut}
            onAdmin={isAdmin ? () => window.open('/admin', '_blank', 'noopener') : undefined}
            name={name}
            email={email}
            picture={picture}
            unlocked={!!vault}
          />
        )}
        <ImportRequestRunner
          request={workspace?.importRequest ?? null}
          busy={busy}
          onRequest={(request) => {
            if (request.restore) {
              importActive.current = true;
              restoreBackup(request.file);
            } else processImportFile(request.file, request.expected);
          }}
        />
        <div className="flex flex-col gap-2">
          <header className={'app-header' + (chromeless ? ' chromeless' : '') + (emptyStart ? ' no-nav' : '')}>
            <div className="side">
            <div className="header-brand-group">
              <button
                type="button"
                data-slot="brand"
                className="brand"
                onClick={() => {
                  // The logo is home: the All portfolios view.
                  setTab('holdings');
                  workspace?.choose(ALL_PORTFOLIOS);
                }}
              >
                <LogoMark size={28} />
                <Wordmark />
              </button>
              <button
                type="button"
                data-slot="side-collapse"
                className="side-collapse"
                aria-label={side.mode === 'pinned' ? 'Collapse sidebar' : 'Expand sidebar'}
                title={(side.mode === 'pinned' ? 'Collapse sidebar' : 'Expand sidebar') + ' ( [ )'}
                onClick={() => side.setMode(side.mode === 'pinned' ? 'auto' : 'pinned')}
              >
                {side.mode === 'pinned' ? <PanelLeftClose size={18} aria-hidden="true" /> : <PanelLeftOpen size={18} aria-hidden="true" />}
              </button>
            </div>
            {!emptyStart && tab !== 'settings' && <div className="side-portfolio" data-tour="portfolios">{workspace?.selector}</div>}
            {!emptyStart && (
              <AppNav
                items={navItems}
                active={tab}
                onNavigate={setTab}
                onAdd={() => openTx('buy', tab === 'company' ? companyTicker : '')}
                addDisabled={busy}
                onMore={email ? () => setMoreOpen(true) : undefined}
                moreActive={moreOpen}
              />
            )}
            {email && <div className="side-user" data-tour="profile">{accountMenu(true)}</div>}
            </div>
            <div className={'header-right' + (tab === 'settings' ? ' is-settings' : '')}>
              {tab === 'sip-plan' && <PlanMonthNav month={month} setMonth={setMonth} />}
              {tab !== 'settings' && tab !== 'company' && tab !== 'sip-plan' && (
                <div className="page-id">
                  <small>
                    {tab === 'history'
                      ? 'Every trade, dividend and asset entry, newest first'
                      : tab === 'reports'
                        ? `${isAll ? 'All portfolios' : (workspace?.account.portfolios.find((x) => x.id === workspace.selected)?.name ?? 'Portfolio')} · last 12 months`
                        : new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
                  </small>
                  <b>
                    {tab === 'holdings'
                      ? `${new Date().getHours() < 12 ? 'Good morning' : new Date().getHours() < 18 ? 'Good afternoon' : 'Good evening'}${name ? `, ${name.split(' ')[0]}` : ''}`
                      : (navItems.find((i) => i.tab === tab)?.label ?? '')}
                  </b>
                </div>
              )}
              {tab !== 'settings' && (
                <GlobalSearch items={searchItems} onPick={openSearchResult} />
              )}
              {tab !== 'settings' && (
                <button
                  type="button"
                  data-slot="hdr"
                  className="hdr-btn"
                  disabled={busy}
                  aria-label="Refresh prices"
                  onClick={() => void refresh()}
                >
                  <RefreshCw size={18} />
                </button>
              )}
              {tab !== 'settings' && (
                <Popover
                  open={bellOpen}
                  onOpenChange={(next) => {
                    // Phones skip the popover (it can't fit): go straight to the page.
                    if (next && window.matchMedia('(max-width:760px)').matches) {
                      setTab('notifications');
                      return;
                    }
                    setBellOpen(next);
                  }}
                >
                  <PopoverTrigger
                    className="bell-trigger hdr-btn"
                    data-tour="bell"
                    aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
                  >
                    <Bell size={18} />
                    <span className="hdr-label">Notifications</span>
                    {unreadCount > 0 && (
                      <span className="bell-badge">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </PopoverTrigger>
                  <PopoverContent align="end" className="notice-panel">
                    <div className="notice-head">
                      <strong>Notifications</strong>
                      <span className="row">
                        <button
                          type="button"
                          data-slot="link"
                          className="link-button"
                          disabled={busy || !unreadCount}
                          onClick={() =>
                            updateNotifications((list) =>
                              list.map((n) => ({ ...n, read: true })),
                            )
                          }
                        >
                          Mark all read
                        </button>
                        <button
                          type="button"
                          data-slot="link"
                          className="link-button"
                          disabled={busy || !notifications.length}
                          onClick={() => {
                            const at = new Date().toISOString();
                            updateNotifications((list) =>
                              list.map((n) =>
                                n.clearedAt
                                  ? n
                                  : { ...n, read: true, clearedAt: at },
                              ),
                            );
                          }}
                        >
                          Clear
                        </button>
                      </span>
                    </div>
                    {notifications.length === 0 ? (
                      <p className="muted notice-empty">
                        Nothing yet. Dividends recorded from PSX announcements and
                        new payout announcements for your holdings appear here.
                      </p>
                    ) : (
                      <ul className="notice-list">
                        {notifications.map((n) => (
                          <li key={n.id} className={n.read ? '' : 'unread'}>
                            <button
                              type="button"
                              data-slot="link"
                              className="notice-item"
                              onClick={() => {
                                if (!n.read)
                                  updateNotifications((list) =>
                                    list.map((x) =>
                                      x.id === n.id ? { ...x, read: true } : x,
                                    ),
                                  );
                              }}
                            >
                              <strong>{n.title}</strong>
                              <span>{n.body}</span>
                              <small>{new Date(n.at).toLocaleString()}</small>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="notice-foot">
                      <button
                        type="button"
                        data-slot="link"
                        className="link-button"
                        onClick={() => {
                          setBellOpen(false);
                          setTab('notifications');
                        }}
                      >
                        View all notifications
                      </button>
                    </div>
                  </PopoverContent>
                </Popover>
              )}
              {tab === 'holdings' && !isAll && !locked && !emptyStart && (p.companies.length > 0 || hasAssets) && (
                <AddAssetMenu onPick={pickAsset} disabled={busy} header />
              )}
              {tab !== 'settings' && (
              <button
                type="button"
                data-slot="hdr"
                className="hdr-btn"
                data-tour="add"
                disabled={busy}
                aria-label="Add transaction"
                onClick={() =>
                  openTx('buy', tab === 'company' ? companyTicker : '')
                }
              >
                <Plus size={18} />
                <span className="hdr-label">{tab === 'sip-plan' ? 'Record a buy' : 'Add'}</span>
              </button>
              )}
              {email && <div className="account-phone">{accountMenu(false)}</div>}
            </div>
          </header>
          <NavPanel id="holdings" tab={tab}>
            <MarketGlanceProvider held={held} p={p}>
            {emptyStart ? (
              <StartScreen
                disabled={busy}
                only={isAll || locked ? ['stock'] : undefined}
                onPick={pickAsset}
                onImportFile={importFile}
                onRestoreFile={(file) =>
                  workspace ? workspace.requestImport(file, undefined, true) : restoreBackup(file)
                }
                onHelp={() => {
                  track('help_opened', { item: 'faq' });
                  setHelpOpen(true);
                }}
                onMount={markFreshToday}
                items={onbItems}
                actions={onbActions}
              />
            ) : p.companies.length === 0 && !hasAssets ? (
              <div className="panel empty-holdings">
                <span className="empty-holdings-icon" aria-hidden="true">
                  <Briefcase size={26} />
                </span>
                <h2>Start your portfolio</h2>
                <p>
                  A portfolio can hold stocks, mutual funds, gold or silver and
                  savings plans. Choose what to add first; you can add the
                  others any time from the + button.
                </p>
                <StartTiles
                  disabled={busy}
                  onPick={pickAsset}
                  only={isAll || locked ? ['stock'] : undefined}
                />
                <div className="empty-holdings-actions">
                  <button
                    type="button"
                    className="secondary"
                    disabled={busy}
                    onClick={() => emptyImportRef.current?.click()}
                  >
                    <Upload size={16} /> Import stocks from your broker
                  </button>
                  <input
                    ref={emptyImportRef}
                    type="file"
                    accept="application/pdf,.pdf,application/json,.json,text/csv,.csv,.xlsx"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) importFile(file);
                    }}
                  />
                </div>
                <small className="empty-holdings-hint">
                  Already have a broker statement? Choose it to review your
                  holdings and history before saving.
                </small>
              </div>
            ) : (
              <>
                {showChecklist(onb.state, onbItems, today()) && (
                  <ChecklistStrip items={onbItems} actions={onbActions} onAllDone={() => onb.stampDone(today())} />
                )}
                {pendingCompanies.length > 0 && (
                  <p className="notice" role="status">
                    Company details for {pendingCompanies.join(', ')} are still
                    being looked up. Your transactions are saved; names and
                    sectors fill in automatically once PSX details are found. If
                    PSX renamed a symbol since you bought it, change it here:{' '}
                    {pendingCompanies.map((t) => (
                      <button
                        key={t}
                        type="button"
                        className="secondary compact"
                        disabled={busy}
                        onClick={() => setRenaming({ from: t, to: '' })}
                      >
                        Change {t}
                      </button>
                    ))}{' '}
                    <button
                      type="button"
                      className="secondary compact"
                      disabled={busy}
                      onClick={() => void load()}
                    >
                      Check again
                    </button>
                  </p>
                )}
                {!isAll && !locked && (p.companies.length > 0 || hasAssets) && (
                  // Phones: the header has no room, so Add asset stays above the dashboard there.
                  <div className="add-asset add-asset--phone">
                    <AddAssetMenu onPick={pickAsset} disabled={busy} />
                  </div>
                )}
                {(p.companies.length > 0 || hasAssets) && (
                  <HoldingsHome
                    p={p}
                    parts={overviewParts ?? []}
                    isAll={!!overviewParts && overviewParts.length > 1}
                    scopeName={target?.name ?? 'Portfolio'}
                    held={held}
                    toCheck={unknown.length}
                    month={month}
                    asOf={today()}
                    metalRates={metalRates.rates}
                    fxRates={fxData.data.rates}
                    fxHistory={fxHistory}
                    fundNavs={fundData.navs}
                    planNavs={planNavs}
                    onOpenPortfolio={(id) => workspace?.choose(id)}
                    onOpenPlan={isAdmin ? () => setTab('sip-plan') : undefined}
                    sipBlueprint={p.sipBlueprint ?? null}
                    sipParts={workspace?.account.portfolios ?? []}
                    onOpenSip={(step) => {
                      setTab('sip-tracker');
                      // Land on the step that was tapped once the page has drawn it.
                      if (step)
                        window.setTimeout(
                          () =>
                            document
                              .querySelector(`.sp-row[data-class="${step}"]`)
                              ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                          600,
                        );
                    }}
                    onFix={() =>
                      document
                        .getElementById('holdings-table')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                  />
                )}
                {(p.companies.length > 0 || hasAssets) && (
                  <section className="card holdings-card" id="holdings-table">
                    <div className="holdings-bar">
                      <h3>Holdings</h3>
                      <div className="sw-seg holdings-tabs" role="tablist" aria-label="Kind of holding">
                        {(
                          [
                            ['stocks', 'Stocks', held.length],
                            ['funds', 'Funds', ownedFunds.length],
                            ['metal', 'Gold & silver', ownedMetals.length],
                            ['currency', 'Currency', ownedCurrencies.length],
                            ['plan', 'Plans', ownedPlans.length],
                            ['cash', 'Cash', ownedCash.length],
                          ] as [HoldingsTab, string, number][]
                        ).map(([key, label, count]) => (
                          <button
                            key={key}
                            type="button"
                            role="tab"
                            data-slot="seg"
                            aria-selected={tabNow === key}
                            aria-pressed={tabNow === key}
                            onClick={() => setHoldingsTab(key)}
                          >
                            {label}
                            <b>{count}</b>
                          </button>
                        ))}
                      </div>
                      {tabNow === 'stocks' && (
                        <div className="holdings-bar__end">
                          <div className="sw-seg" role="group" aria-label="Sort holdings">
                            {(
                              [
                                ['value', 'Value'],
                                ['gain', 'Gain'],
                                ['weight', 'Weight'],
                              ] as [HoldingsSortKey, string][]
                            ).map(([key, label]) => (
                              <button
                                key={key}
                                type="button"
                                data-slot="seg"
                                aria-pressed={(holdingsSort?.key ?? 'value') === key}
                                onClick={() => setHoldingsSort({ key, dir: 'desc' })}
                              >
                                {label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            data-slot="ghost"
                            className="holdings-export"
                            disabled={busy || locked}
                            onClick={() =>
                              isAll ? setNamedAction(true) : setTargetsOpen(true)
                            }
                          >
                            <Target size={15} /> Targets
                          </button>
                        </div>
                      )}
                    </div>
                    {tabNow === 'stocks' && (
                    <>
                    <div className="holdings-cards">
                      {displayedHoldings.map((h) => (
                        <article className="holding-card" key={h.ticker}>
                          <div className="holding-card__head">
                            <button
                              type="button"
                              className="holding-card__title"
                              onClick={() => openCompany(h.ticker)}
                            >
                              <b className="ticker">{h.ticker}</b>
                              <small>{h.name}</small>
                            </button>
                            {holdingActions(h)}
                          </div>
                          <dl className="holding-card__grid">
                            <div>
                              <dt>Value</dt>
                              <dd className="amount">
                                {h.value === null ? '—' : moneyShort(h.value)}
                              </dd>
                            </div>
                            <div>
                              <dt>Gain</dt>
                              <dd className={gainClass(h)}>
                                {h.gain === null ? '—' : moneyShort(h.gain)}
                                {gainPct(h) !== null && (
                                  <small>{gainText(h)}</small>
                                )}
                              </dd>
                            </div>
                            <div>
                              <dt>Shares @ avg cost</dt>
                              <dd>
                                {h.shares.toLocaleString()}
                                <small>
                                  @{' '}
                                  {h.average === null ? '—' : money(h.average)}
                                </small>
                              </dd>
                            </div>
                            <div>
                              <dt>Price</dt>
                              <dd>
                                <button
                                  type="button"
                                  className="quote-btn"
                                  onClick={() => openQuoteEntry(h)}
                                >
                                  {h.quote ? money(h.quote.price) : 'Add price'}
                                </button>
                                {h.quote && (
                                  <small>
                                    {h.quote.date}
                                    {h.quote.manual ? ' · manual' : ''}
                                    {h.quote.date !== today()
                                      ? ' · older quote'
                                      : ''}
                                  </small>
                                )}
                              </dd>
                            </div>
                          </dl>
                        </article>
                      ))}
                    </div>
                    <div className="holdings-table-wrap">
                      <table className="hold">
                        <thead>
                          <tr>
                            {(
                              [
                                ['name', 'Company'],
                                ['weight', 'Weight'],
                                ['shares', 'Shares'],
                                ['average', 'Avg cost'],
                                ['price', 'Price'],
                              ] as [HoldingsSortKey, string][]
                            ).map(([key, label]) => (
                              <th key={key}>
                                <button
                                  type="button"
                                  data-slot="sort"
                                  className="sort-head"
                                  onClick={() => toggleHoldingsSort(key)}
                                >
                                  {label}
                                  {sortIndicator(key)}
                                </button>
                              </th>
                            ))}
                            <th>Today</th>
                            {(
                              [
                                ['value', 'Value'],
                                ['gain', 'Gain'],
                              ] as [HoldingsSortKey, string][]
                            ).map(([key, label]) => (
                              <th key={key}>
                                <button
                                  type="button"
                                  data-slot="sort"
                                  className="sort-head"
                                  onClick={() => toggleHoldingsSort(key)}
                                >
                                  {label}
                                  {sortIndicator(key)}
                                </button>
                              </th>
                            ))}
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {shownHoldings.map((h) => {
                            const weight =
                              !missing.length && value > 0
                                ? ((h.value ?? 0) / value) * 100
                                : null;
                            return (
                              <tr key={h.ticker}>
                                <td>
                                  <button
                                    type="button"
                                    data-slot="company"
                                    className="co"
                                    onClick={() => openCompany(h.ticker)}
                                  >
                                    <TickerTile ticker={h.ticker} />
                                    <span>
                                      <b>
                                        {h.ticker}
                                        {h.target > 0 && (
                                          <i
                                            className="shortlist-dot"
                                            title="On SIP shortlist"
                                            aria-label="On SIP shortlist"
                                          />
                                        )}
                                      </b>
                                      <small>
                                        {h.name}
                                        {h.sector ? ` · ${h.sector}` : ''}
                                      </small>
                                    </span>
                                  </button>
                                </td>
                                <td>
                                  {weight === null ? (
                                    '—'
                                  ) : (
                                    <div className="wt">
                                      <span className="bar">
                                        <i
                                          style={{
                                            width: `${Math.min(100, weight * 2.6)}%`,
                                            background: `hsl(${hueOf(h.ticker)} 70% 58%)`,
                                          }}
                                        />
                                      </span>
                                      <span className="num">
                                        {weight.toFixed(1)}%
                                      </span>
                                    </div>
                                  )}
                                </td>
                                <td className="num">
                                  {h.shares.toLocaleString()}
                                </td>
                                <td className="num">
                                  {h.average === null ? (
                                    <button
                                      type="button"
                                      data-slot="chip"
                                      className="cost-chip"
                                      onClick={() => openCompany(h.ticker)}
                                    >
                                      Add cost
                                    </button>
                                  ) : (
                                    money(h.average)
                                  )}
                                </td>
                                <td className="num">
                                  <button
                                    type="button"
                                    data-slot="quote"
                                    className="quote-btn"
                                    onClick={() => openQuoteEntry(h)}
                                  >
                                    {h.quote ? money(h.quote.price) : 'Add price'}
                                  </button>
                                  {h.quote &&
                                    (h.quote.manual || h.quote.date !== today()) && (
                                      <small className="quote-date">
                                        {h.quote.date}
                                        {h.quote.manual ? ' · manual' : ''}
                                      </small>
                                    )}
                                </td>
                                <td>
                                  <TodayPill ticker={h.ticker} />
                                </td>
                                <td className="num strong">
                                  {h.value === null ? '—' : moneyShort(h.value)}
                                </td>
                                <td>
                                  {h.gain === null ? (
                                    <span className="fa">—</span>
                                  ) : (
                                    <>
                                      <div className={`num strong ${gainClass(h)}`}>
                                        {moneyShort(h.gain)}
                                      </div>
                                      {gainPct(h) !== null && (
                                        <div className={`num sub ${gainClass(h)}`}>
                                          {gainText(h)}
                                        </div>
                                      )}
                                      {(() => {
                                        const received = (p.dividends ?? [])
                                          .filter((d) => !d.voided && d.ticker === h.ticker && d.status !== 'expected')
                                          .reduce((n, d) => n + (d.grossAmount ?? 0), 0);
                                        return received > 0 ? (
                                          <div className="num sub" title="Dividends received, not included in the gain above">
                                            + {moneyShort(received)} dividends
                                          </div>
                                        ) : null;
                                      })()}
                                    </>
                                  )}
                                </td>
                                <td>{holdingActions(h)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div className="holdings-foot">
                      <span>
                        {displayedHoldings.length > HOLDINGS_PREVIEW ? (
                          <>
                            Showing {shownHoldings.length} of{' '}
                            {displayedHoldings.length} holdings ·{' '}
                            <button
                              type="button"
                              data-slot="link"
                              className="sw-link"
                              onClick={() => setShowAllHoldings((v) => !v)}
                            >
                              {showAllHoldings ? 'Show fewer' : 'Show all'}
                            </button>
                          </>
                        ) : (
                          `${displayedHoldings.length} ${displayedHoldings.length === 1 ? 'holding' : 'holdings'}`
                        )}
                        {' · A dash means unknown, not zero. Quotes may be delayed.'}
                      </span>
                      <span className="num">
                        Stocks total{' '}
                        <b>
                          {missing.length && !value
                            ? 'Prices needed'
                            : moneyShort(value)}
                        </b>
                      </span>
                    </div>
                    </>
                    )}
                    <div hidden={tabNow !== 'funds'}>
                      {fundsSection}
                    </div>
                    <div hidden={tabNow !== 'metal'}>
                      {metalSection}
                    </div>
                    <div hidden={tabNow !== 'currency'}>
                      {currencySection}
                    </div>
                    <div hidden={tabNow !== 'plan'}>
                      {plansSection}
                    </div>
                    <div hidden={tabNow !== 'cash'}>
                      {cashSection}
                    </div>
                  </section>
                )}
                {widePulse === false && (!isAll || held.length > 0) && (
                  <PsxMarketPulse
                    ref={pulseRef}
                    onOpenShortlist={() => setTab('sip')}
                    onRefresh={refresh}
                    refreshing={busy}
                    {...pulseWatch}
                  />
                )}
              </>
            )}
            </MarketGlanceProvider>
          </NavPanel>
          <NavPanel id="reports" tab={tab}>
            {pageTip('insights')}
            {isAll ? (
              <AllInsights
                portfolio={p}
                parts={overviewParts ?? []}
                assets={allAssets.map((o) => o.asset)}
                metalRates={metalRates.rates}
                fundNavs={fundData.navs}
                planNavs={planNavs}
                fx={fxData.data}
                monthlyExpenses={p.monthlyExpenses ?? null}
                onSaveExpenses={saveMonthlyExpenses}
                onBalance={balanceInPicks}
              />
            ) : (
              <PortfolioInsights
                portfolio={p}
                fx={fxData.data}
                metalRates={metalRates.rates}
                fundNavs={fundData.navs}
                planNavs={planNavs}
                monthlyExpenses={p.monthlyExpenses ?? null}
                onSaveExpenses={saveMonthlyExpenses}
                onBalance={balanceInPicks}
              />
            )}
          </NavPanel>
          <NavPanel id="sip-plan" tab={tab}>
            <PlanPage
              portfolio={picksPortfolio ?? p}
              month={month}
              setMonth={setMonth}
              feePct={fees}
              setFeePct={setFees}
              busy={busy}
              onOpenPicks={() => setTab('sip')}
              onOpenCompany={openCompany}
              onSetBudget={async (amount) => {
                const base = picksPortfolio ?? p;
                const next = { ...base, budgets: { ...base.budgets, [month]: amount } };
                if (!picksHome || workspace!.account.portfolios.length < 2) return save(next, 'Monthly budget saved.');
                await save(
                  { ...picksHome.portfolio, budgets: next.budgets },
                  'Monthly budget saved.',
                  { target: { id: picksHome.id }, reload: true },
                );
              }}
            />
          </NavPanel>
          {(PLAN_GROUP as readonly string[]).includes(tab) && <PlanTabs active={tab} showPicks={hasStocks} onNavigate={(t) => setTab(t)} />}
          <NavPanel id="sip-tracker" tab={tab}>
            {pageTip('sip_blueprint')}
            <SipTracker
              parts={workspace?.account.portfolios ?? []}
              blueprint={p.sipBlueprint ?? null}
              rates={{
                metalRates: metalRates.rates,
                fundNavs: fundData.navs,
                planNavs,
                fxRates: fxData.data.rates,
              }}
              busy={busy}
              canLog={!!workspace?.account.portfolios.some((part) => !part.locked)}
              hasStocks={hasStocks}
              onSave={saveSipBlueprint}
              onLog={logSipEntry}
              onOpenPicks={() => setTab('sip')}
              onOpenHoldings={() => setTab('holdings')}
            />
          </NavPanel>
          <NavPanel id="future" tab={tab}>
            <FutureYou
              parts={workspace?.account.portfolios ?? []}
              blueprint={p.sipBlueprint ?? null}
              rates={{
                metalRates: metalRates.rates,
                fundNavs: fundData.navs,
                planNavs,
                fxRates: fxData.data.rates,
              }}
              busy={busy}
              onSave={saveSipBlueprint}
              onOpenBlueprint={() => setTab('sip-tracker')}
            />
          </NavPanel>
          <NavPanel id="zakat" tab={tab}>
            <ZakatPage
              parts={workspace?.account.portfolios ?? []}
              book={workspace ? accountZakat(workspace.account) : null}
              rates={{
                metalRates: metalRates.rates,
                fundNavs: fundData.navs,
                planNavs,
                fxRates: fxData.data.rates,
              }}
              fxHistory={fxData.data.history}
              ready={
                metalRates.loaded &&
                fxData.loaded &&
                (planNavData.loaded || !hasPlanFund) &&
                (fundData.loaded || !hasFund)
              }
              busy={busy}
              onSave={saveZakat}
            />
          </NavPanel>
          <NavPanel id="feedback" tab={tab}>
            <FeedbackPage email={email ?? ''} />
          </NavPanel>
          <NavPanel id="sip" tab={tab}>
            {pageTip('picks')}
            {!hasStocks ? (
              <div className="panel empty-holdings">
                <h2>Monthly Picks needs a stock</h2>
                <p>
                  Monthly Picks works on PSX stocks. Add or import a stock and
                  the tab will appear.
                </p>
              </div>
            ) : (
              <MonthlyPicks
                hint={picksHint}
                onClearHint={() => setPicksHint(null)}
                portfolio={picksPortfolio ?? p}
                onOpenBlueprint={() => setTab('sip-tracker')}
                feePct={fees}
                setFeePct={setFees}
                sipBudget={picksAmount}
                busy={busy}
                onSave={async (next, message) => {
                  if (!picksHome || workspace!.account.portfolios.length < 2)
                    return save(next, message);
                  await save(
                    {
                      ...picksHome.portfolio,
                      monthlyPicksShortlist: next.monthlyPicksShortlist,
                      monthlyPicksFeePct: next.monthlyPicksFeePct,
                      monthlyPicksList: next.monthlyPicksList,
                      budgets: next.budgets,
                      monthlyPicksRuns: next.monthlyPicksRuns,
                    },
                    message,
                    { target: { id: picksHome.id }, reload: true },
                  );
                }}
                onRecordBatch={recordPickBatch}
                destinations={pickDestinations}
                defaultDestination={isAll ? (picksHome?.id ?? '') : (target?.id ?? picksHome?.id ?? '')}
                onRefreshPrices={refresh}
                onOpenCompany={openCompany}
                onManualPrice={(ticker) => {
                  setQuoteTicker(ticker);
                  setQuotePrice(String(p.quotes[ticker]?.price ?? ''));
                  setQuoteDate(p.quotes[ticker]?.date ?? today());
                }}
              />
            )}
          </NavPanel>
          <NavPanel id="history" tab={tab}>
            {pageTip('activity')}
            <div className="activity-head">
              <h2>Activity</h2>
              <button
                className="compact"
                disabled={busy}
                onClick={() => openTx('buy')}
              >
                <Plus size={15} /> Add transaction
              </button>
              <p>
                Every buy, sale, dividend and split, including gold, savings
                plans and mutual funds, newest first.
              </p>
            </div>
            <LedgerTimeline
              portfolio={p}
              entries={ledgerEntries(undefined)}
              onOpenCompany={openCompany}
            />
          </NavPanel>
          <NavPanel id="fund" tab={tab}>
            <MutualFundsSection
              focusKey={fundFocus}
              onSwitchPortfolio={(key) => {
                const owner = ownedFunds.find((o) => ownedKey(o) === key) as
                  | (OwnedFund & { portfolioId?: string })
                  | undefined;
                if (!owner?.portfolioId) return;
                workspace?.choose(owner.portfolioId);
                setFundFocus(owner.asset.id);
                window.history.replaceState(
                  null,
                  '',
                  '/funds/' + encodeURIComponent(owner.asset.id),
                );
              }}
              onBack={() => setTab('holdings')}
              owned={ownedFunds}
              catalog={fundData.funds}
              navs={fundData.navs}
              catalogError={fundData.error || tracking.error}
              onRetryPrice={tracking.retry}
              retrying={tracking.retrying}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(funds, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'fund'),
                      ...funds,
                    ],
                  },
                  message,
                )
              }
            />
          </NavPanel>
          <NavPanel id="metal" tab={tab}>
            <GoldSilverSection
              focusKey={metalFocus}
              onBack={() => setTab('holdings')}
              onSwitchPortfolio={(key) =>
                switchToOwner(
                  'metal',
                  ownedMetals.find((o) => ownedKey(o) === key),
                )
              }
              owned={ownedMetals}
              rates={metalRates.rates}
              ratesError={metalRates.error}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(assets, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'metal'),
                      ...assets,
                    ],
                  },
                  message,
                )
              }
            />
          </NavPanel>
          <NavPanel id="currency" tab={tab}>
            <ForeignCurrencySection
              focusKey={currencyFocus}
              onBack={() => setTab('holdings')}
              onSwitchPortfolio={(key) =>
                switchToOwner(
                  'currency',
                  ownedCurrencies.find((o) => ownedKey(o) === key),
                )
              }
              owned={ownedCurrencies}
              fx={fxData.data}
              fxError={fxData.error}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(assets, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'currency'),
                      ...assets,
                    ],
                  },
                  message,
                )
              }
            />
          </NavPanel>
          <NavPanel id="plan" tab={tab}>
            <SavingsPlansSection
              focusKey={planFocus}
              onBack={() => setTab('holdings')}
              onSwitchPortfolio={(key) =>
                switchToOwner(
                  'plan',
                  ownedPlans.find((o) => ownedKey(o) === key),
                )
              }
              owned={ownedPlans}
              planNavs={planNavs}
              planNavsError={planNavData.loaded ? planNavData.error : ''}
              canEdit={!isAll && !locked}
              busy={busy}
              onChange={(plans, message) =>
                save(
                  {
                    ...clone(p),
                    assets: [
                      ...(p.assets ?? []).filter((a) => a.kind !== 'plan'),
                      ...plans,
                    ],
                  },
                  message,
                )
              }
            />
          </NavPanel>
          <NavPanel id="company" tab={tab}>
            {pageTip('company')}
            {companyTicker && (
              <CompanyDetail
                portfolio={p}
                ticker={companyTicker}
                holding={hs.find((h) => h.ticker === companyTicker)}
                summary={companySummary(companyTicker)}
                taxed={taxedDividends}
                busy={busy}
                onBack={() => setTab('holdings')}
                onAddPurchase={() => openTx('buy', companyTicker)}
                onSell={() =>
                  openTx(
                    'sell',
                    companyTicker,
                    hs.find((h) => h.ticker === companyTicker)?.quote?.price ??
                      null,
                  )
                }
                onDividend={() => openTx('dividend', companyTicker)}
                onSplit={() => openTx('split', companyTicker)}
                onEdit={() => {
                  const c = p.companies.find((x) => x.ticker === companyTicker);
                  if (!c) return;
                  setCreatingCompany(false);
                  setCompany({ ...c });
                }}
                onChangeTicker={() =>
                  setRenaming({ from: companyTicker, to: '' })
                }
                onCorrectTrade={correctTrade}
                onCorrectDividend={correctDividend}
                onCorrectSplit={correctStockSplit}
                onConfirmDividend={openReceipt}
              />
            )}
          </NavPanel>
          {isAdmin && (
            <NavPanel id="research-desk" tab={tab}>
              <ResearchDesk
                portfolio={p}
                onSave={save}
                onOpenSettings={() => setTab('settings')}
              />
            </NavPanel>
          )}
          {isAdmin && (
            <NavPanel id="ai-lab" tab={tab}>
              <AiLab
                portfolio={p}
                busy={busy}
                onSave={save}
                onOpenCompany={openCompany}
              />
            </NavPanel>
          )}
          <NavPanel id="settings" tab={tab}>
            <SettingsView
              key={settingsEntry.n}
              initialSection={settingsEntry.section}
              name={name}
              email={email!}
              picture={picture}
              role={role}
              busy={busy}
              usage={usage}
              filerStatus={p.taxProfile?.filerStatus ?? ''}
              researchSettings={p.researchSettings ?? DEFAULT_RESEARCH_SETTINGS}
              portfolios={workspace?.manager}
              onBack={() => setTab('holdings')}
              onFilerStatus={saveFilerStatus}
              onResearchSettings={saveResearchSettings}
              onExport={exportBackup}
              onExportEncrypted={exportEncryptedBackup}
              onClearLedger={async () => {
                if (!vault || vault.session.revision === null)
                  throw Error('Unlock your account first.');
                await vault.session.saveAccount(
                  accountFromPortfolio(),
                  vault.session.revision,
                  { replaceAll: true },
                );
              }}
              onRestore={(file) =>
                workspace
                  ? workspace.requestImport(file, undefined, true)
                  : restoreBackup(file)
              }
              security={
                vault ? (
                  <VaultSecurity session={vault.session} onLock={vault.lock} />
                ) : undefined
              }
              onImportFile={importFile}
              importSummary={summarizeImports(p)}
              dividendSync={
                <DividendSyncView
                  portfolio={p}
                  locked={workspace?.account.portfolios
                    .filter((entry) => entry.locked)
                    .map((entry) => entry.id)}
                  revision={revision}
                  busy={busy}
                  onSave={async (next, message, target) => {
                    await save(next, message, target ? { target: { id: target } } : {});
                  }}
                />
              }
            />
          </NavPanel>
          <NavPanel id="notifications" tab={tab}>
            {pageTip('notifications')}
            <NotificationsView
              notifications={allNotifications}
              busy={busy}
              onChange={updateNotifications}
              onBack={() => setTab('holdings')}
            />
          </NavPanel>
        </div>
        {locked ? (
          <p className="notice">
            This portfolio is locked. Unlock it in Settings → Portfolios to make
            changes.
          </p>
        ) : null}
        {importRefreshError ? (
          <p className="notice error">
            Your import is saved. {importRefreshError}{' '}
            <button
              className="secondary compact"
              onClick={() =>
                void refreshImported(p.companies.map((c) => c.ticker))
              }
            >
              Retry refresh
            </button>
          </p>
        ) : null}
        <footer>
          <div className="row">
            <span>All amounts in PKR · Private saved ledger</span>
          </div>
        </footer>
        {confirmDialog}
        <EncryptedRestoreDialog
          backup={encryptedRestore}
          onCancel={() => setEncryptedRestore(null)}
          onRestore={async (portfolio) => {
            await vault!.session.saveAccount(
              portfolio,
              vault!.session.revision,
              { replaceAll: true },
            );
            await load();
            setEncryptedRestore(null);
          }}
        />
        {ahlStatement && (
          <AhlImportDialog
            statement={ahlStatement.statement}
            fileName={ahlStatement.fileName}
            destination={destinationName}
            onViewActivity={() => setTab('history')}
            portfolio={p}
            revision={revision}
            busy={busy}
            onCancel={() => {
              importActive.current = false;
              importHash.current = undefined;
              setAhlStatement(null);
            }}
            onCommit={async (next, message) => {
              await save(next, message + unknownCostWarning(next));
            }}
          />
        )}
        {finqalabReview && (
          <FinqalabImportDialog
            rows={finqalabReview.rows}
            fileName={finqalabReview.fileName}
            destination={destinationName}
            onViewActivity={() => setTab('history')}
            portfolio={p}
            revision={revision}
            busy={busy}
            onCancel={() => {
              importActive.current = false;
              importHash.current = undefined;
              setFinqalabReview(null);
            }}
            onCommit={async (next, message) => {
              await save(next, message + unknownCostWarning(next));
            }}
          />
        )}
        {brokerReview && (
          <BrokerImportDialog
            statement={brokerReview.statement}
            fileName={brokerReview.fileName}
            destination={destinationName}
            onViewActivity={() => setTab('history')}
            portfolio={p}
            revision={revision}
            busy={busy}
            method={brokerReview.method}
            mappingReady={!!brokerReview.format}
            onCancel={() => {
              importActive.current = false;
              importHash.current = undefined;
              setBrokerReview(null);
            }}
            onCommit={async (next, message, broker) => {
              if (
                brokerReview.format &&
                !(next.brokerFormats ?? []).some(
                  (f) =>
                    f.signature === brokerReview.format!.signature &&
                    f.broker === broker,
                )
              )
                next.brokerFormats = [
                  ...(next.brokerFormats ?? []),
                  { ...brokerReview.format, broker },
                ];
              next.brokerFileHashes = [
                ...(next.brokerFileHashes ?? []),
                brokerReview.hash,
              ];
              await save(next, message + unknownCostWarning(next));
            }}
          />
        )}
        {ipoReview && (
          <IpoImportDialog
            items={ipoReview.items}
            fileName={ipoReview.fileName}
            destination={destinationName}
            onViewActivity={() => setTab('history')}
            portfolio={p}
            revision={revision}
            busy={busy}
            onCancel={() => {
              importActive.current = false;
              importHash.current = undefined;
              setIpoReview(null);
            }}
            onCommit={async (next, message) => {
              await save(next, message + unknownCostWarning(next));
            }}
          />
        )}
        <Dialog
          open={!!(trade || dividend || stockSplit)}
          onOpenChange={(open) => {
            if (!open) {
              closeTx('cancel');
            }
          }}
        >
          <DialogContent className="form-dialog tx-dialog">
            {(() => {
              const txP = isAll && txDestination ? transactionPortfolio() : p;
              const correcting = !!(
                editing ||
                editingDividend ||
                editingStockSplit
              );
              const t = trade,
                d = dividend,
                sp = stockSplit;
              const ticker =
                txType === 'dividend'
                  ? d?.ticker
                  : txType === 'split'
                    ? sp?.ticker
                    : t?.ticker;
              const owned =
                !!ticker && txP.companies.some((c) => c.ticker === ticker);
              const isTrade =
                txType === 'buy' || txType === 'sell' || txType === 'opening';
              const addNew =
                !correcting &&
                isTrade &&
                txType !== 'sell' &&
                !!ticker &&
                !owned &&
                /^[A-Z0-9]{2,12}$/.test(ticker);
              const date =
                (isTrade
                  ? t?.date
                  : txType === 'dividend'
                    ? d?.date
                    : sp?.date) ?? '';
              const title = correcting
                ? txType === 'dividend'
                  ? 'Correct dividend'
                  : txType === 'split'
                    ? 'Correct stock split'
                    : 'Correct transaction'
                : 'Add transaction';
              const description = {
                buy: 'Record the shares and actual price from your broker confirmation.',
                sell: 'Record the shares and actual price from your broker confirmation.',
                opening:
                  'Enter the original average purchase cost if known. The statement date remains the opening snapshot date.',
                dividend:
                  'Enter the per-share amount from your dividend notice. The gross amount is computed from the shares you held on the payment date.',
                split:
                  'A split or bonus issue changes the number of shares held before its effective date. Total purchase cost stays unchanged. A 1 for 4 bonus is 4 old shares becoming 5 new.',
              }[txType];
              const voidEntry = async () => {
                const ok = () =>
                  confirm({
                    title: `Void this ${editing ? 'entry' : editingDividend ? 'dividend record' : 'stock split'}?`,
                    description: 'Its audit record will remain.',
                    confirmLabel: 'Void',
                    destructive: true,
                  });
                if (editing) {
                  if (!(await ok())) return;
                  attempt(async () => {
                    const next = clone(txP);
                    next.trades.find((x) => x.id === editing)!.voided = true;
                    await save(
                      next,
                      'Entry voided.',
                      isAll ? { target: { id: txDestination } } : {},
                    );
                    closeTx();
                  });
                } else if (editingDividend) {
                  if (!(await ok())) return;
                  attempt(async () => {
                    const next = clone(txP);
                    next.dividends!.find(
                      (x) => x.id === editingDividend,
                    )!.voided = true;
                    await save(
                      next,
                      'Dividend record voided.',
                      isAll ? { target: { id: txDestination } } : {},
                    );
                    closeTx();
                  });
                } else if (editingStockSplit) {
                  if (!(await ok())) return;
                  attempt(async () => {
                    const next = clone(txP);
                    next.stockSplits!.find(
                      (x) => x.id === editingStockSplit,
                    )!.voided = true;
                    await save(
                      next,
                      'Stock split voided.',
                      isAll ? { target: { id: txDestination } } : {},
                    );
                    closeTx();
                  });
                }
              };
              return (
                <>
                  <DialogTitle>
                    {title}
                  </DialogTitle>
                  <DialogDescription>{description}</DialogDescription>
                  {workspace &&
                  workspace.account.portfolios.length > 1 &&
                  !correcting ? (
                    <label className="tx-destination">
                      Portfolio
                      <select
                        aria-label="Transaction portfolio"
                        value={txDestination}
                        disabled={busy}
                        required
                        onChange={(e) => {
                          setTxDestination(e.target.value);
                          patchTx({ ticker: '' });
                        }}
                      >
                        <option value="" disabled>
                          Choose portfolio
                        </option>
                        {workspace.account.portfolios.map((entry) => (
                          <option
                            key={entry.id}
                            value={entry.id}
                            disabled={entry.locked}
                          >
                            {entry.name}
                            {entry.locked ? ' · locked' : ''}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <form
                    onSubmit={(e) =>
                      attempt(() =>
                        txType === 'dividend'
                          ? recordDividend(e)
                          : txType === 'split'
                            ? recordStockSplit(e)
                            : record(e),
                      )
                    }
                  >
                    <fieldset
                      disabled={busy || locked || (isAll && !txDestination)}
                      className="tx-fields"
                    >
                      {!correcting && (
                        <fieldset className="tx-types">
                          <legend className="sr-only">Transaction type</legend>
                          {TX_TYPES.map((x) => (
                            <button
                              key={x.type}
                              type="button"
                              aria-pressed={txType === x.type}
                              className={
                                txType === x.type
                                  ? 'compact'
                                  : 'secondary compact'
                              }
                              onClick={() => switchTx(x.type)}
                            >
                              {x.label}
                            </button>
                          ))}
                        </fieldset>
                      )}
                      <div className="form-grid">
                        <div className="wide tx-field">
                          <span>Company</span>
                          <TickerPicker
                            key={txType}
                            value={ticker ?? ''}
                            companies={txP.companies}
                            allowNew={
                              !correcting && isTrade && txType !== 'sell'
                            }
                            disabled={correcting && !isTrade}
                            onChange={(v) => patchTx({ ticker: v })}
                            onPick={setTxHint}
                          />
                        </div>
                        {addNew && (
                          <div className="wide tx-newco">
                            <p>
                              <b>Add {ticker} to your companies</b>
                              <span>
                                {' '}
                                It is not in your portfolio yet. Its name and
                                sector come from the shared PSX company
                                directory; the company and this entry are saved
                                together.
                              </span>
                            </p>
                            {txHinted ? (
                              <p className="muted">
                                Name{txHint.sector ? ' and sector' : ''} taken
                                from the PSX company list.
                                {txHint.sector
                                  ? ''
                                  : ' Its sector is not verified yet, so choose it below.'}
                              </p>
                            ) : (
                              <CompanyLookupNote
                                lookup={txLookup}
                                ticker={ticker ?? ''}
                              />
                            )}
                            <div className="form-grid">
                              <label>
                                Company name
                                <input
                                  readOnly
                                  value={txResolved?.name ?? ''}
                                  placeholder="Found from the PSX directory"
                                />
                              </label>
                              <label>
                                Sector
                                {txHinted && !txHint.sector ? (
                                  <select
                                    value={txSector}
                                    required
                                    onChange={(e) => setTxSector(e.target.value)}
                                  >
                                    <option value="" disabled>
                                      Select sector
                                    </option>
                                    {[...SECTORS].sort().map((sector) => (
                                      <option key={sector} value={sector}>
                                        {sector}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    readOnly
                                    value={txResolved?.sector ?? ''}
                                    placeholder="Found from the PSX directory"
                                  />
                                )}
                              </label>
                            </div>
                          </div>
                        )}
                        <label>
                          {txType === 'opening'
                            ? 'Opening snapshot date'
                            : txType === 'dividend'
                              ? 'Payment date'
                              : txType === 'split'
                                ? 'Effective date'
                                : 'Trade date'}
                          <input
                            type="date"
                            max={today()}
                            required
                            value={date}
                            onChange={(e) => patchTx({ date: e.target.value })}
                          />
                        </label>
                        {isTrade && t && !correcting && txType !== 'opening' && (
                          <TradePriceAutofill
                            ticker={ticker ?? ''}
                            date={date}
                            onPrice={(price) =>
                              setTrade(
                                (x) =>
                                  x &&
                                  x.ticker === ticker &&
                                  x.date === date
                                    ? { ...x, price }
                                    : x,
                              )
                            }
                          />
                        )}
                        {isTrade && t && (
                          <>
                            <label>
                              Number of shares
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                step="1"
                                required
                                value={t.shares || ''}
                                onChange={(e) =>
                                  setTrade({
                                    ...t,
                                    shares: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            <label>
                              {txType === 'opening'
                                ? 'Average cost per share (optional)'
                                : 'Price per share (PKR)'}
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0.0001"
                                step="any"
                                required={txType !== 'opening'}
                                value={t.price ?? ''}
                                onChange={(e) =>
                                  setTrade({
                                    ...t,
                                    price:
                                      e.target.value === ''
                                        ? null
                                        : Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            <label>
                              Fees (PKR)
                              <input
                                type="number"
                                inputMode="decimal"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={t.fees || ''}
                                onChange={(e) =>
                                  setTrade({
                                    ...t,
                                    fees: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            {(txType === 'buy' || txType === 'sell') && (
                              <FeeEstimate shares={t.shares} price={Number(t.price) || 0} onApply={(fees) => setTrade({ ...t, fees })} />
                            )}
                            {txType === 'buy' && (
                              <label>
                                SIP month (optional)
                                <input
                                  type="month"
                                  value={t.month}
                                  onChange={(e) =>
                                    setTrade({ ...t, month: e.target.value })
                                  }
                                />
                              </label>
                            )}
                          </>
                        )}
                        {txType === 'dividend' && d && (
                          <label>
                            Dividend per share (PKR)
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="any"
                              required
                              value={d.perShare || ''}
                              onChange={(e) =>
                                setDividend({
                                  ...d,
                                  perShare: Number(e.target.value),
                                })
                              }
                            />
                          </label>
                        )}
                        {txType === 'split' && sp && (
                          <>
                            <label>
                              Old shares
                              <input
                                type="number"
                                inputMode="numeric"
                                min="1"
                                step="1"
                                required
                                placeholder="e.g. 4"
                                value={sp.oldShares || ''}
                                onChange={(e) =>
                                  setStockSplit({
                                    ...sp,
                                    oldShares: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                            <label>
                              New shares
                              <input
                                type="number"
                                inputMode="numeric"
                                min={sp.oldShares + 1}
                                step="1"
                                required
                                placeholder="e.g. 5"
                                value={sp.newShares || ''}
                                onChange={(e) =>
                                  setStockSplit({
                                    ...sp,
                                    newShares: Number(e.target.value),
                                  })
                                }
                              />
                            </label>
                          </>
                        )}
                        <label className="wide">
                          Note
                          <textarea
                            maxLength={2000}
                            placeholder={
                              txType === 'split'
                                ? 'For example: 25% bonus, or face value changed from PKR 10 to PKR 2.'
                                : undefined
                            }
                            value={
                              (isTrade
                                ? t?.note
                                : txType === 'dividend'
                                  ? d?.note
                                  : sp?.note) ?? ''
                            }
                            onChange={(e) => patchTx({ note: e.target.value })}
                          />
                        </label>
                      </div>
                      {isTrade && t && (
                        <p>
                          {txType === 'opening' && t.price === null
                            ? 'Cost remains unknown.'
                            : t.shares > 0 && t.price !== null
                              ? `${t.shares.toLocaleString('en-PK')} shares × ${money(t.price)} = ${money(t.shares * t.price)}. Cash ${txType === 'sell' ? 'received' : txType === 'opening' ? 'cost' : 'invested'}: ${money(t.shares * t.price + (txType === 'sell' ? -t.fees : t.fees))}${t.fees ? ' incl. fees' : ''}`
                              : 'Enter shares and price to see the cash total.'}
                        </p>
                      )}
                      {txType === 'dividend' &&
                        d &&
                        (() => {
                          const shares = d.ticker
                            ? sharesHeldOn(txP, d.ticker, d.date)
                            : 0;
                          const gross = round((d.perShare ?? 0) * shares);
                          const rate = txP.taxProfile
                            ? txP.taxProfile.filerStatus === 'filer'
                              ? 0.15
                              : 0.3
                            : null;
                          return (
                            <p>
                              {shares} shares held on {d.date} · Gross{' '}
                              {money(gross)}
                              {rate === null
                                ? ' · Set your filer status in Settings to estimate tax.'
                                : ` · Tax ${money(round(gross * rate))} · Net ${money(round(gross * (1 - rate)))}`}
                            </p>
                          );
                        })()}
                      {txType === 'split' &&
                        sp &&
                        (() => {
                          if (
                            !sp.ticker ||
                            sp.oldShares <= 0 ||
                            sp.newShares <= 0
                          )
                            return (
                              <p className="muted">
                                Pick a company and enter the old and new share
                                counts to see a preview.
                              </p>
                            );
                          try {
                            const base = clone(txP);
                            if (editingStockSplit) {
                              const old = (base.stockSplits ?? []).find(
                                (x) => x.id === editingStockSplit,
                              );
                              if (old) old.voided = true;
                            }
                            const before = sharesHeldBefore(
                              base,
                              sp.ticker,
                              sp.date,
                            );
                            const after =
                              (before * sp.newShares) / sp.oldShares;
                            const preview = clone(base);
                            preview.stockSplits ??= [];
                            preview.stockSplits.push(sp);
                            validate(preview);
                            const result = holdings(preview).find(
                              (x) => x.ticker === sp.ticker,
                            );
                            return (
                              <div className="mini-stat split-preview">
                                <span>Preview</span>
                                <b>
                                  {before.toLocaleString()} →{' '}
                                  {after.toLocaleString()} shares on {sp.date}
                                </b>
                                <small>
                                  Current:{' '}
                                  {result?.shares.toLocaleString() ?? '—'}{' '}
                                  shares · Total cost{' '}
                                  {result?.cost === null
                                    ? 'unknown'
                                    : money(result?.cost ?? null)}{' '}
                                  · Average{' '}
                                  {result?.average === null
                                    ? 'unknown'
                                    : money(result?.average ?? null)}
                                </small>
                              </div>
                            );
                          } catch (error) {
                            return (
                              <p className="notice error">
                                {error instanceof Error
                                  ? error.message
                                  : String(error)}
                              </p>
                            );
                          }
                        })()}
                      <div className="row tx-actions">
                        <button
                          disabled={
                            busy ||
                            (addNew && !txCompanyReady)
                          }
                          type="submit"
                          onClick={() => {
                            addAnother.current = false;
                          }}
                        >
                          {txType === 'sell'
                            ? 'Save sale'
                            : txType === 'dividend'
                              ? 'Save dividend'
                              : txType === 'split'
                                ? 'Save stock split'
                                : 'Save entry'}
                        </button>
                        {!correcting && (txType === 'buy' || txType === 'sell') && (
                          <button
                            className="secondary"
                            type="submit"
                            disabled={busy || (addNew && !txCompanyReady)}
                            onClick={() => {
                              addAnother.current = true;
                            }}
                          >
                            Save and add another
                          </button>
                        )}
                        {correcting && (
                          <button
                            className="secondary"
                            type="button"
                            disabled={busy}
                            onClick={voidEntry}
                          >
                            Void entry
                          </button>
                        )}
                      </div>
                    </fieldset>
                  </form>
                </>
              );
            })()}
          </DialogContent>
        </Dialog>
        <Dialog
          open={!!receipt}
          onOpenChange={(open) => {
            if (!open) setReceipt(null);
          }}
        >
          <DialogContent className="form-dialog">
            <DialogTitle>Mark dividend as received</DialogTitle>
            <DialogDescription>
              Confirm that the cash arrived. Leave the amounts blank to keep
              PSX&apos;s expected figure with estimated tax, or enter what your
              broker / CDC statement shows.
            </DialogDescription>
            {receipt && (
              <form onSubmit={(e) => attempt(() => confirmReceipt(e))}>
                <div className="form-grid">
                  <label>
                    Company symbol
                    <input disabled value={receipt.dividend.ticker} />
                  </label>
                  <label>
                    Payment date
                    <input
                      type="date"
                      required
                      max={today()}
                      value={receipt.paymentDate}
                      onChange={(e) =>
                        setReceipt({ ...receipt, paymentDate: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Actual gross amount (PKR, optional)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={receipt.gross}
                      onChange={(e) =>
                        setReceipt({ ...receipt, gross: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Tax withheld (PKR, optional)
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={receipt.tax}
                      onChange={(e) =>
                        setReceipt({ ...receipt, tax: e.target.value })
                      }
                    />
                  </label>
                </div>
                <div className="row">
                  <button disabled={busy} type="submit">
                    Mark received
                  </button>
                </div>
              </form>
            )}
          </DialogContent>
        </Dialog>
        <Dialog
          open={!!company}
          onOpenChange={(open) => {
            if (!open) {
              setCompany(null);
              setCreatingCompany(false);
            }
          }}
        >
          <DialogContent className="form-dialog">
            <DialogTitle>Company & SIP settings</DialogTitle>
            <DialogDescription>
              Targets are long-term portfolio weights. Confirm screening
              separately from AI analysis.
            </DialogDescription>
            {company && (
              <form onSubmit={(e) => attempt(() => saveCompany(e))}>
                <div className="form-grid">
                  <label>
                    PSX symbol
                    <input
                      required
                      pattern="[A-Z0-9]{2,12}"
                      value={company.ticker}
                      readOnly={!creatingCompany}
                      onChange={(e) =>
                        setCompany({
                          ...company,
                          ticker: e.target.value.toUpperCase(),
                        })
                      }
                    />
                  </label>
                  <label>
                    Company name
                    {creatingCompany ? (
                      <input
                        readOnly
                        value={
                          lookupReady(companyLookup, company.ticker)
                            ? company.name
                            : ''
                        }
                        placeholder="Found from the PSX directory"
                      />
                    ) : (
                      <input
                        required
                        maxLength={150}
                        value={company.name}
                        onChange={(e) =>
                          setCompany({ ...company, name: e.target.value })
                        }
                      />
                    )}
                  </label>
                  <label>
                    Sector
                    {creatingCompany ? (
                      <input
                        readOnly
                        value={
                          lookupReady(companyLookup, company.ticker)
                            ? company.sector
                            : ''
                        }
                        placeholder="Found from the PSX directory"
                      />
                    ) : (
                      <select
                        required
                        value={company.sector ?? ''}
                        onChange={(e) =>
                          setCompany({
                            ...company,
                            sector: e.target.value,
                          })
                        }
                      >
                        <option value="" disabled>
                          Select sector
                        </option>
                        {Array.from(
                          new Set([
                            ...SECTORS,
                            ...sectorsInUse,
                            ...(company.sector ? [company.sector] : []),
                          ]),
                        )
                          .sort()
                          .map((sector) => (
                            <option key={sector} value={sector}>
                              {sector}
                            </option>
                          ))}
                      </select>
                    )}
                  </label>
                  {creatingCompany && (
                    <div className="wide">
                      <CompanyLookupNote
                        lookup={companyLookup}
                        ticker={company.ticker}
                      />
                    </div>
                  )}
                  <label>
                    Target weight (%)
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="0.1"
                      required
                      value={company.target}
                      onChange={(e) =>
                        setCompany({
                          ...company,
                          target: Number(e.target.value),
                        })
                      }
                    />
                  </label>
                  <label>
                    Face value (Rs)
                    <input
                      type="number"
                      min="0.01"
                      max="1000"
                      step="0.01"
                      placeholder="10"
                      value={company.faceValue ?? ''}
                      onChange={(e) =>
                        setCompany({
                          ...company,
                          faceValue: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                          // A value typed here is the account's own, no longer an assumption.
                          faceValueAssumed: undefined,
                        })
                      }
                    />
                  </label>
                  <label>
                    Screening effective date
                    <input
                      type="date"
                      max={today()}
                      value={company.screenDate}
                      onChange={(e) =>
                        setCompany({ ...company, screenDate: e.target.value })
                      }
                    />
                  </label>
                  <label className="check-row wide">
                    <Checkbox
                      checked={company.approved}
                      onCheckedChange={(v) =>
                        setCompany({ ...company, approved: !!v })
                      }
                    />{' '}
                    Enable new SIP purchases under the recorded Shariah screen
                  </label>
                  <label className="wide">
                    Research / screening note
                    <textarea
                      maxLength={2000}
                      value={company.note}
                      onChange={(e) =>
                        setCompany({ ...company, note: e.target.value })
                      }
                    />
                  </label>
                </div>
                <p className="muted">
                  {creatingCompany
                    ? 'Enter the PSX symbol; the company name and sector come from the shared PSX company directory and cannot be edited.'
                    : 'This existing symbol has already been created in your portfolio.'}{' '}
                  Screens older than 183 days pause new allocations. Total
                  targets must equal 100%; calculator caps new exposure at 20%
                  per company.
                </p>
                <button
                  disabled={
                    busy ||
                    (creatingCompany &&
                      !lookupReady(companyLookup, company.ticker))
                  }
                >
                  Save company
                </button>
              </form>
            )}
          </DialogContent>
        </Dialog>
        <Dialog
          open={!!renaming}
          onOpenChange={(open) => {
            if (!open) setRenaming(null);
          }}
        >
          <DialogContent className="form-dialog">
            <DialogTitle>Change PSX symbol</DialogTitle>
            <DialogDescription>
              Use this when a company is listed under a new symbol, for example
              WPFL became WAHDAT after its IPO. All of its trades, splits and
              dividends move to the new symbol.
            </DialogDescription>
            {renaming && (
              <form onSubmit={(e) => attempt(() => saveTickerRename(e))}>
                <label>
                  Current symbol
                  <input readOnly value={renaming.from} />
                </label>
                <label>
                  New symbol
                  <input
                    required
                    autoFocus
                    pattern="[A-Z0-9]{2,12}"
                    value={renaming.to}
                    onChange={(e) =>
                      setRenaming({
                        ...renaming,
                        to: e.target.value.toUpperCase(),
                      })
                    }
                  />
                </label>
                <p className="muted">
                  The new symbol must exist in the PSX company directory.
                </p>
                <button disabled={busy || !renaming.to}>Change symbol</button>
              </form>
            )}
          </DialogContent>
        </Dialog>
        <Dialog open={namedAction} onOpenChange={setNamedAction}>
          <DialogContent className="form-dialog">
            <DialogTitle>Choose a portfolio</DialogTitle>
            <DialogDescription>
              Open a portfolio to change its companies or SIP settings.
            </DialogDescription>
            <div className="portfolio-action-choices">
              {workspace?.account.portfolios.map((part) => (
                <button
                  key={part.id}
                  className="secondary"
                  disabled={part.locked}
                  onClick={() => workspace.choose(part.id)}
                >
                  {part.name}
                  {part.locked ? ' · locked' : ''}
                </button>
              ))}
            </div>
          </DialogContent>
        </Dialog>
        <TargetsEditor
          portfolio={p}
          open={targetsOpen}
          busy={busy}
          onOpenChange={setTargetsOpen}
          onSave={(next, message) => save(next, message)}
        />
        <Dialog
          open={!!quoteTicker}
          onOpenChange={(open) => {
            if (!open) setQuoteTicker('');
          }}
        >
          <DialogContent>
            <DialogTitle>{quoteTicker} price</DialogTitle>
            <DialogDescription>
              Enter a verified market price and its actual date.
            </DialogDescription>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                attempt(async () => {
                  await save({
                    ...p,
                    quotes: {
                      ...p.quotes,
                      [quoteTicker]: {
                        price: Number(quotePrice),
                        date: quoteDate,
                        asOf: quoteDate + ' · manually entered',
                        manual: true,
                        source: 'https://dps.psx.com.pk/company/' + quoteTicker,
                        fetchedAt: new Date().toISOString(),
                      },
                    },
                  });
                  setQuoteTicker('');
                });
              }}
            >
              <label>
                Price per share (PKR)
                <input
                  required
                  type="number"
                  min="0.0001"
                  step="any"
                  value={quotePrice}
                  onChange={(e) => setQuotePrice(e.target.value)}
                />
              </label>
              <label>
                Quote date
                <input
                  required
                  type="date"
                  max={today()}
                  value={quoteDate}
                  onChange={(e) => setQuoteDate(e.target.value)}
                />
              </label>
              <p>
                <a
                  target="_blank"
                  rel="noreferrer"
                  href={'https://dps.psx.com.pk/company/' + quoteTicker}
                >
                  Check official PSX quote ↗
                </a>
              </p>
              <button disabled={busy}>Save manual price</button>
            </form>
          </DialogContent>
        </Dialog>
      </main>
      <Toaster />
    </CompanyNavProvider>
  );
}
