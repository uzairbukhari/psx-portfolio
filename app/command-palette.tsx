'use client';
// Ctrl/Cmd + K: jump to a page, holding or any PSX company, run an action, or type a transaction ("buy 100 MEBL 320")
// and open it filled in. The company directory is public data and only the typed text is sent; typed transactions are
// recognised on this device and never sent.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Building2, Coins, CornerDownLeft, Landmark, PiggyBank, WalletCards } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { searchItems, KIND_LABEL, type SearchItem, type SearchKind } from '@/lib/global-search';
import { describeQuick, parseQuickLine, quickType, type QuickRow } from '@/lib/quick-entry';

export type PaletteAction = {
  id: string;
  label: string;
  hint?: string;
  icon: ReactNode;
  /** Extra words that find it. */
  words?: string;
  shortcut?: string;
  group: 'Actions' | 'Go to' | 'Portfolios';
  run: () => void;
};

const KIND_ICON: Record<SearchKind, ReactNode> = {
  company: <Building2 aria-hidden="true" />,
  fund: <Landmark aria-hidden="true" />,
  metal: <Coins aria-hidden="true" />,
  currency: <WalletCards aria-hidden="true" />,
  plan: <PiggyBank aria-hidden="true" />,
};
type Hit = { ticker: string; name: string; sector?: string };

export default function CommandPalette({
  open,
  onOpenChange,
  items,
  actions,
  today,
  onPick,
  onQuick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: SearchItem[];
  actions: PaletteAction[];
  today: string;
  onPick: (item: SearchItem) => void;
  /** A typed transaction; absent when nothing can be added (locked). */
  onQuick?: (row: QuickRow) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="palette" showCloseButton={false}>
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        <DialogDescription className="sr-only">Find a holding, a company or a page, or type a transaction.</DialogDescription>
        {/* Mounted per opening, so it always starts empty. */}
        {open && <Body items={items} actions={actions} today={today} onPick={onPick} onQuick={onQuick} close={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function Body({
  items,
  actions,
  today,
  onPick,
  onQuick,
  close,
}: {
  items: SearchItem[];
  actions: PaletteAction[];
  today: string;
  onPick: (item: SearchItem) => void;
  onQuick?: (row: QuickRow) => void;
  close: () => void;
}) {
  const [query, setQuery] = useState('');
  const [directory, setDirectory] = useState<{ q: string; hits: Hit[] }>({ q: '', hits: [] });
  const list = useRef<HTMLDivElement>(null);
  const q = query.trim();
  // A line that starts with a transaction word is an entry, not a company search.
  const typed = q.includes(' ') && quickType(q.split(' ')[0]) !== null;
  useEffect(() => {
    if (q.length < 2 || typed) return;
    let live = true;
    const timer = window.setTimeout(() => {
      fetch(`/api/companies/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? (r.json() as Promise<{ companies?: Hit[] }>) : { companies: [] }))
        .then((body) => live && setDirectory({ q, hits: body.companies ?? [] }))
        .catch(() => live && setDirectory({ q, hits: [] }));
    }, 180);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [q, typed]);
  useEffect(() => {
    list.current?.scrollTo({ top: 0 });
  }, [q]);

  const found = useMemo(() => {
    if (!q) return items.filter((i) => i.owned).slice(0, 6);
    if (typed) return [];
    const extra: SearchItem[] =
      directory.q === q
        ? directory.hits.map((h) => ({ kind: 'company', key: h.ticker, label: h.name, sub: [h.ticker, h.sector].filter(Boolean).join(' · ') }))
        : [];
    return searchItems([...items, ...extra], q, 6);
  }, [items, directory, q, typed]);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return actions.filter((a) => {
      const hay = `${a.label} ${a.words ?? ''} ${a.group}`.toLowerCase();
      return words.every((w) => hay.includes(w));
    });
  }, [actions, q]);
  const quick = typed && onQuick ? parseQuickLine(q, today) : null;
  const run = (fn: () => void) => () => {
    close();
    fn();
  };
  const holdings = found.length > 0 && (
    <CommandGroup heading={q ? 'Holdings and companies' : 'Your holdings'}>
      {found.map((i) => (
        <CommandItem key={`${i.kind}:${i.key}`} value={`${i.kind}:${i.key}`} onSelect={run(() => onPick(i))}>
          {KIND_ICON[i.kind]}
          <span className="palette-label">{i.label}</span>
          <small>{i.kind === 'company' ? i.sub : i.sub || KIND_LABEL[i.kind]}</small>
        </CommandItem>
      ))}
    </CommandGroup>
  );
  const groups = (['Actions', 'Go to', 'Portfolios'] as const).map((g) => {
    const list = shown.filter((a) => a.group === g);
    return list.length ? (
      <CommandGroup key={g} heading={g}>
        {list.map((a) => (
          <CommandItem key={a.id} value={a.id} onSelect={run(a.run)}>
            {a.icon}
            <span className="palette-label">{a.label}</span>
            {a.hint && <small>{a.hint}</small>}
            {a.shortcut && <kbd>{a.shortcut}</kbd>}
          </CommandItem>
        ))}
      </CommandGroup>
    ) : null;
  });
  return (
    <Command shouldFilter={false} label="Search and commands">
      <CommandInput value={query} onValueChange={setQuery} placeholder="Search, or type buy 100 MEBL 320" />
      <CommandList ref={list}>
        {quick?.ok && (
          <CommandGroup heading="New transaction">
            <CommandItem value="quick" onSelect={run(() => onQuick!(quick.row))}>
              <CornerDownLeft aria-hidden="true" />
              <span className="palette-label">{describeQuick(quick.row)}</span>
              <small>Review and save</small>
            </CommandItem>
          </CommandGroup>
        )}
        {quick && !quick.ok && <p className="palette-hint">{quick.error}</p>}
        {!quick && <CommandEmpty>Nothing matches “{q}”.</CommandEmpty>}
        {q ? holdings : null}
        {groups}
        {q ? null : holdings}
      </CommandList>
      <footer className="palette-foot">
        <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
        <span><kbd>↵</kbd> open</span>
        <span><kbd>esc</kbd> close</span>
        <span className="palette-tip"><ArrowRight size={12} aria-hidden="true" /> sell 50 LUCK 1200 yesterday</span>
      </footer>
    </Command>
  );
}
