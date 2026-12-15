import type { Note } from "./types";

/**
 * Note dates: one set by hand (note.due) or one written in the text.
 *
 * - A set date always counts, even once it has passed ("Past due").
 * - A date found in the text counts only while it is upcoming (today to a year
 *   ahead), so old journal entries don't flood the list.
 * - note.due === "" means "no date": nothing is set and the text isn't read.
 */
export interface NoteDate {
  /** Local time in ms (midnight for an all-day date). */
  at: number;
  allDay: boolean;
  source: "set" | "text";
  /** The words in the note the date came from (source "text"). */
  match?: string;
}

const DAY = 86_400_000;
const AHEAD_DAYS = 366;
const PAST_DUE_DAYS = 30;

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// ── set dates ────────────────────────────────────────────────────────────────

const DUE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

export function parseDue(due: string | null | undefined): { at: number; allDay: boolean } | null {
  const m = due ? DUE_RE.exec(due) : null;
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  const date = new Date(+y, +mo - 1, +d, h ? +h : 0, mi ? +mi : 0);
  if (date.getMonth() !== +mo - 1) return null; // e.g. Feb 31
  return { at: date.getTime(), allDay: !h };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** "YYYY-MM-DD" for a date input, from local ms. */
export function dayString(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function timeString(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ── dates written in the text ────────────────────────────────────────────────

const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?";
const TIME = "(?:,?\\s*(?:at|@)?\\s*(\\d{1,2})(?::(\\d{2}))?\\s*([ap]\\.?m\\.?)|,?\\s*(?:at|@)\\s*(\\d{1,2}):(\\d{2}))?";
const ORD = "(?:st|nd|rd|th)?";

const PATTERNS: { re: RegExp; read: (m: RegExpExecArray) => [year: number | null, month: number, day: number, time: RegExpExecArray | string[]] }[] = [
  // 2026-12-20, optionally with 14:30
  {
    re: /\b(20\d\d)-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2}))?\b/gi,
    read: (m) => [+m[1], +m[2], +m[3], ["", "", "", "", m[4] ?? "", m[5] ?? ""]],
  },
  // Dec 20, December 20th, Dec 20 2026, Dec 20, 2026 at 3pm
  {
    re: new RegExp(`\\b${MONTH}\\s+(\\d{1,2})${ORD}(?:,?\\s+(20\\d\\d))?\\b${TIME}`, "gi"),
    read: (m) => [m[3] ? +m[3] : null, monthIndex(m[1]), +m[2], ["", m[4] ?? "", m[5] ?? "", m[6] ?? "", m[7] ?? "", m[8] ?? ""]],
  },
  // 20 Dec, 20th of December 2026
  {
    re: new RegExp(`\\b(\\d{1,2})${ORD}\\s+(?:of\\s+)?${MONTH}(?:,?\\s+(20\\d\\d))?\\b${TIME}`, "gi"),
    read: (m) => [m[3] ? +m[3] : null, monthIndex(m[2]), +m[1], ["", m[4] ?? "", m[5] ?? "", m[6] ?? "", m[7] ?? "", m[8] ?? ""]],
  },
  // 12/20/2026 or 12/20/26 (a year is required: "1/2 cup" is not a date)
  {
    re: new RegExp(`\\b(\\d{1,2})/(\\d{1,2})/(20\\d\\d|\\d\\d)\\b${TIME}`, "gi"),
    read: (m) => [m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2], ["", m[4] ?? "", m[5] ?? "", m[6] ?? "", m[7] ?? "", m[8] ?? ""]],
  },
];

function monthIndex(word: string): number {
  return ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(word.slice(0, 3).toLowerCase()) + 1;
}

/** [_, h12, min12, ampm, h24, min24] → [hours, minutes] or null. */
function readTime(t: RegExpExecArray | string[]): [number, number] | null {
  if (t[1]) {
    let h = +t[1];
    if (h < 1 || h > 12) return null;
    const pm = t[3].toLowerCase().startsWith("p");
    if (pm && h < 12) h += 12;
    if (!pm && h === 12) h = 0;
    return [h, t[2] ? +t[2] : 0];
  }
  if (t[4]) {
    const h = +t[4];
    const mi = +t[5];
    return h < 24 && mi < 60 ? [h, mi] : null;
  }
  return null;
}

/** A date without a year is placed in the year that puts it nearest after the note was written. */
function inferYear(month: number, day: number, createdAt: number): number {
  const ref = new Date(createdAt || Date.now());
  const from = startOfDay(ref.getTime()) - 60 * DAY;
  for (let y = ref.getFullYear() - 1; y <= ref.getFullYear() + 1; y++) {
    const t = new Date(y, month - 1, day).getTime();
    if (t >= from && t < from + 365 * DAY) return y;
  }
  return ref.getFullYear();
}

/** Text the scanner should ignore: links, code, URLs (their dates aren't events). */
function scannable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .replace(/!?\[\[[^\]\n]*\]\]/g, " ")
    .replace(/\]\([^)\n]*\)/g, "]")
    .replace(/https?:\/\/\S+/g, " ");
}

/** Every date written in the text, in the order found. */
export function findDates(text: string, createdAt: number): NoteDate[] {
  const src = scannable(text);
  const out: (NoteDate & { index: number })[] = [];
  const taken: [number, number][] = [];
  for (const { re, read } of PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(src); m; m = re.exec(src)) {
      const start = m.index;
      const end = start + m[0].length;
      if (taken.some(([a, b]) => start < b && end > a)) continue;
      const [y, month, day, t] = read(m);
      if (month < 1 || month > 12 || day < 1 || day > 31) continue;
      const year = y ?? inferYear(month, day, createdAt);
      const time = readTime(t);
      const d = new Date(year, month - 1, day, time?.[0] ?? 0, time?.[1] ?? 0);
      if (d.getMonth() !== month - 1) continue;
      taken.push([start, end]);
      out.push({ at: d.getTime(), allDay: !time, source: "text", match: m[0].trim(), index: start });
    }
  }
  out.sort((a, b) => a.index - b.index);
  return out.map((d) => ({ at: d.at, allDay: d.allDay, source: d.source, match: d.match }));
}

// ── a note's date ────────────────────────────────────────────────────────────

const textCache = new WeakMap<Note, { day: number; date: NoteDate | null }>();

/** The note's date: the one set by hand, else the next upcoming date in its text. */
export function noteDate(n: Note, now = Date.now()): NoteDate | null {
  if (n.due === "") return null;
  const set = parseDue(n.due);
  if (set) return { ...set, source: "set" };
  const today = startOfDay(now);
  const hit = textCache.get(n);
  if (hit && hit.day === today) return hit.date;
  const limit = today + AHEAD_DAYS * DAY;
  let best: NoteDate | null = null;
  for (const d of findDates(`${n.title}\n${n.body}`, n.createdAt)) {
    if (d.at < today || d.at > limit) continue;
    if (!best || d.at < best.at) best = d;
  }
  textCache.set(n, { day: today, date: best });
  return best;
}

export interface Dated {
  note: Note;
  date: NoteDate;
}

/** Notes with a date from past-due (set dates only) onward, soonest first. */
export function upcomingNotes(notes: Iterable<Note>, now = Date.now()): Dated[] {
  const oldest = startOfDay(now) - PAST_DUE_DAYS * DAY;
  const out: Dated[] = [];
  for (const note of notes) {
    if (note.deleted || note.archived) continue;
    const date = noteDate(note, now);
    if (date && date.at >= oldest) out.push({ note, date });
  }
  return out.sort((a, b) => a.date.at - b.date.at || (a.date.allDay ? 0 : 1) - (b.date.allDay ? 0 : 1));
}

export type DateGroup = "Past due" | "Today" | "Tomorrow" | "Next 7 days" | "Later";

export function dateGroup(d: NoteDate, now = Date.now()): DateGroup {
  const today = startOfDay(now);
  const day = startOfDay(d.at);
  if (day < today || (!d.allDay && d.at < now && day < today)) return "Past due";
  if (day === today) return "Today";
  if (day === today + DAY) return "Tomorrow";
  if (day < today + 8 * DAY) return "Next 7 days";
  return "Later";
}

const timeFmt = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const dayFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const yearFmt = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const fullFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

/** Short label: "Today", "Tomorrow 3:00 PM", "Fri", "Dec 20", "Jan 5, 2028". */
export function dateLabel(d: NoteDate, now = Date.now()): string {
  const today = startOfDay(now);
  const day = startOfDay(d.at);
  const diff = Math.round((day - today) / DAY);
  const date = new Date(d.at);
  let label: string;
  if (diff === 0) label = "Today";
  else if (diff === 1) label = "Tomorrow";
  else if (diff === -1) label = "Yesterday";
  else if (diff > 1 && diff < 7) label = weekdayFmt.format(date);
  else label = date.getFullYear() === new Date(now).getFullYear() ? dayFmt.format(date) : yearFmt.format(date);
  return d.allDay ? label : `${label} ${timeFmt.format(date)}`;
}

/** Long label for the editor: "Sunday, December 20, 2026 at 3:00 PM". */
export function fullDateLabel(d: NoteDate): string {
  const date = new Date(d.at);
  return d.allDay ? fullFmt.format(date) : `${fullFmt.format(date)}, ${timeFmt.format(date)}`;
}
