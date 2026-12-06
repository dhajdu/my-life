// The journal day's written fields with no server imports, shared by the
// website (src/lib/life/journal.ts re-exports them) and the iPhone app.
// A day is stored as `entries.fields` and rendered to body_md in the shape of
// the old Notion template, so the ladder, search and Ask read one format.
// one_thing is the business One Thing (the Notion template's "Today" line); one_thing_health the health one.
export type DayFields = { one_thing: string; one_thing_health: string; gratitude: string[]; nhb: string };

export const EMPTY_FIELDS: DayFields = { one_thing: '', one_thing_health: '', gratitude: ['', '', ''], nhb: '' };

// Rows written before the health line exist without it.
export function dayFields(stored: Partial<DayFields> | null | undefined): DayFields {
  return { ...EMPTY_FIELDS, ...(stored ?? {}) };
}

export function renderDay(f: DayFields): string {
  const lines: string[] = ['### **Morning Gratitude **🙏🏽', ''];
  for (const g of f.gratitude.map((s) => s.trim()).filter(Boolean)) lines.push(`- ${g}`);
  lines.push('');
  if (f.nhb.trim()) lines.push('**General Journal: No Holds Barred**', '', f.nhb.trim(), '');
  lines.push('#  ❶ **The One Thing**', '', `**Today**: ${f.one_thing.trim()}`);
  if (f.one_thing_health.trim()) lines.push(`**Health**: ${f.one_thing_health.trim()}`);
  lines.push('');
  return lines.join('\n');
}

export function dayTitle(dayNo: number | null, f: DayFields): string {
  const head = dayNo ? `Day ${dayNo}` : 'Journal';
  const thing = f.one_thing.trim() || f.one_thing_health.trim();
  return thing ? `${head} - ${thing}` : head;
}

export function isDateKey(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
}

// The daily routine table → time and activity, for the reminder in the rail.
export type RoutineStep = { time: string; activity: string };
export function parseRoutine(lines: string[]): RoutineStep[] {
  const out: RoutineStep[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line.startsWith('|') || /^\|\s*-{2,}/.test(line)) continue;
    const cells = line.replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/\*\*/g, ''));
    if (cells.length < 2) continue;
    if (/^time$/i.test(cells[0])) continue;
    const time = cells[0].replace(/\s+/g, '');
    const activity = cells[1].replace(/[✅❌🟡]/g, '').trim();
    if (!activity) continue;
    out.push({ time, activity });
  }
  return out;
}
