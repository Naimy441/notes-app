/** Shared contract for "Tidy pinned notes with AI" (components/PinsSheet.tsx ↔ app/api/ai). */

export const PINS_NOTE_LIMIT = 200;
const TITLE_LIMIT = 200;
const BODY_LIMIT = 400;
const REASON_LIMIT = 140;

export interface PinNoteInput {
  id: string;
  title: string;
  body: string;
  /** Days since the note was last edited. */
  edited: number;
  /** Days since it was created. */
  created: number;
  /** Its date, if it has one ("Dec 20", "past"). */
  date?: string;
}

export interface PinAdvice {
  /** Notes to keep pinned, in the suggested order. */
  keep: string[];
  /** Notes to unpin, with a short reason. */
  unpin: { id: string; reason: string }[];
}

export function pinsPayload(notes: readonly PinNoteInput[]) {
  const seen = new Set<string>();
  const clean: PinNoteInput[] = [];
  for (const n of notes) {
    const id = n.id.trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    clean.push({
      id,
      title: n.title.slice(0, TITLE_LIMIT),
      body: n.body.slice(0, BODY_LIMIT),
      edited: Math.max(0, Math.round(n.edited)),
      created: Math.max(0, Math.round(n.created)),
      ...(n.date ? { date: n.date.slice(0, 40) } : {}),
    });
    if (clean.length >= PINS_NOTE_LIMIT) break;
  }
  return { action: "pins" as const, notes: clean };
}

/**
 * Keep only ids we asked about, each once. A note the model left out stays
 * pinned, after the ones it ordered, in its current position.
 */
export function sanitizePinAdvice(ids: readonly string[], raw: unknown): PinAdvice {
  const asked = new Set(ids);
  const rec = (raw && typeof raw === "object" ? raw : {}) as { keep?: unknown; unpin?: unknown };
  const unpin: PinAdvice["unpin"] = [];
  const used = new Set<string>();
  for (const u of Array.isArray(rec.unpin) ? rec.unpin : []) {
    const id = typeof u === "string" ? u : u && typeof u === "object" ? (u as { id?: unknown }).id : null;
    if (typeof id !== "string" || !asked.has(id) || used.has(id)) continue;
    used.add(id);
    const reason = u && typeof u === "object" && typeof (u as { reason?: unknown }).reason === "string" ? (u as { reason: string }).reason : "";
    unpin.push({ id, reason: reason.trim().slice(0, REASON_LIMIT) });
  }
  const keep: string[] = [];
  for (const id of Array.isArray(rec.keep) ? rec.keep : []) {
    if (typeof id !== "string" || !asked.has(id) || used.has(id)) continue;
    used.add(id);
    keep.push(id);
  }
  for (const id of ids) if (!used.has(id)) keep.push(id);
  return { keep, unpin };
}
