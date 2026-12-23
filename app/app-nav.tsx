'use client';
// Page navigation for the signed-in app. These are pages with URLs, so they are links in a <nav> landmark (not
// ARIA tabs): new-tab and middle-click work, screen readers hear "link, current page". Plain clicks are still
// handled in-app, so the page does not reload and the vault stays unlocked.
import { Fragment, useEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import { Ellipsis, Plus } from 'lucide-react';
import { flushSync } from 'react-dom';
import { preloadTab } from './lazy-panels';

export type NavItem = {
  tab: string;
  href: string;
  label: string;
  icon: ReactNode;
  title?: string;
  /** A small tag next to the label (Beta, Admin). */
  badge?: string;
  /** Left out of the phone's bottom bar (reachable from More). */
  extra?: boolean;
  /** Heading drawn above this item in the sidebar. */
  section?: string;
  /** Other tabs this item stays highlighted for (the plan pages). */
  group?: string[];
};

/** Page names for document.title and each view's heading. */
export const PAGE_TITLES: Record<string, string> = {
  home: 'Dashboard',
  holdings: 'Holdings',
  reports: 'Analytics',
  income: 'Income',
  rebalance: 'Rebalance',
  'sip-plan': 'Target plan',
  'sip-tracker': 'SIP Blueprint',
  future: 'Future you',
  zakat: 'Zakat',
  feedback: 'Feedback',
  history: 'Activity',
  sip: 'Monthly Picks',
  settings: 'Settings',
  notifications: 'Notifications',
  company: 'Company',
  fund: 'Mutual fund',
  metal: 'Gold and silver',
  currency: 'Foreign currency',
  plan: 'Savings plan',
  'research-desk': 'Research desk',
  'ai-lab': 'AI Lab',
};

/** Runs a state update inside a View Transition when the browser has them and motion is allowed. */
export function withViewTransition(update: () => void) {
  const doc = document as Document & {
    startViewTransition?: (callback: () => void) => unknown;
  };
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduce) return update();
  doc.startViewTransition(() => flushSync(update));
}

export function AppNav({
  items,
  active,
  onNavigate,
  onAdd,
  addDisabled,
  onMore,
  moreActive,
}: {
  items: NavItem[];
  active: string;
  onNavigate: (tab: string) => void;
  /** The raised add button in the middle of the phone's bottom bar. */
  onAdd?: () => void;
  addDisabled?: boolean;
  /** The phone's "More" slot at the end of the bottom bar: opens the pages and account actions that do not fit. */
  onMore?: () => void;
  moreActive?: boolean;
}) {
  function onClick(e: MouseEvent<HTMLAnchorElement>, tab: string) {
    // New-tab and new-window gestures belong to the browser.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    withViewTransition(() => onNavigate(tab));
  }
  return (
    <nav data-slot="side-nav" className="side-nav" aria-label="Main" data-tour="pages">
      {items.map((item) => {
        const current = item.tab === active || !!item.group?.includes(active);
        return (
          <Fragment key={item.tab}>
            {item.section && <span className="side-section">{item.section}</span>}
            <a
              href={item.href}
              data-active={current ? '' : undefined}
              data-extra={item.extra ? '' : undefined}
              data-tip={item.label}
              aria-current={current ? 'page' : undefined}
              title={item.title}
              className="side-link"
              onClick={(e) => onClick(e, item.tab)}
              onPointerEnter={() => preloadTab(item.tab)}
              onFocus={() => preloadTab(item.tab)}
            >
              {item.icon}
              <span className="side-label">{item.label}</span>
              {item.badge && <span className="nav-badge">{item.badge}</span>}
            </a>
          </Fragment>
        );
      })}
      {onAdd && (
        <button type="button" data-slot="nav-add" className="nav-add" data-tour="add" aria-label="Add transaction" disabled={addDisabled} onClick={onAdd}>
          <Plus aria-hidden="true" />
        </button>
      )}
      {onMore && (
        <button
          type="button"
          data-slot="nav-more"
          className="nav-more"
          data-tour="profile"
          aria-haspopup="dialog"
          aria-expanded={moreActive ? true : undefined}
          onClick={onMore}
        >
          <Ellipsis aria-hidden="true" />
          <span>More</span>
        </button>
      )}
    </nav>
  );
}

/** One page of the app. Renders only while active, with an h1 that screen readers and focus can land on. */
export function NavPanel({
  id,
  tab,
  children,
}: {
  id: string;
  tab: string;
  children: ReactNode;
}) {
  if (id !== tab) return null;
  return (
    <div className="page">
      <h1 className="sr-only" tabIndex={-1} data-page-heading>
        {PAGE_TITLES[id] ?? 'Sipwise'}
      </h1>
      {children}
    </div>
  );
}

/**
 * In-app navigation does not change document.title or move focus, so screen reader users get no signal that the
 * page changed. Call once with the active tab (and a detail such as the ticker on a company page).
 */
export function useRouteMeta(tab: string, detail?: string) {
  const first = useRef(true);
  useEffect(() => {
    const page = PAGE_TITLES[tab] ?? 'Sipwise';
    document.title = detail ? `${detail} · ${page} | Sipwise` : `${page} | Sipwise`;
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector<HTMLElement>('[data-page-heading]')?.focus({ preventScroll: true });
  }, [tab, detail]);
}

export const PLAN_GROUP = ['sip-tracker', 'future', 'sip'] as const;

/** The switch at the top of the three planning pages: SIP Blueprint, Future you, Monthly Picks. */
export function PlanTabs({ active, showPicks, onNavigate }: { active: string; showPicks: boolean; onNavigate: (tab: string) => void }) {
  const items = [
    { tab: 'sip-tracker', label: 'SIP Blueprint', href: '/sip-tracker' },
    { tab: 'future', label: 'Future you', href: '/future' },
    ...(showPicks ? [{ tab: 'sip', label: 'Monthly Picks', href: '/sip' }] : []),
  ];
  return (
    <nav className="plan-tabs" aria-label="Plan">
      {items.map((i) => (
        <a
          key={i.tab}
          href={i.href}
          aria-current={i.tab === active ? 'page' : undefined}
          onClick={(e) => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            withViewTransition(() => onNavigate(i.tab));
          }}
        >
          {i.label}
        </a>
      ))}
    </nav>
  );
}
