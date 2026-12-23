'use client';
// The bar above every page: page title, search and commands, the two display switches, price refresh, notifications and Add.
import type { ReactNode } from 'react';
import { Check, Eye, EyeOff, Plus, RefreshCw, Search } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { DISPLAY_CURRENCIES, type DisplayCurrency } from '@/lib/money-display';
import type { DisplayPrefs } from './use-display-prefs';

const CURRENCY_LABEL: Record<DisplayCurrency, string> = {
  PKR: 'Pakistani rupee',
  USD: 'US dollar',
  AED: 'UAE dirham',
  SAR: 'Saudi riyal',
};

export const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export function TopBar({
  title,
  portfolio,
  lead,
  display,
  busy,
  onSearch,
  onRefresh,
  onAdd,
  bell,
  account,
}: {
  title: string;
  /** The portfolio picker, shown here on phones (the sidebar has it on wide screens). */
  portfolio?: ReactNode;
  /** Replaces the title (the month picker of the target plan). */
  lead?: ReactNode;
  display: DisplayPrefs;
  busy: boolean;
  onSearch: () => void;
  onRefresh: () => void;
  onAdd?: () => void;
  bell: ReactNode;
  /** The account button on phones, where there is no sidebar. */
  account: ReactNode;
}) {
  return (
    <div className="topbar">
      {portfolio && <div className="topbar-portfolio" data-tour="portfolios">{portfolio}</div>}
      {lead ?? <b className="topbar-title">{title}</b>}
      <button type="button" data-slot="topbar-search" className="topbar-search" onClick={onSearch} aria-label="Search and commands">
        <Search size={15} aria-hidden="true" />
        <span>Search or type a command</span>
        <kbd>{isMac() ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <div className="topbar-actions">
        <DropdownMenu>
          <DropdownMenuTrigger data-slot="topbar-btn" className="topbar-btn topbar-currency" aria-label={`Display currency, ${display.currency}`}>
            {display.currency}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="topbar-menu">
            {DISPLAY_CURRENCIES.map((c) => (
              <DropdownMenuItem key={c} onClick={() => display.setCurrency(c)}>
                <b>{c}</b>
                <span className="muted">{CURRENCY_LABEL[c]}</span>
                {c === display.currency && <Check size={15} aria-hidden="true" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          type="button"
          data-slot="topbar-btn"
          className="topbar-btn"
          aria-pressed={display.hidden}
          aria-label={display.hidden ? 'Show balances' : 'Hide balances'}
          title={display.hidden ? 'Show balances (H)' : 'Hide balances (H)'}
          onClick={display.toggleHidden}
        >
          {display.hidden ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
        </button>
        <button type="button" data-slot="topbar-btn" className="topbar-btn topbar-refresh" disabled={busy} aria-label="Refresh prices" title="Refresh prices" onClick={onRefresh}>
          <RefreshCw size={16} className={busy ? 'spin' : undefined} aria-hidden="true" />
        </button>
        {bell}
        {onAdd && (
          <button type="button" data-slot="topbar-add" className="topbar-add" data-tour="add" disabled={busy} aria-label="Add transaction" title="Add transaction (N)" onClick={onAdd}>
            <Plus size={16} aria-hidden="true" />
            <span>Add</span>
          </button>
        )}
        {account}
      </div>
    </div>
  );
}
