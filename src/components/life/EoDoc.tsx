import { Fragment } from 'react';
import { Chip } from './ui';
import { Markdown } from './Markdown';
import { EoEditable } from './EoEditable';
import { eoLine, splitEo as split } from '@/lib/life/shared/eo';

// Reading view for EO forum updates and presentations: splits the markdown into
// one card per section (a heading, or a short line that starts with an emoji) and
// gives the forum patterns (Feelings, Headline, Impact, Merps) their own styling.
// With an entryId, each card gets an Edit button that rewrites just that
// section's lines (start..end of the raw body) in place. The splitting and the
// line patterns are shared with the iPhone app (src/lib/life/shared/eo.ts).

function Body({ lines }: { lines: string[] }) {
  const blocks: React.ReactNode[] = [];
  let md: string[] = [];
  let merps: [string, string][] = [];
  const flushMd = () => {
    if (md.length) blocks.push(<Markdown key={`m${blocks.length}`} lines={md} />);
    md = [];
  };
  const flushMerps = () => {
    if (merps.length)
      blocks.push(
        <div key={`p${blocks.length}`} className="life-eo-merps">
          {merps.map(([k, v]) => (
            <div key={k} className="life-eo-merp">
              <p className="life-stat-k">{k}</p>
              <p className="life-eo-merp-v">{v}</p>
            </div>
          ))}
        </div>
      );
    merps = [];
  };
  const push = (node: React.ReactNode) => {
    flushMd();
    flushMerps();
    blocks.push(<Fragment key={`b${blocks.length}`}>{node}</Fragment>);
  };

  for (const line of lines) {
    const l = eoLine(line);
    if (l.kind === 'merp') {
      flushMd();
      merps.push([l.key, l.value]);
    } else if (l.kind === 'chips') {
      push(
        <div className="life-eo-chips">
          {l.items.map((c) => <Chip key={c} tone="magenta">{c}</Chip>)}
        </div>
      );
    } else if (l.kind === 'headline') {
      push(<p className="life-eo-headline">{l.text}</p>);
    } else if (l.kind === 'callout') {
      push(
        <div className={`life-eo-callout is-${l.tone.toLowerCase()}`}>
          <b>{l.tone}</b>
          {l.text}
        </div>
      );
    } else if (l.kind === 'label') {
      push(<p className={l.strong ? 'life-eo-label' : 'life-eo-sub'}>{l.text}</p>);
    } else {
      md.push(line);
    }
  }
  flushMd();
  flushMerps();
  return <div className="life-eo-body">{blocks}</div>;
}

export function EoDoc({ body, entryId, skipScores = false, skipTitle = false }: { body: string; entryId?: string; skipScores?: boolean; skipTitle?: boolean }) {
  const raw = body.split('\n');
  const sections = split(body, skipScores, skipTitle);
  return (
    <div className="life-eo-doc">
      {sections.map((s, i) => {
        if (!s.lines.length) {
          if (!s.title) return null;
          return (
            <p key={i} className="life-eo-group">
              {s.icon && <span aria-hidden>{s.icon}</span>}
              {s.title}
            </p>
          );
        }
        // Keyed children: this element crosses into a client component, where
        // React checks server-built child arrays for keys.
        const head = s.title ? (
          <div className="life-eo-sec-head">
            {[
              s.icon && <span key="i" className="life-eo-icon" aria-hidden>{s.icon}</span>,
              <h2 key="t" className="life-eo-sec-title">{s.title}</h2>,
            ]}
          </div>
        ) : null;
        const view = <Body lines={s.lines} />;
        return (
          <section key={i} className="life-card life-eo-sec">
            {entryId ? (
              <EoEditable entryId={entryId} start={s.start} end={s.end} prev={raw.slice(s.start, s.end).join('\n')} head={head} label={s.title ?? 'this section'}>
                {view}
              </EoEditable>
            ) : (
              <>
                {head}
                {view}
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
