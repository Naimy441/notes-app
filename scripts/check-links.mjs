// Check every [[wikilink]] in ./notes/ the way the app resolves it.
//
//   npm run notes:links            # broken and ambiguous links
//   npm run notes:links -- --all   # also list every working link and what it opens
//
// Works offline on the last `npm run notes:download` (plus your local edits),
// so run it before `npm run notes:push`. Exits 1 if any link is broken.
// How links resolve: docs/wikilinks.md.

import path from "node:path";
import { REPO_DIR, readFolder, readManifest } from "./lib/notes-files.mjs";
import { noteLocation, resolveWikilink } from "../lib/wikilinks.mjs";

const dir = path.join(REPO_DIR, "notes");
const all = process.argv.includes("--all");
const manifest = readManifest(dir);
if (!manifest) {
  console.error("No ./notes/ download found. Run `npm run notes:download` first.");
  process.exit(1);
}

const { notes } = readFolder(dir);
// Notes still use their stored path for the last fallback tier; a new note gets its file path when pushed.
for (const n of notes) if (n.id && n.id in manifest.notes) n.path = manifest.notes[n.id].path ?? null;
for (const n of notes) n.id ??= `(new) ${n.path}`;

// `![[file]]` is an embed (images from the Keep import), not a note link.
const WIKILINK = /(?<!!)\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g;
const where = (n) => `${noteLocation(n)}.md`;
let total = 0;
const broken = [];
const ambiguous = [];
const ok = [];
for (const n of notes) {
  for (const m of n.body.matchAll(WIKILINK)) {
    total++;
    const hit = resolveWikilink(notes, m[1]);
    const line = `  ${where(n)}: ${m[0]}`;
    if (!hit) broken.push(line);
    else if (hit.ambiguous) ambiguous.push(`${line}\n      → opens ${where(hit.note)} (several notes match by ${hit.via}; use an [[id:…]] link)`);
    else ok.push(`${line}\n      → ${where(hit.note)} (by ${hit.via})`);
  }
}

console.log(`${total} links in ${notes.length} notes: ${ok.length} ok, ${ambiguous.length} ambiguous, ${broken.length} broken.`);
if (broken.length) console.log(`\nBroken (open nothing):\n${broken.join("\n")}`);
if (ambiguous.length) console.log(`\nAmbiguous:\n${ambiguous.join("\n")}`);
if (all && ok.length) console.log(`\nWorking:\n${ok.join("\n")}`);
if (broken.length) process.exit(1);
