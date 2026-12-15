"use client";

import { useMemo } from "react";
import { dateGroup, dateLabel, type DateGroup, type Dated } from "@/lib/dates";
import { noteLabel } from "@/lib/filing";
import { navigate } from "@/lib/router";
import type { Note } from "@/lib/types";
import { CalendarIcon } from "./icons";
import { NoteGrid } from "./NoteGrid";

type GridProps = {
  dateKey: "updatedAt" | "createdAt";
  onOpen: (id: string, el: HTMLElement) => void;
  onWikilink: (t: string, opts?: { newTab?: boolean }) => void;
};

const GROUPS: DateGroup[] = ["Past due", "Today", "Tomorrow", "Next 7 days", "Later"];

/** Every note with a date, soonest first, under Past due / Today / Tomorrow / Next 7 days / Later. */
export function UpcomingView({ dated, now, gridProps }: { dated: Dated[]; now: number; gridProps: GridProps }) {
  const groups = useMemo(() => {
    const by = new Map<DateGroup, Note[]>();
    for (const d of dated) {
      const g = dateGroup(d.date, now);
      if (!by.has(g)) by.set(g, []);
      by.get(g)!.push(d.note);
    }
    return GROUPS.filter((g) => by.has(g)).map((g) => [g, by.get(g)!] as const);
  }, [dated, now]);

  return (
    <>
      <h1 className="page-title">Upcoming</h1>
      {groups.length ? (
        groups.map(([g, notes]) => (
          <section key={g} className={`upcoming-group${g === "Past due" ? " past" : ""}`}>
            <div className="section-label">
              {g}
              <span className="section-count">{notes.length}</span>
            </div>
            <NoteGrid notes={notes} resetKey={`upcoming:${g}`} showFolder {...gridProps} />
          </section>
        ))
      ) : (
        <div className="empty">
          <CalendarIcon size={72} />
          <div>Notes with an upcoming date appear here</div>
          <p className="empty-hint">
            Open a note and choose ⋯ → Set date, or write a date in it, like “Dec 20 at 3pm”.
          </p>
        </div>
      )}
    </>
  );
}

/** The next week's dated notes, as a row of chips above the Notes list. */
export function ComingUp({ dated, now, onOpen }: { dated: Dated[]; now: number; onOpen: (id: string, el: HTMLElement) => void }) {
  const soon = dated.filter((d) => dateGroup(d.date, now) !== "Later");
  if (!soon.length) return null;
  const shown = soon.slice(0, 8);
  return (
    <div className="coming-up" aria-label="Coming up">
      <div className="section-row">
        <span className="section-label">
          Coming up<span className="section-count">{soon.length}</span>
        </span>
        <button className="text-btn" onClick={() => navigate({ view: "upcoming", note: null, q: null })}>
          See all
        </button>
      </div>
      <div className="coming-up-row">
        {shown.map(({ note, date }) => (
          <button
            key={note.id}
            className={`due-chip${dateGroup(date, now) === "Past due" ? " past" : ""}`}
            onClick={(e) => onOpen(note.id, e.currentTarget)}
            style={note.color ? ({ "--note-color": note.color } as React.CSSProperties) : undefined}
          >
            <span className="due-chip-date">
              <CalendarIcon size={13} />
              {dateLabel(date, now)}
            </span>
            <span className="due-chip-title" dir="auto">
              {noteLabel(note)}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
