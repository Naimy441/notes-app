import { noteUrl } from "./router";
import { getState } from "./store";
import { resolveWikilink } from "./wikilinks.mjs";

/** The URL a [[wikilink]] opens, or null if it points at no note. */
export function wikilinkHref(target: string): string | null {
  const hit = resolveWikilink(getState().notes.values(), target);
  return hit ? noteUrl(hit.note.id) : null;
}

/**
 * Give a rendered `a.wikilink` a real href, so the browser's own
 * ⌘/Ctrl-click, middle-click and "Open in new tab" work on it.
 * Resolved lazily (on hover, press or right-click) so links follow renames.
 */
export function prepareWikilinkAnchor(el: EventTarget | null) {
  const a = el instanceof Element ? el.closest<HTMLAnchorElement>("a.wikilink") : null;
  if (!a) return;
  const href = wikilinkHref(a.dataset.wikilink ?? "");
  if (href) a.setAttribute("href", href);
  else a.removeAttribute("href");
}
