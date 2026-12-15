"use client";

import { Bytes, doc, getDoc, getDocFromCache, serverTimestamp, setDoc } from "firebase/firestore";
import { getDb } from "./firebase";

/**
 * Images in notes. Each image is one Firestore document, `images/<id>`, holding
 * the picture itself (shrunk to fit Firestore's 1 MiB document limit), and the
 * note's text refers to it as `![](img:<id>)`. Like notes, images work offline
 * once seen on a device: Firestore's cache keeps them.
 */

const MAX_SIDE = 1600;
/** Stay well under Firestore's 1 MiB per document. */
const MAX_BYTES = 700_000;

export const IMG_SCHEME = "img:";

export const imageMarkdown = (id: string, alt = "") => `![${alt.replace(/[\[\]\n]/g, "")}](${IMG_SCHEME}${id})`;

const urls = new Map<string, Promise<string>>();

/** Shrink a picture to at most MAX_SIDE px and MAX_BYTES, as WebP or JPEG. */
async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const bitmap = await createImageBitmap(file);
  let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  let quality = 0.82;
  try {
    for (let attempt = 0; attempt < 8; attempt++) {
      const w = Math.max(1, Math.round(bitmap.width * scale));
      const h = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; // JPEG has no transparency: put see-through screenshots on white
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(bitmap, 0, 0, w, h);
      let blob = await toBlob(canvas, "image/webp", quality);
      if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", quality);
      if (!blob) throw new Error("Couldn't read that image");
      if (blob.size <= MAX_BYTES) return { blob, w, h };
      if (quality > 0.6) quality -= 0.1;
      else scale *= 0.75;
    }
  } finally {
    bitmap.close();
  }
  throw new Error("That image is too large");
}

const toBlob = (c: HTMLCanvasElement, type: string, q: number) => new Promise<Blob | null>((r) => c.toBlob(r, type, q));

/** Save a picture for a note; returns the Markdown that shows it. */
export async function saveImage(file: Blob, noteId: string): Promise<string> {
  const { blob, w, h } = await shrink(file);
  const ref = doc(getDb(), "images", newId());
  const data = new Uint8Array(await blob.arrayBuffer());
  urls.set(ref.id, Promise.resolve(URL.createObjectURL(blob)));
  // Not awaited: offline, the write waits in Firestore's queue and the picture shows meanwhile.
  setDoc(ref, { data: Bytes.fromUint8Array(data), type: blob.type, w, h, note: noteId, createdAt: Date.now(), syncedAt: serverTimestamp() }).catch(
    (e) => console.error("Image upload failed", e),
  );
  return imageMarkdown(ref.id);
}

function newId() {
  const a = new Uint8Array(15);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"[b % 62]).join("");
}

/** An object URL for an `img:<id>` picture (cached for the session). */
export function imageUrl(id: string): Promise<string> {
  let p = urls.get(id);
  if (!p) {
    p = (async () => {
      const ref = doc(getDb(), "images", id);
      const snap = await getDocFromCache(ref).catch(() => getDoc(ref));
      const d = snap.data();
      if (!d?.data) throw new Error("Image not found");
      const bytes = (d.data as Bytes).toUint8Array();
      return URL.createObjectURL(new Blob([bytes as BlobPart], { type: typeof d.type === "string" ? d.type : "image/jpeg" }));
    })();
    p.catch(() => urls.delete(id)); // try again next time
    urls.set(id, p);
  }
  return p;
}

/** Point an <img> at its picture: `img:<id>` sources load from Firestore. */
export function loadInto(img: HTMLImageElement, src: string, onLoad?: () => void) {
  if (onLoad) img.addEventListener("load", onLoad, { once: true });
  if (!src.startsWith(IMG_SCHEME)) {
    if (/^https?:\/\//i.test(src)) img.src = src;
    return;
  }
  imageUrl(src.slice(IMG_SCHEME.length)).then(
    (url) => (img.src = url),
    () => img.classList.add("missing"),
  );
}

/** Fill in every `<img data-img>` that rendered Markdown left without a source. */
export function hydrateImages(root: HTMLElement | null) {
  root?.querySelectorAll<HTMLImageElement>("img[data-img]:not([src])").forEach((img) => loadInto(img, img.dataset.img!));
}

/** Image files from a paste or drop. */
export function imageFiles(data: DataTransfer | null): File[] {
  return data ? [...data.files].filter((f) => f.type.startsWith("image/")) : [];
}
