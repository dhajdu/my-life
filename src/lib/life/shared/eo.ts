// EO forum updates and presentations, with no server imports: how a body splits
// into sections, how each line of a section reads, and how one section's edit
// is written back. Shared by the website (components/life/EoDoc and the eo
// server action) and the iPhone app, so both cut the same sections.

export const EO_ORDER = ['body', 'mind', 'money', 'people', 'work'];
export const EO_LABEL: Record<string, string> = { body: 'Physical', mind: 'Mental', money: 'Financial', people: 'Friends & family', work: 'Professional' };

// A section: a heading, or a short line that starts with an emoji. start..end
// are the raw body lines it covers, which is what an edit replaces.
export type EoSection = { icon: string | null; title: string | null; lines: string[]; start: number; end: number };

const EMOJI_START = /^((?:\p{Extended_Pictographic}|\p{Emoji_Presentation})(?:[️‍]|\p{Extended_Pictographic}|\p{Emoji_Modifier})*)\s*(.*)$/u;
const MERPS = /^(Mental|Emotional|Relationship|Physical|Spiritual)\s*[:\-–]\s*(.+)$/;
const CALLOUT = /^(Struggle|Success):\s*(.+)$/;

function tidyTitle(t: string): string {
  const s = t.replace(/\*\*/g, '').replace(/:$/, '').trim();
  return s === s.toUpperCase() && /[A-Z]/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

function sectionStart(raw: string): { icon: string | null; title: string } | null {
  const h = raw.match(/^#{1,3}\s+(.*)$/);
  const text = (h ? h[1] : raw).replace(/\*\*/g, '').trim();
  const num = text.match(/^(\d+)\.\s+(.*)$/);
  if (h && num) return { icon: num[1], title: tidyTitle(num[2]) };
  const e = text.match(EMOJI_START);
  if (e && (h || (e[2].length > 0 && e[2].length < 50))) return { icon: e[1], title: tidyTitle(e[2]) };
  if (h) return { icon: null, title: tidyTitle(text) };
  return null;
}

export function splitEo(body: string, skipScores: boolean, skipTitle: boolean): EoSection[] {
  const out: EoSection[] = [{ icon: null, title: null, lines: [], start: 0, end: 0 }];
  body.split('\n').forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const cur = out[out.length - 1];
    if (skipTitle && i === 0 && /^#\s/.test(line)) {
      cur.start = cur.end = 1;
      return;
    }
    const s = sectionStart(line);
    if (s) {
      out.push({ ...s, lines: [], start: i, end: i + 1 });
      return;
    }
    cur.end = i + 1;
    if (/^-{3,}$/.test(line)) return;
    if (skipScores && /^\*\*Scores:\*\*/.test(line)) return;
    cur.lines.push(line);
  });
  return out;
}

function chipsOf(text: string): string[] | null {
  const parts = text.split(/\s*[•·,]\s*/).map((p) => p.trim()).filter(Boolean);
  return parts.length >= 2 && parts.every((p) => p.length <= 24) ? parts : null;
}

// How one line of a section reads: a MERPS score, feeling chips, the headline,
// a struggle or success callout, a bold label, or plain markdown.
export type EoLine =
  | { kind: 'merp'; key: string; value: string }
  | { kind: 'chips'; items: string[] }
  | { kind: 'headline'; text: string }
  | { kind: 'callout'; tone: 'Struggle' | 'Success'; text: string }
  | { kind: 'label'; text: string; strong: boolean }
  | { kind: 'md'; line: string };

export function eoLine(line: string): EoLine {
  const merp = line.match(MERPS);
  if (merp) return { kind: 'merp', key: merp[1], value: merp[2] };
  const feel = line.match(/^\*\*Feelings:\*\*\s*(.+)$/);
  const bareChips = !feel && /\s•\s/.test(line) ? chipsOf(line) : null;
  const chips = feel ? chipsOf(feel[1]) ?? [feel[1]] : bareChips;
  if (chips) return { kind: 'chips', items: chips };
  const head = line.match(/^\*\*Headline:\*\*\s*(.+)$/);
  if (head) return { kind: 'headline', text: head[1] };
  const call = line.match(CALLOUT);
  if (call) return { kind: 'callout', tone: call[1] as 'Struggle' | 'Success', text: call[2] };
  const label = line.match(/^\*\*([^*]+)\*\*$/);
  if (label) {
    const text = label[1].replace(/:$/, '').trim();
    return { kind: 'label', text, strong: /^(Impact|Feelings \/ emotions)$/.test(text) };
  }
  return { kind: 'md', line };
}

// Replaces one section (raw lines start..end) of an update or presentation.
// `prev` is the section as the editor saw it; if the stored text no longer
// matches, someone else changed it and this refuses rather than overwrite.
export function replaceEoSection(body: string, start: number, end: number, prev: string, text: string): string {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end < start) throw new Error('Bad section range');
  const next = text.replace(/\r\n/g, '\n').replace(/\s+$/, '');
  if (next.length > 50000) throw new Error('Section is too long');
  const lines = body.split('\n');
  if (lines.slice(start, end).join('\n') !== prev.replace(/\r\n/g, '\n')) throw new Error('This update changed since the page loaded. Reload and edit again.');
  return [...lines.slice(0, start), ...(next ? next.split('\n') : []), ...lines.slice(end)].join('\n');
}
