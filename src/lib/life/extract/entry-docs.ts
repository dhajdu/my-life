// Visas, arrival cards and visitor passes: matching emails to stored rows, and
// working out which trip each one covers. Pure logic, no runtime imports, so
// scripts/life/test-entry-docs.ts can load it offline.

export type EntryDocKind = 'visa' | 'arrival_card' | 'visitor_pass';
export type EntryDocStatus = 'payment_due' | 'submitted' | 'approved' | 'rejected';

interface EntryDocFields {
  kind: EntryDocKind;
  country: string;
  status: EntryDocStatus;
  reference: string | null;
  document_number: string | null;
  entries: 'single' | 'multiple' | null;
  issued_on: string | null;
  valid_from: string | null;
  valid_until: string | null;
  arrival_on: string | null;
}

export interface ExtractedEntryDoc extends EntryDocFields {
  confidence: number;
}

export interface EntryDoc extends EntryDocFields {
  id: string;
  applied_on: string | null;
  document_id: string | null;
  source_item_id: string | null;
}

// Emails that may carry an entry document. The Apps Script uses the same test
// to decide whose PDFs to send.
const ENTRY_SENDER = /@([\w-]+\.)*(evisa\.gov\.kh|arrival\.gov\.kh|immigration\.go\.th|ica\.gov\.sg|imi\.gov\.my|etravel\.gov\.ph)\b/i;
const ENTRY_SUBJECT = /\be-?visa\b|\barrival card\b|\bvisitor pass\b/i;

export function isEntryEmail(from: string, subject: string): boolean {
  return ENTRY_SENDER.test(from) || ENTRY_SUBJECT.test(subject);
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const days = (from: string, to: string) => Math.round((dayMs(to) - dayMs(from)) / 86_400_000);
const addDays = (d: string, n: number) => new Date(dayMs(d) + n * 86_400_000).toISOString().slice(0, 10);
const date = (v: string | null) => (v && DATE.test(v) && !Number.isNaN(dayMs(v)) ? v : null);
const text = (v: string | null) => v?.trim() || null;

export function normalizeEntryDoc(x: ExtractedEntryDoc): ExtractedEntryDoc {
  return {
    ...x,
    country: x.country.trim(),
    reference: text(x.reference),
    document_number: text(x.document_number),
    entries: x.entries === 'single' || x.entries === 'multiple' ? x.entries : null,
    issued_on: date(x.issued_on),
    valid_from: date(x.valid_from),
    valid_until: date(x.valid_until),
    arrival_on: date(x.arrival_on),
  };
}

// ---------- email -> row ----------

const RANK: Record<EntryDocStatus, number> = { payment_due: 0, submitted: 1, approved: 2, rejected: 2 };
const isOpen = (d: EntryDoc) => d.status === 'payment_due' || d.status === 'submitted';
// How long an application can stay open before an approval belongs to something else.
const APPLICATION_DAYS = 90;

// The stored row an email is about, if any. An approval often carries the visa
// number but not the application reference, so it goes to the open application
// for that country; `ambiguous` when there is more than one.
export function matchEntryDoc(x: ExtractedEntryDoc, receivedOn: string, rows: EntryDoc[]): { target: EntryDoc | null; ambiguous: boolean } {
  const same = rows.filter((r) => r.kind === x.kind && r.country === x.country);
  const hit = (target: EntryDoc | undefined) => ({ target: target ?? null, ambiguous: false });

  const exact = same.find((r) => (x.reference && r.reference === x.reference) || (x.document_number && r.document_number === x.document_number));
  if (exact) return hit(exact);
  if (x.kind === 'arrival_card') return hit(same.find((r) => x.arrival_on && r.arrival_on === x.arrival_on));
  if (x.kind === 'visitor_pass') return hit(same.find((r) => x.valid_from && r.valid_from === x.valid_from));

  if (!x.reference) {
    const open = same
      .filter((r) => isOpen(r) && r.applied_on && r.applied_on <= receivedOn && days(r.applied_on, receivedOn) <= APPLICATION_DAYS)
      .sort((a, b) => b.applied_on!.localeCompare(a.applied_on!));
    return { target: open[0] ?? null, ambiguous: open.length > 1 };
  }
  // The approval was read before its application (a backfill runs out of order).
  if (RANK[x.status] < 2) {
    return hit(
      same
        .filter((r) => r.source_item_id && !isOpen(r) && !r.reference && r.issued_on && r.issued_on >= receivedOn && days(receivedOn, r.issued_on) <= APPLICATION_DAYS)
        .sort((a, b) => a.issued_on!.localeCompare(b.issued_on!))[0]
    );
  }
  return hit(undefined);
}

// Column values after reading `x`. A row never moves backwards: an email with an
// earlier status only fills in what is missing.
export function mergeEntryDoc(
  x: ExtractedEntryDoc,
  receivedOn: string,
  target: EntryDoc | null,
  source: { source_item_id: string | null; document_id: string | null }
): Omit<EntryDoc, 'id'> {
  const forward = !target || RANK[x.status] >= RANK[target.status];
  const pick = <T>(next: T | null, prev: T | null | undefined): T | null => (forward ? next ?? prev ?? null : prev ?? next);
  const applied = x.kind === 'visa' && RANK[x.status] < 2 ? receivedOn : null;
  return {
    kind: x.kind,
    country: x.country,
    status: forward ? x.status : target!.status,
    reference: pick(x.reference, target?.reference),
    document_number: pick(x.document_number, target?.document_number),
    entries: pick(x.entries, target?.entries),
    applied_on: [applied, target?.applied_on].filter((d): d is string => !!d).sort()[0] ?? null,
    // An approval that states no issue date was issued the day it arrived.
    issued_on: pick(x.issued_on ?? (x.kind === 'visa' && x.status === 'approved' ? receivedOn : null), target?.issued_on),
    valid_from: pick(x.valid_from, target?.valid_from),
    valid_until: pick(x.valid_until, target?.valid_until),
    arrival_on: pick(x.arrival_on, target?.arrival_on),
    document_id: pick(source.document_id, target?.document_id),
    source_item_id: pick(source.source_item_id, target?.source_item_id),
  };
}

// ---------- legs -> arrivals ----------

export interface EntryLeg {
  trip_id: string | null;
  kind: string;
  starts_at: string;
  ends_at: string | null;
  // Local day the leg lands (a flight) or begins (a hotel).
  arrives_on: string;
  from: string | null;
  to: string | null;
}

export interface Arrival {
  trip_id: string | null;
  country: string;
  on: string;
  // Arrival forms that only cover airports do not apply to a land crossing.
  byAir: boolean;
}

// Changing planes without entering. Short on purpose: calling a day trip a
// connection would hide a missing document.
const TRANSIT_MS = 6 * 3_600_000;

// Every entry into a country other than home, in order, from legs that belong to a trip. A country with a hotel
// but no flight into it on that trip counts as entered at check-in.
export function arrivalsFrom(legs: EntryLeg[], home: string | null): Arrival[] {
  const sorted = legs.filter((l) => l.trip_id).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const moves = sorted.filter((l) => l.kind !== 'hotel' && l.kind !== 'event' && l.to && l.from !== l.to);
  const out: Arrival[] = [];
  // One entry per country per day: the same flight can be on file twice, and a
  // second arrival would use up a second visa.
  const add = (l: EntryLeg) => {
    if (l.to && l.to !== home && !out.some((a) => a.country === l.to && a.on === l.arrives_on)) out.push({ trip_id: l.trip_id, country: l.to, on: l.arrives_on, byAir: l.kind === 'flight' });
  };
  moves.forEach((l, i) => {
    const next = moves[i + 1];
    const wait = next && next.from === l.to ? Date.parse(next.starts_at) - Date.parse(l.ends_at ?? l.starts_at) : Infinity;
    if (wait > TRANSIT_MS) add(l);
  });
  for (const l of sorted) {
    if (l.kind === 'hotel' && !out.some((a) => a.trip_id === l.trip_id && a.country === l.to)) add(l);
  }
  return out.sort((a, b) => a.on.localeCompare(b.on));
}

// ---------- which document covers which arrival ----------

export interface Covered extends Arrival {
  visa: EntryDoc | null;
  card: EntryDoc | null;
  pass: EntryDoc | null;
}

const startOf = (d: EntryDoc) => d.valid_from ?? d.issued_on ?? d.applied_on;
const VISA_ORDER: EntryDocStatus[] = ['approved', 'submitted', 'payment_due', 'rejected'];
const CARD_SLACK_DAYS = 3;

function visaCovers(d: EntryDoc, on: string): boolean {
  const start = startOf(d);
  if (start && start > on) return false;
  if (d.valid_until) return d.valid_until >= on;
  return !!start && days(start, on) <= APPLICATION_DAYS;
}

// Walks arrivals in date order so a single-entry visa is spent on the first one
// it covers. Pass every arrival since the oldest visa, not just one trip's. A
// visitor pass proves an entry even when no booking for it is on file.
export function coverArrivals(arrivals: Arrival[], docs: EntryDoc[]): Covered[] {
  const near = (a: string | null, b: string, slack: number) => !!a && Math.abs(days(a, b)) <= slack;
  const passes = docs.filter((d) => d.kind === 'visitor_pass' && d.valid_from);
  const unbooked: Arrival[] = passes
    .filter((p) => !arrivals.some((a) => a.country === p.country && near(p.valid_from, a.on, 1)))
    .map((p) => ({ trip_id: null, country: p.country, on: p.valid_from!, byAir: false }));

  const used = new Set<string>();
  return [...arrivals, ...unbooked]
    .sort((a, b) => a.on.localeCompare(b.on))
    .map((a) => {
      const mine = docs.filter((d) => d.country === a.country && !used.has(d.id));
      const visa =
        mine
          .filter((d) => d.kind === 'visa' && visaCovers(d, a.on))
          .sort((x, y) => VISA_ORDER.indexOf(x.status) - VISA_ORDER.indexOf(y.status) || startOf(y)!.localeCompare(startOf(x)!))[0] ?? null;
      if (visa && visa.entries !== 'multiple') used.add(visa.id);
      const card =
        mine
          .filter((d) => d.kind === 'arrival_card' && near(d.arrival_on, a.on, CARD_SLACK_DAYS))
          .sort((x, y) => Math.abs(days(x.arrival_on!, a.on)) - Math.abs(days(y.arrival_on!, a.on)))[0] ?? null;
      if (card) used.add(card.id);
      const pass = passes.find((p) => p.country === a.country && near(p.valid_from, a.on, 1)) ?? null;
      return { ...a, visa, card, pass };
    });
}

// ---------- what is still missing ----------

interface EntryRule {
  visa?: { name: string; url: string };
  // Filed online, at most `window` days before arrival (Singapore's three days count the day itself).
  card?: { name: string; url: string; window: number; airOnly?: boolean };
}

// Only countries whose rules were checked (December 2026). The visa rule is for
// a US passport. Anywhere else the page says it does not know, never "all set".
export const ENTRY_RULES: Record<string, EntryRule> = {
  Cambodia: {
    visa: { name: 'eVisa', url: 'https://www.evisa.gov.kh' },
    card: { name: 'e-Arrival card', url: 'https://www.arrival.gov.kh', window: 7, airOnly: true },
  },
  Malaysia: { card: { name: 'Digital Arrival Card (MDAC)', url: 'https://imigresen-online.imi.gov.my/mdac/main', window: 3 } },
  Philippines: { card: { name: 'eTravel registration', url: 'https://etravel.gov.ph', window: 3 } },
  Singapore: { card: { name: 'SG Arrival Card', url: 'https://eservices.ica.gov.sg/sgarrivalcard', window: 2 } },
  Thailand: { card: { name: 'Digital Arrival Card (TDAC)', url: 'https://tdac.immigration.go.th', window: 3 } },
};

export type CheckState = 'ok' | 'waiting' | 'payment_due' | 'rejected' | 'wrong_date' | 'missing' | 'not_open';

export interface EntryCheck {
  kind: EntryDocKind;
  name: string;
  state: CheckState;
  doc: EntryDoc | null;
  url: string | null;
  opensOn: string | null;
}

const VISA_STATE: Record<EntryDocStatus, CheckState> = { approved: 'ok', submitted: 'waiting', payment_due: 'payment_due', rejected: 'rejected' };

// The rows to show for one arrival. Once it is in the past, only what exists.
export function entryChecks(c: Covered, today: string): EntryCheck[] {
  const rule = ENTRY_RULES[c.country];
  const ahead = c.on >= today;
  const out: EntryCheck[] = [];
  if (c.visa || (rule?.visa && ahead)) {
    out.push({ kind: 'visa', name: rule?.visa?.name ?? 'Visa', state: c.visa ? VISA_STATE[c.visa.status] : 'missing', doc: c.visa, url: rule?.visa?.url ?? null, opensOn: null });
  }
  const cardRule = rule?.card && (c.byAir || !rule.card.airOnly) ? rule.card : undefined;
  if (c.card || (cardRule && ahead)) {
    const opensOn = cardRule ? addDays(c.on, -cardRule.window) : null;
    const state: CheckState = c.card ? (ahead && c.card.arrival_on !== c.on ? 'wrong_date' : 'ok') : opensOn! > today ? 'not_open' : 'missing';
    out.push({ kind: 'arrival_card', name: cardRule?.name ?? 'Arrival card', state, doc: c.card, url: cardRule?.url ?? null, opensOn });
  }
  if (c.pass) out.push({ kind: 'visitor_pass', name: 'Visitor pass', state: 'ok', doc: c.pass, url: null, opensOn: null });
  return out;
}
