'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Star, X } from 'lucide-react';
import { AREAS, ALWAYS } from './nav';

// All pages: every /life page by area, in a light panel beside the sidebar (the
// whole screen on a phone). A box finds a page by name; a star pins it to the
// sidebar. Escape, a press outside or opening a page closes it.
export default function AllPages({ here, pins, onTogglePin, onClose }: {
  here: string | null;
  pins: string[];
  onTogglePin: (href: string) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const match = (label: string) => label.toLowerCase().includes(q.trim().toLowerCase());
  const groups = [{ key: 'start', label: 'Every day', icon: null, pages: ALWAYS }, ...AREAS]
    .map((a) => ({ ...a, pages: a.pages.filter((p) => match(p.label)) }))
    .filter((a) => a.pages.length > 0);

  return (
    <>
      <div className="life-map-scrim" onClick={onClose} />
      <div className="life-map" role="dialog" aria-modal="true" aria-label="All pages">
        <div className="life-map-head">
          <h2 className="life-map-title">All /life pages</h2>
          <input ref={input} className="life-map-filter" placeholder="Find a page" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a page" />
          <button type="button" className="life-map-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        <p className="life-map-note">Every page you can open here. Star the ones you use most to keep them in the sidebar.</p>
        <div className="life-map-grid">
          {groups.map((a) => (
            <section key={a.key}>
              <h3 className="life-map-area">{a.icon && <a.icon size={14} aria-hidden />}{a.label}</h3>
              <ul className="life-map-rows">
                {a.pages.map((p) => {
                  const pinned = pins.includes(p.href);
                  return (
                    <li key={p.href} className="life-map-row">
                      <Link href={p.href} onClick={onClose} className={`life-map-link${here === p.href ? ' is-active' : ''}`}>{p.label}</Link>
                      {a.key !== 'start' && (
                        <button type="button" className={`life-map-pin${pinned ? ' is-on' : ''}`} aria-pressed={pinned} aria-label={pinned ? `Unpin ${p.label}` : `Pin ${p.label}`} onClick={() => onTogglePin(p.href)}>
                          <Star size={15} fill={pinned ? 'currentColor' : 'none'} aria-hidden />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {groups.length === 0 && <p className="life-map-none">No page called that.</p>}
        </div>
      </div>
    </>
  );
}
