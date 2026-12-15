# Links between notes (`[[wikilinks]]`)

A note can link to another note with double brackets. Clicking the link, in a card or in the editor, opens that note.

## Link formats

| Write | Opens | Survives a rename or move? |
| --- | --- | --- |
| `[[id:Ab3dE…\|Label]]` | The note with that id | **Yes.** Use this whenever you can |
| `[[Folder/Sub/Name\|Label]]` | The note named *Name* in *Folder/Sub* | No |
| `[[Name\|Label]]` | The note named *Name*, in any folder | No (rename) / yes (move) |
| `[[Name]]` | Same, and shows *Name* as the link text | No (rename) / yes (move) |

- **Label** is the text shown for the link. Without one, an id link shows "linked note", so give id links a label.
- **Name** is the note's title or, for an untitled note, its creation time, as in `Oct 8, 2026, 1.22 AM`. It's the same name `npm run notes:download` gives the note's file, without `.md` (an optional `.md` is ignored).
- A `#heading` after the target is ignored: `[[Name#Section]]` opens *Name*.
- `![[photo.jpg]]` is an image embed left over from the Keep import, not a note link.
- Links never open notes in the Trash.

### Following a link

| Do | What happens |
| --- | --- |
| Click (or tap) a link in an open note | The linked note opens in its place. **Back** (the editor's ← or the browser's back) returns to the note you came from. Links can be chained, and each Back steps back through them. Back on the first note closes the editor as usual. |
| Click a link on a card in the list | Opens the note just as tapping the card would. Back closes it. |
| ⌘/Ctrl-click or middle-click a link | Opens the note in a **new tab** (cards and the editor). |
| Right-click / long-press a link on a card | The browser's own menu, including *Open in New Tab*. Card links get their real URL (`/?v=notes#n=<id>`) when you point at or press them. |

Before leaving a note through a link, its pending edits are saved and dictation stops. The history entry for a note opened from another note is marked `linked` (see `navigate()` and `isLinkedEntry()` in `lib/router.ts`). That mark is how the editor's ← knows to step back instead of closing.

### Getting a note's id link

- **In the app:** open the note → ⋯ → **Copy note link**. This copies `[[id:…|Title]]`, ready to paste into another note.
- **In `./notes/`:** the id is the `id:` line in the file's frontmatter.

## How a link is resolved

`lib/wikilinks.mjs` → `resolveWikilink()` is used by both the app and the scripts. It tries these in order, and the first that matches wins:

1. **`id:`**: the note with that id.
2. **Exact location**: current folder and name, such as `Ideas/AI/Agentscale`.
3. **Exact title**: this also covers titles that contain `/`, such as `[[Antioch/Laporte Run Next Month]]`.
4. **End of the location**: `Agentscale` or `AI/Agentscale`, matched at a `/`.
5. **Stored import path**: the note's original Obsidian/Keep path. Older links from the import still work through this, even after the note was moved or renamed.

If one step matches several notes, the most recently modified one opens. `notes:links` reports this as **ambiguous**. Duplicate names can happen with two untitled notes created in the same minute, or two notes with the same title in one folder. An id link avoids this.

> Untitled names use the local time zone of whatever runs the code (your browser, or the Mac running the scripts). A name-based link to an untitled note can break if you change time zones. An id link can't.

## Checking links: `npm run notes:links`

```bash
npm run notes:download        # if ./notes/ isn't current
npm run notes:links           # summary, plus any broken or ambiguous links
npm run notes:links -- --all  # also every working link and the note it opens
```

- It resolves exactly as the app does. It runs offline on `./notes/` (your local edits included), so run it before `notes:push`.
- It exits with code 1 if a link is broken.
- `notes:download` saves each note's stored import path in `notes/.manifest.json` (`notes[id].path`). The checker uses it for step 5, so its results match the app's.

## For Claude / scripts writing links

- Prefer `[[id:<frontmatter id>|<label>]]`. A note that doesn't have an id yet (a new file) gets one when pushed. Link to it by `Folder/Name`, or re-download after the push and switch to its id.
- Don't put a labelled link inside a Markdown table: the `|` before the label ends the table cell. Use a list instead.
- Run `npm run notes:links` before pushing.
