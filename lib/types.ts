export interface Note {
  id: string;
  title: string;
  body: string;
  /** Vault-relative folder path, e.g. "Ideas/AI". "" is the vault root. */
  folder: string;
  pinned: boolean;
  archived: boolean;
  deleted: boolean;
  /** ms since epoch */
  createdAt: number;
  /** ms since epoch; also the last-writer-wins version */
  updatedAt: number;
  /** Highlight color for the note's border, as "#rrggbb"; null for none. */
  color?: string | null;
  /**
   * The note's date, local time: "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm".
   * "" means "no date" and also stops dates in the text from being picked up.
   * null/undefined: none set, so a date written in the text may be used (lib/dates.ts).
   */
  due?: string | null;
  /** Position among pinned notes (lower first); null sorts as newest pin, before ordered ones. */
  pinOrder?: number | null;
  /** Stored import path, the last fallback when resolving [[wikilinks]] (lib/wikilinks.mjs). */
  path?: string | null;
  /** Extra YAML frontmatter preserved from the import. */
  fm?: string | null;
}

export interface FolderDoc {
  id: string;
  path: string;
  deleted: boolean;
  updatedAt: number;
}

export interface FolderNode {
  path: string;
  name: string;
  parent: string;
  children: string[];
  /** Non-archived, non-deleted notes directly inside this folder. */
  notes: Note[];
  /** Same, recursively including subfolders. */
  total: number;
}

export type SortKey = "updatedAt" | "createdAt";
export type ThemePref = "system" | "light" | "dark";
