// What each country on a trip needs at the border, what is on file, and what is missing.
import { Card, Chip, buttonClass } from '@/components/life/ui';
import { ENTRY_RULES, entryChecks, type CheckState, type Covered, type EntryCheck } from '@/lib/life/extract/entry-docs';
import { markEntryDone, markVisaPaid, undoEntryDone } from '@/app/life/(app)/travel/[id]/actions';
import { CopyCode } from './CopyCode';
import { gmailUrl } from './Itinerary';
import { fmtDay } from './format';
import type { EntryDocRow } from './entry';

const CHIP: Record<CheckState, { label: string; tone: 'gray' | 'blue' | 'mint' | 'magenta' }> = {
  ok: { label: 'Ready', tone: 'mint' },
  waiting: { label: 'Waiting for approval', tone: 'blue' },
  payment_due: { label: 'Payment not confirmed', tone: 'magenta' },
  rejected: { label: 'Refused', tone: 'magenta' },
  wrong_date: { label: 'Date does not match', tone: 'magenta' },
  missing: { label: 'Missing', tone: 'magenta' },
  not_open: { label: 'Not open yet', tone: 'gray' },
};

const linkClass = 'text-xs font-semibold text-blue';

function detailOf(check: EntryCheck, arrival: Covered): string[] {
  const d = check.doc;
  if (!d) return check.state === 'not_open' ? [`Opens ${fmtDay(check.opensOn!)}`] : [];
  if (check.state === 'wrong_date') return [`Says ${fmtDay(d.arrival_on!)}, you land ${fmtDay(arrival.on)}`];
  const entries = d.entries && d.kind !== 'arrival_card' ? `${d.entries === 'single' ? 'Single' : 'Multiple'} entry` : null;
  return [
    d.arrival_on && `Arriving ${fmtDay(d.arrival_on)}`,
    entries,
    d.valid_until && `${d.kind === 'visitor_pass' ? 'Stay' : 'Valid'} until ${fmtDay(d.valid_until, true)}`,
    !d.source_item_id && 'Marked done by you',
  ].filter((x): x is string => !!x);
}

function CheckRow({ check, arrival }: { check: EntryCheck; arrival: Covered }) {
  const doc = check.doc as EntryDocRow | null;
  const detail = detailOf(check, arrival);
  const code = doc?.document_number ?? doc?.reference;
  const mail = gmailUrl(doc?.source ?? null);
  return (
    <li className="py-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <p className="font-semibold text-navy">{check.name}</p>
        <Chip tone={CHIP[check.state].tone}>{CHIP[check.state].label}</Chip>
      </div>
      {detail.length > 0 && <p className="text-sm text-body-text">{detail.join(' · ')}</p>}
      <div className="flex flex-wrap items-center gap-3">
        {code && <CopyCode code={code} />}
        {doc?.document_id && (
          <a href={`/api/life/documents/${doc.document_id}`} target="_blank" rel="noreferrer" className={linkClass}>Open PDF</a>
        )}
        {mail && (
          <a href={mail} target="_blank" rel="noreferrer" className={linkClass}>Open in Gmail</a>
        )}
        {check.url && check.state !== 'ok' && (
          <a href={check.url} target="_blank" rel="noreferrer" className={linkClass}>Official site</a>
        )}
        {check.state === 'payment_due' && doc && (
          <form action={markVisaPaid}>
            <input type="hidden" name="doc" value={doc.id} />
            <button type="submit" className={buttonClass}>I have paid</button>
          </form>
        )}
        {check.state === 'missing' && (
          <form action={markEntryDone}>
            <input type="hidden" name="kind" value={check.kind} />
            <input type="hidden" name="country" value={arrival.country} />
            <input type="hidden" name="on" value={arrival.on} />
            <button type="submit" className={buttonClass}>I have this</button>
          </form>
        )}
        {doc && !doc.source_item_id && (
          <form action={undoEntryDone}>
            <input type="hidden" name="doc" value={doc.id} />
            <button type="submit" className={buttonClass}>Undo</button>
          </form>
        )}
      </div>
    </li>
  );
}

export function EntryDocuments({ entry, today }: { entry: Covered[]; today: string }) {
  const stops = entry
    .map((arrival) => ({ arrival, checks: entryChecks(arrival, today) }))
    .filter(({ arrival, checks }) => checks.length > 0 || arrival.on >= today);
  if (stops.length === 0) return null;
  return (
    <Card title="Entry documents">
      <div className="space-y-4">
        {stops.map(({ arrival, checks }) => (
          <section key={`${arrival.country}-${arrival.on}`}>
            <h3 className="text-sm text-muted">{arrival.country} · {fmtDay(arrival.on)}</h3>
            {checks.length > 0 && (
              <ul className="divide-y divide-border">
                {checks.map((c) => (
                  <CheckRow key={c.kind} check={c} arrival={arrival} />
                ))}
              </ul>
            )}
            {!ENTRY_RULES[arrival.country] && arrival.on >= today && (
              <p className="text-sm text-body-text mt-1">Entry rules for {arrival.country} are not on file. Check what you need before you fly.</p>
            )}
          </section>
        ))}
      </div>
    </Card>
  );
}
