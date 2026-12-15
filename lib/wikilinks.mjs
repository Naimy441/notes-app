// Wikilink resolution, shared by the app (components/Shell.tsx) and the
// notes scripts (scripts/lib/notes-files.mjs, scripts/check-links.mjs).
// Plain JS so Node can import it without a TypeScript step. See docs/wikilinks.md.

/**
 * @typedef {{ id: string, title?: string | null, folder?: string | null, path?: string | null,
 *   createdAt?: number, updatedAt?: number, deleted?: boolean }} LinkableNote
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Untitled notes are named after their creation time (local time), like Google Keep's export: "Oct 8, 2026, 1.22 AM". */
export function dateName(/** @type {number} */ ms) {
  const d = new Date(ms);
  const h = d.getHours() % 12 || 12;
  const m = String(d.getMinutes()).padStart(2, "0");
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ${h}.${m} ${d.getHours() < 12 ? "AM" : "PM"}`;
}

/** A title made safe to use as a file name. */
export const safeName = (/** @type {string} */ s) =>
  s
    .replace(/[/\\:]/g, "-")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/^\.+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120)
    .trim();

/** The note's name as a file (without .md): its title, or its creation time if it has none. */
export function noteFileName(/** @type {LinkableNote} */ note) {
  const title = (note.title ?? "").trim();
  if (!title) return dateName(note.createdAt || Date.now());
  return safeName(title) || "Untitled";
}

/** Where the note lives now, "Folder/Sub/Name", as `npm run notes:download` names its file. */
export function noteLocation(/** @type {LinkableNote} */ note) {
  const name = noteFileName(note);
  return note.folder ? `${note.folder}/${name}` : name;
}

/** A link to the note that keeps working through renames and moves: [[id:…|Label]]. */
export function idLink(/** @type {LinkableNote} */ note) {
  const label = ((note.title ?? "").trim() || noteFileName(note)).replace(/[\]|\n]/g, " ");
  return `[[id:${note.id}|${label}]]`;
}

const norm = (/** @type {string} */ s) => s.trim().replace(/\.md$/i, "").toLowerCase();
const newestFirst = (/** @type {LinkableNote} */ a, /** @type {LinkableNote} */ b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0);

/**
 * Find the note a [[target]] points to. Tried in order, first tier with a match wins:
 *   1. id:XXXX              — the note with that id
 *   2. exact location       — "Folder/Sub/Name" (current folder + file name)
 *   3. exact title          — also covers titles that contain "/"
 *   4. end of the location  — "Name" or "Sub/Name", matched at a "/" boundary
 *   5. stored import path   — the note's original vault path (older links)
 * Trashed notes never match. When a tier matches several notes, the most
 * recently modified one is returned and `ambiguous` is true.
 * @template {LinkableNote} N
 * @param {Iterable<N>} notes
 * @param {string} target the text inside [[…]] before any "|"
 * @returns {{ note: N, ambiguous: boolean, via: "id" | "location" | "title" | "suffix" | "path" } | null}
 */
export function resolveWikilink(notes, target) {
  const live = [...notes].filter((n) => !n.deleted);
  const raw = target.replace(/#.*$/, "").trim();
  const idMatch = /^id:\s*(\S+)$/i.exec(raw);
  if (idMatch) {
    const note = live.find((n) => n.id === idMatch[1]);
    return note ? { note, ambiguous: false, via: "id" } : null;
  }
  const t = norm(raw);
  if (!t) return null;
  /** @type {[NonNullable<ReturnType<typeof resolveWikilink>>["via"], (n: N) => boolean][]} */
  const tiers = [
    ["location", (n) => norm(noteLocation(n)) === t],
    ["title", (n) => norm(n.title ?? "") === t],
    ["suffix", (n) => norm(noteLocation(n)).endsWith(`/${t}`)],
    ["path", (n) => {
      const p = n.path ? norm(n.path) : "";
      return !!p && (p === t || p.endsWith(`/${t}`));
    }],
  ];
  for (const [via, test] of tiers) {
    const hits = live.filter(test);
    if (hits.length) return { note: hits.sort(newestFirst)[0], ambiguous: hits.length > 1, via };
  }
  return null;
}
