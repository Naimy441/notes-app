"use client";

import { useState } from "react";
import { dayString, fullDateLabel, noteDate, timeString } from "@/lib/dates";
import type { Note } from "@/lib/types";
import { Sheet } from "./overlays";

/**
 * Set, change or clear a note's date. `due` is written as "YYYY-MM-DD" or
 * "YYYY-MM-DDTHH:mm"; "" turns dates off for the note, text included.
 */
export function DateSheet({ note, onSave, onClose }: { note: Note; onSave: (due: string | null) => void; onClose: () => void }) {
  const current = noteDate(note);
  // Defaults to tomorrow when the note has no date yet.
  const [day, setDay] = useState(() => dayString(current?.at ?? Date.now() + 86_400_000));
  const [time, setTime] = useState(current && !current.allDay ? timeString(current.at) : "");
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(day);

  return (
    <Sheet title="Date" onClose={onClose}>
      <div className="date-sheet">
        {current?.source === "text" && (
          <p className="date-found">
            Found in the note: “{current.match}” ({fullDateLabel(current)}). Set a date here to use that instead.
          </p>
        )}
        {note.due === "" && <p className="date-found">Dates written in this note are ignored.</p>}
        <label className="field">
          <span>Day</span>
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
        </label>
        <label className="field">
          <span>Time (optional)</span>
          <div className="field-row">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            {time && (
              <button type="button" className="text-btn" onClick={() => setTime("")}>
                All day
              </button>
            )}
          </div>
        </label>
        <div className="filing-actions">
          {current?.source === "set" && (
            <button type="button" className="btn ghost" onClick={() => onSave(null)}>
              Remove date
            </button>
          )}
          {current?.source === "text" && (
            <button type="button" className="btn ghost" onClick={() => onSave("")} title="Don't list this note under Upcoming">
              Ignore dates in note
            </button>
          )}
          {note.due === "" && (
            <button type="button" className="btn ghost" onClick={() => onSave(null)}>
              Read dates again
            </button>
          )}
          <button type="button" className="btn primary" disabled={!valid} onClick={() => onSave(time ? `${day}T${time}` : day)}>
            Save
          </button>
        </div>
      </div>
    </Sheet>
  );
}
