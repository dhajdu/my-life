'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ChevronRight, ChevronsLeft, ChevronsRight, ChevronsUpDown, LayoutGrid, LogOut, Menu, Search, X } from 'lucide-react';
import { setPin } from '@/app/life/(app)/nav-actions';
import AllPages from './AllPages';
import QuickJump from './QuickJump';
import { ALL_PAGES, ALWAYS, AREAS, FOLD_COOKIE, areaOf, pageAt, type Page } from './nav';

// The /life sidebar, after Rentwest's (rentwest.app, "Rentwest sidebar: Team
// and Admin", 2 Dec 2026): the mark and search (a page, or a question for
// Ask) at the head; Today, The One Thing and Travel; the pinned pages; the areas, one open at a time; All pages; the account at
// the foot. A tab on its edge (or ⌘\) folds it to icons, where each area is a
// flyout. On a phone it is the drawer the top bar's menu opens.

// ── Pins, kept in nav_pins and shared with the app's More screen ─────────────
function usePins(initial: string[]): [string[], (href: string) => void] {
  const [raw, setRaw] = useState(initial);
  const pins = useMemo(() => raw.filter((h) => ALL_PAGES.some((p) => p.href === h) && !ALWAYS.some((p) => p.href === h)), [raw]);
  const toggle = useCallback((href: string) => {
    const on = !raw.includes(href);
    setRaw(on ? [...raw, href] : raw.filter((h) => h !== href));
    setPin(href, on).catch(() => setRaw(raw));
  }, [raw]);
  return [pins, toggle];
}

// The mark: the ladder, with the one thing at the top of it.
function Mark() {
  return (
    <svg className="life-brand-mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden>
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path d="M11.5 9.5v14M20.5 9.5v14" stroke="var(--life-navy)" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M11.5 15h9M11.5 20.5h9" stroke="var(--life-navy)" strokeWidth="2.2" strokeLinecap="round" opacity="0.4" />
      <circle cx="16" cy="9.5" r="2.7" fill="var(--life-navy)" />
    </svg>
  );
}

/** A name beside an icon, shown on hover and keyboard focus when the sidebar is folded. */
function Tip({ label, kbd, children }: { label: string; kbd?: string; children: React.ReactNode }) {
  return (
    <span className="life-tipw">
      {children}
      <span className="life-tip" aria-hidden>{label}{kbd && <kbd className="life-tip-kbd">{kbd}</kbd>}</span>
    </span>
  );
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const noSubscribe = () => () => {};

export default function Sidebar({ ownerName, initialFolded, initialPins }: { ownerName: string | null; initialFolded: boolean; initialPins: string[] }) {
  const path = usePathname() ?? '';
  const here = pageAt(path);
  const hereArea = areaOf(here?.href);
  const [pins, togglePin] = usePins(initialPins);
  const mac = useSyncExternalStore(noSubscribe, isMac, () => true);

  // Folded or open: remembered in a cookie so the next page is drawn the same.
  const [folded, setFolded] = useState(initialFolded);
  const fold = useCallback((v: boolean) => {
    setFolded(v);
    document.cookie = `${FOLD_COOKIE}=${v ? 1 : 0}; path=/life; max-age=31536000; samesite=lax`;
  }, []);

  // Each of these is open only on the page it was opened on, so any move closes it.
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const [mapOn, setMapOn] = useState<string | null>(null);
  const [flyOn, setFlyOn] = useState<{ key: string; at: string } | null>(null);
  const [menuOn, setMenuOn] = useState<string | null>(null);
  const [jump, setJump] = useState(false);
  const drawer = drawerOn === path;
  const map = mapOn === path;
  const fly = flyOn?.at === path ? flyOn.key : null;
  const menu = menuOn === path;

  // The area whose pages show: the one picked on this page, else the one holding
  // the page, unless the page is already lit above the areas (a top row or a pin).
  const [picked, setPicked] = useState<{ key: string | null; at: string } | null>(null);
  const litAbove = !!here && (ALWAYS.some((p) => p.href === here.href) || pins.includes(here.href));
  const open = picked?.at === path ? picked.key : litAbove ? null : hereArea?.key ?? null;
  const toggleArea = (key: string) => setPicked({ key: open === key ? null : key, at: path });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey;
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setJump((j) => !j); }
      else if (mod && e.key === '\\') { e.preventDefault(); fold(!folded); }
      else if (e.key === 'Escape') { setFlyOn(null); setMenuOn(null); setDrawerOn(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fold, folded]);

  const pinned = pins.map((h) => ALL_PAGES.find((p) => p.href === h)).filter((p): p is Page => !!p);
  const isHere = (href: string) => here?.href === href;

  const row = (p: Page) => (
    <Link key={p.href} href={p.href} className={`life-nav-link${isHere(p.href) ? ' is-active' : ''}`} aria-current={isHere(p.href) ? 'page' : undefined}>
      <p.icon className="life-nav-ico" size={16} aria-hidden />
      <span className="life-nav-text">{p.label}</span>
    </Link>
  );

  const openNav = (
    <nav className="life-panel-wide" aria-label="/life" onClick={(e) => (e.target as Element).closest('a') && setDrawerOn(null)}>
      <div className="life-panel-head">
        <Link href="/life/journal" className="life-brand"><Mark /><span className="life-brand-name">/life</span></Link>
        <button type="button" className="life-drawer-close" onClick={() => setDrawerOn(null)} aria-label="Close menu"><X size={20} /></button>
      </div>
      <button type="button" className="life-search" onClick={() => setJump(true)}>
        <span><Search size={14} aria-hidden /> Search or ask</span>
        <kbd className="life-search-kbd">{mac ? '⌘K' : 'Ctrl K'}</kbd>
      </button>
      <div className="life-nav">
        <div className="life-nav-group">{ALWAYS.map(row)}</div>
        {pinned.length > 0 && (
          <div className="life-nav-group">
            <div className="life-nav-subhead">Pinned</div>
            {pinned.map(row)}
          </div>
        )}
        <div className="life-nav-group">
          <div className="life-nav-subhead">Browse</div>
          {AREAS.map((a) => {
            const isOpen = open === a.key;
            return (
              <div key={a.key}>
                <button type="button" className={`life-nav-link life-area-row${isOpen ? ' is-open' : ''}${hereArea?.key === a.key ? ' is-here' : ''}`} aria-expanded={isOpen} onClick={() => toggleArea(a.key)}>
                  <a.icon className="life-nav-ico" size={16} aria-hidden />
                  <span className="life-nav-text">{a.label}</span>
                  <ChevronRight className="life-area-chev" size={14} aria-hidden />
                </button>
                <div className={`life-area-rows${isOpen ? ' is-open' : ''}`} inert={!isOpen}>
                  <div className="life-area-inner">
                    {a.pages.map((p) => (
                      <Link key={p.href} href={p.href} className={`life-sub${isHere(p.href) ? ' is-active' : ''}`} aria-current={isHere(p.href) ? 'page' : undefined}>{p.label}</Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
          <button type="button" className="life-nav-link life-allpages" aria-haspopup="dialog" onClick={() => setMapOn(path)}>
            <LayoutGrid className="life-nav-ico" size={16} aria-hidden />
            <span className="life-nav-text">All pages</span>
          </button>
        </div>
      </div>
    </nav>
  );

  const foldedNav = (
    <nav className="life-fold" aria-label="/life">
      <Tip label="Search or ask" kbd={mac ? '⌘K' : 'Ctrl K'}>
        <button type="button" className="life-fold-btn" aria-label="Search" onClick={() => setJump(true)}><Search size={18} /></button>
      </Tip>
      <span className="life-fold-rule" />
      {[...ALWAYS, ...pinned].map((p) => (
        <Tip key={p.href} label={p.label}>
          <Link href={p.href} className={`life-fold-btn${isHere(p.href) ? ' is-active' : ''}`} aria-label={p.label} aria-current={isHere(p.href) ? 'page' : undefined}>
            <p.icon size={18} />
          </Link>
        </Tip>
      ))}
      <span className="life-fold-rule" />
      {AREAS.map((a) => (
        <span key={a.key} className="life-fold-area">
          <Tip label={a.label}>
            <button type="button" className={`life-fold-btn${hereArea?.key === a.key ? ' is-active' : ''}${fly === a.key ? ' is-open' : ''}`} aria-label={a.label} aria-expanded={fly === a.key} onClick={() => setFlyOn(fly === a.key ? null : { key: a.key, at: path })}>
              <a.icon size={18} />
              <span className="life-fold-more" />
            </button>
          </Tip>
          {fly === a.key && (
            <div className="life-fly">
              <div className="life-fly-head">{a.label}</div>
              {a.pages.map((p) => (
                <Link key={p.href} href={p.href} className={`life-sub${isHere(p.href) ? ' is-active' : ''}`}>{p.label}</Link>
              ))}
            </div>
          )}
        </span>
      ))}
      <Tip label="All pages">
        <button type="button" className="life-fold-btn" aria-label="All pages" onClick={() => setMapOn(path)}><LayoutGrid size={18} /></button>
      </Tip>
    </nav>
  );

  return (
    <>
      <header className="life-mobilebar">
        <button type="button" className="life-mobile-btn" onClick={() => setDrawerOn(path)} aria-label="Open menu" aria-expanded={drawer}>
          <Menu size={20} />
        </button>
        <span className="life-mobile-brand">/life</span>
        <span className="life-mobile-rule" aria-hidden />
        <span className="life-mobile-title">
          {hereArea && <span className="life-mobile-area">{hereArea.label}</span>}
          <strong>{here?.label ?? 'My Life'}</strong>
        </span>
        <button type="button" className="life-mobile-btn" onClick={() => setJump(true)} aria-label="Search"><Search size={20} /></button>
      </header>
      <div className={`life-scrim${drawer ? ' is-open' : ''}`} onClick={() => setDrawerOn(null)} />
      {fly && <div className="life-catch" onClick={() => setFlyOn(null)} />}

      <div className={`life-side${drawer ? ' is-open' : ''}${folded ? ' is-folded' : ''}`}>
        <span className="life-edge-wrap">
          <Tip label={folded ? 'Expand' : 'Collapse'} kbd={mac ? '⌘\\' : 'Ctrl \\'}>
            <button type="button" className="life-edge" aria-label={folded ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!folded} onClick={() => fold(!folded)}>
              {folded ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
            </button>
          </Tip>
        </span>
        <div className="life-panel">
          <div className="life-panel-open">{openNav}</div>
          <div className="life-panel-folded">{foldedNav}</div>

          <div className="life-account">
            {menu && <div className="life-catch" onClick={() => setMenuOn(null)} />}
            <button type="button" className={`life-account-btn${menu ? ' is-open' : ''}`} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenuOn(menu ? null : path)} aria-label={`Your account${ownerName ? `: ${ownerName}` : ''}`}>
              <span className="life-avatar" aria-hidden>{(ownerName ?? 'Me').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</span>
              <span className="life-account-text">
                <span className="life-account-name">{ownerName ?? 'My account'}</span>
                <span className="life-account-side">My Life</span>
              </span>
              <ChevronsUpDown className="life-account-caret" size={14} aria-hidden />
            </button>
            {menu && (
              <div className="life-accountmenu" role="menu">
                <form action="/life/logout" method="post">
                  <button type="submit" role="menuitem" className="life-menu-item"><LogOut size={15} aria-hidden /> Sign out</button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {map && <AllPages here={here?.href ?? null} pins={pins} onTogglePin={togglePin} onClose={() => setMapOn(null)} />}
      {jump && <QuickJump onClose={() => setJump(false)} />}
    </>
  );
}
