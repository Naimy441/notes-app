import type { Note } from "./types";

/**
 * Pinned notes in display order: pins with no set position first (newest pins,
 * in the list's date order), then the ones with a position, lowest first.
 * `notes` must already be in the list's date order.
 */
export function orderPinned(notes: Note[]): Note[] {
  const loose = notes.filter((n) => n.pinOrder == null);
  const placed = notes.filter((n) => n.pinOrder != null).sort((a, b) => a.pinOrder! - b.pinOrder!);
  return [...loose, ...placed];
}

/**
 * The pinOrder writes that give `ids` positions 0..n-1, skipping notes that
 * already have the right one.
 */
export function pinOrderPatches(ids: string[], notes: ReadonlyMap<string, Note>): [string, number][] {
  const out: [string, number][] = [];
  ids.forEach((id, i) => {
    if (notes.get(id)?.pinOrder !== i) out.push([id, i]);
  });
  return out;
}
