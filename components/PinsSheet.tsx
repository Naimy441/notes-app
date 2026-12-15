"use client";

import { useMemo, useRef, useState } from "react";
import { dateGroup, dateLabel, noteDate } from "@/lib/dates";
import { getAuthInstance } from "@/lib/firebase";
import { orderPinned, pinOrderPatches } from "@/lib/pins";
import { pinsPayload, sanitizePinAdvice } from "@/lib/pinsAi";
import { getState, updateNote } from "@/lib/store";
import type { Note } from "@/lib/types";
import { NoteName } from "./FilingSheet";
import { ArrowDownIcon, ArrowUpIcon, CloseIcon, PinIcon, SparkIcon } from "./icons";
import { Sheet, toast } from "./overlays";

interface Props {
  /** The live (not archived or deleted) notes, in the list's date order. */
  notes: Note[];
  hidden?: boolean;
  onOpenNote: (id: string) => void;
  onClose: () => void;
}

const DAY = 86_400_000;

/**
 * Asks the AI which pinned notes to unpin and how to order the rest, then
 * lets you adjust both before anything changes.
 */
export function PinsSheet({ notes, hidden, onOpenNote, onClose }: Props) {
  const pinned = useMemo(() => orderPinned(notes.filter((n) => n.pinned)), [notes]);
  const byId = useMemo(() => new Map(pinned.map((n) => [n.id, n])), [pinned]);
  const [keep, setKeep] = useState<string[] | null>(null);
  const [unpin, setUnpin] = useState<{ id: string; reason: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  const suggest = async () => {
    if (busy || pinned.length < 2) return;
    if (!navigator.onLine) return toast("AI needs a connection");
    const ticket = ++request.current;
    setBusy(true);
    try {
      const token = await getAuthInstance().currentUser?.getIdToken();
      const now = Date.now();
      const payload = pinsPayload(
        pinned.map((n) => {
          const d = noteDate(n, now);
          return {
            id: n.id,
            title: n.title,
            body: n.body,
            edited: (now - n.updatedAt) / DAY,
            created: (now - n.createdAt) / DAY,
            date: d ? (dateGroup(d, now) === "Past due" ? `${dateLabel(d, now)} (passed)` : dateLabel(d, now)) : undefined,
          };
        }),
      );
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (request.current !== ticket) return;
      if (!res.ok) throw new Error(data.error || "AI couldn't tidy pins");
      const advice = sanitizePinAdvice(payload.notes.map((n) => n.id), data);
      setKeep(advice.keep);
      setUnpin(advice.unpin);
    } catch (e) {
      if (request.current === ticket) toast(e instanceof Error ? e.message : "AI couldn't tidy pins");
    } finally {
      if (request.current === ticket) setBusy(false);
    }
  };

  const move = (i: number, by: -1 | 1) =>
    setKeep((k) => {
      if (!k) return k;
      const j = i + by;
      if (j < 0 || j >= k.length) return k;
      const next = [...k];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const toUnpin = (id: string) => {
    setKeep((k) => k?.filter((x) => x !== id) ?? k);
    setUnpin((u) => [...u, { id, reason: "" }]);
  };
  const toKeep = (id: string) => {
    setUnpin((u) => u.filter((x) => x.id !== id));
    setKeep((k) => (k ? [...k, id] : k));
  };

  const apply = () => {
    if (!keep) return;
    const live = getState().notes;
    const before = new Map<string, Pick<Note, "pinned" | "pinOrder">>();
    const remember = (id: string) => {
      const n = live.get(id);
      if (n && !before.has(id)) before.set(id, { pinned: n.pinned, pinOrder: n.pinOrder ?? null });
    };
    let unpinned = 0;
    for (const { id } of unpin) {
      const n = live.get(id);
      if (!n?.pinned) continue;
      remember(id);
      updateNote(id, { pinned: false, pinOrder: null }, { touch: false });
      unpinned++;
    }
    const kept = keep.filter((id) => live.get(id)?.pinned);
    for (const [id, pinOrder] of pinOrderPatches(kept, live)) {
      remember(id);
      updateNote(id, { pinOrder }, { touch: false });
    }
    onClose();
    if (!before.size) return toast("Pins already in that order");
    toast(unpinned ? `Unpinned ${unpinned}, kept ${kept.length} in order` : "Pinned notes reordered", {
      label: "Undo",
      run: () => before.forEach((patch, id) => updateNote(id, patch, { touch: false })),
    });
  };

  const close = () => {
    request.current++;
    onClose();
  };

  const reasonOf = new Map(unpin.map((u) => [u.id, u.reason]));

  return (
    <Sheet title="Tidy pinned notes with AI" onClose={close} wide hidden={hidden}>
      <p className="filing-intro">
        {keep
          ? "Reorder with the arrows, and move notes between the lists. Nothing changes until you confirm."
          : `${pinned.length} pinned notes. The AI suggests which to unpin and an order for the rest; nothing changes until you confirm. Tap a note to look at it.`}
      </p>
      <div className={`sheet-list filing-list${busy ? " busy" : ""}`}>
        {keep ? (
          <>
            <div className="filing-heading">Keep pinned · {keep.length}</div>
            {keep.length === 0 && <p className="filing-empty">Nothing stays pinned.</p>}
            {keep.map((id, i) => {
              const n = byId.get(id);
              if (!n) return null;
              return (
                <div key={id} className="filing-row pin-row">
                  <span className="pin-rank">{i + 1}</span>
                  <NoteName note={n} onOpen={onOpenNote} />
                  <button className="icon-btn sm" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                    <ArrowUpIcon size={17} />
                  </button>
                  <button className="icon-btn sm" aria-label="Move down" disabled={i === keep.length - 1} onClick={() => move(i, 1)}>
                    <ArrowDownIcon size={17} />
                  </button>
                  <button className="icon-btn sm" aria-label="Unpin" title="Unpin" onClick={() => toUnpin(id)}>
                    <CloseIcon size={17} />
                  </button>
                </div>
              );
            })}
            <div className="filing-heading">Unpin · {unpin.length}</div>
            {unpin.length === 0 && <p className="filing-empty">The AI would keep every pin.</p>}
            {unpin.map(({ id }) => {
              const n = byId.get(id);
              if (!n) return null;
              const reason = reasonOf.get(id);
              return (
                <div key={id} className="filing-row pin-row off">
                  <NoteName note={n} onOpen={onOpenNote} extra={reason ? <small className="pin-reason">{reason}</small> : null} />
                  <button className="btn ghost sm" onClick={() => toKeep(id)} title="Keep it pinned">
                    <PinIcon size={15} />
                    Keep
                  </button>
                </div>
              );
            })}
          </>
        ) : (
          pinned.map((n, i) => (
            <div key={n.id} className="filing-row static pin-row">
              <span className="pin-rank">{i + 1}</span>
              <NoteName note={n} onOpen={onOpenNote} />
            </div>
          ))
        )}
      </div>
      <div className="filing-actions">
        {keep ? (
          <>
            <button type="button" className="btn ghost" onClick={() => setKeep(null)}>
              Back
            </button>
            <button type="button" className="btn primary" onClick={apply}>
              {unpin.length ? `Unpin ${unpin.length}, keep ${keep.length}` : "Save order"}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn ghost" onClick={close}>
              Close
            </button>
            <button type="button" className="btn primary" disabled={busy || pinned.length < 2} onClick={suggest}>
              <SparkIcon size={18} />
              {busy ? "Asking AI…" : "Suggest"}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
