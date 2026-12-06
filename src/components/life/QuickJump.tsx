'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, MessageCircle, Search } from 'lucide-react';
import { ALL_PAGES, EXTRA_PAGES, areaOf } from './nav';

// ⌘K: a box over the page that finds a /life page by its name or its area,
// or, last in the list, asks the typed question on Ask. Arrow keys move, Enter
// opens, Escape or a press outside closes.
export default function QuickJump({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const needle = q.trim().toLowerCase();
  const pages = [...ALL_PAGES.map((p) => ({ ...p, area: areaOf(p.href)?.label ?? '' })), ...EXTRA_PAGES]
    .filter((p) => !needle || p.label.toLowerCase().includes(needle) || p.area.toLowerCase().includes(needle))
    .sort((a, b) => Number(!a.label.toLowerCase().startsWith(needle)) - Number(!b.label.toLowerCase().startsWith(needle)));
  // A question goes to Ask: first when nothing matches, else after the pages.
  const ask = needle ? [{ href: `/life/ask?q=${encodeURIComponent(q.trim())}`, label: `Ask: “${q.trim()}”`, icon: MessageCircle, area: 'Ask' }] : [];
  const hits = [...pages, ...ask];
  const sel = Math.min(at, Math.max(hits.length - 1, 0));

  const go = (href: string) => { onClose(); router.push(href); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((sel + 1) % Math.max(hits.length, 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((sel - 1 + hits.length) % Math.max(hits.length, 1)); }
    else if (e.key === 'Enter' && hits[sel]) { e.preventDefault(); go(hits[sel].href); }
    else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
  };

  return (
    <div className="life-jump-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="life-jump" role="dialog" aria-modal="true" aria-label="Jump to a page">
        <div className="life-jump-bar">
          <Search size={18} aria-hidden />
          <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={onKey} placeholder="Find a page or ask a question" aria-label="Find a page or ask a question" />
          <button type="button" className="life-jump-close" onClick={onClose}>Close</button>
        </div>
        <ul className="life-jump-list" role="listbox">
          {hits.map((p, i) => (
            <li key={p.href} role="option" aria-selected={i === sel}>
              <button type="button" className={`life-jump-hit${i === sel ? ' is-on' : ''}`} onMouseEnter={() => setAt(i)} onClick={() => go(p.href)}>
                <p.icon size={16} aria-hidden />
                <span className="life-jump-label">{p.label}</span>
                <span className="life-jump-area">{p.area}</span>
                {i === sel && <CornerDownLeft size={14} aria-hidden className="life-jump-enter" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
