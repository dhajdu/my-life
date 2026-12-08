'use client';

import { useRef, useState } from 'react';

export type Shot = { url: string; title: string; foods: { name: string; kcal: number }[] };

const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const MAX = 5;

// My meal photos: a banner across the top of a meal card (up to five, the rest
// behind "+N"), or square tiles for the week. Tapping one opens it large with
// the foods it shows. The URLs are signed and short-lived, so plain <img>.
export function MealPhotos({ shots, banner, children }: { shots: Shot[]; banner?: { label: string; kcal: number }; children?: React.ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(0);
  const shown = banner ? shots.slice(0, MAX) : shots;
  const open = shots[at];
  const step = (by: number) => setAt((i) => (i + by + shots.length) % shots.length);
  return (
    <>
      <div className={banner ? `life-nut-banner is-${shown.length}` : 'life-nut-tiles'}>
        {shown.map((s, i) => (
          <button key={i} type="button" onClick={() => { setAt(i); dialog.current?.showModal(); }} aria-label={`Open photo: ${s.foods.map((f) => f.name).join(', ')}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={s.url} alt="" loading="lazy" />
            {banner && i === MAX - 1 && shots.length > MAX && <span className="life-nut-more">+{shots.length - MAX}</span>}
          </button>
        ))}
        {banner && (
          <div className="life-nut-banner-text">
            <h2>{banner.label}</h2>
            <span>{fmt(banner.kcal)} kcal</span>
          </div>
        )}
        {children}
      </div>
      <dialog
        ref={dialog}
        className="life-nut-viewer"
        aria-label="Meal photo"
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') step(1);
          if (e.key === 'ArrowLeft') step(-1);
        }}
      >
        {open && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={open.foods.map((f) => f.name).join(', ')} loading="lazy" />
            <div className="life-nut-viewer-text">
              <h3>{open.title}</h3>
              <ul>
                {open.foods.map((f, i) => <li key={i}><span>{f.name}</span><span>{fmt(f.kcal)} kcal</span></li>)}
              </ul>
            </div>
            <button type="button" className="life-nut-viewer-x" onClick={() => dialog.current?.close()} aria-label="Close">×</button>
            {shots.length > 1 && (
              <>
                <button type="button" className="life-nut-viewer-nav is-prev" onClick={() => step(-1)} aria-label="Previous photo">‹</button>
                <button type="button" className="life-nut-viewer-nav is-next" onClick={() => step(1)} aria-label="Next photo">›</button>
              </>
            )}
          </>
        )}
      </dialog>
    </>
  );
}
