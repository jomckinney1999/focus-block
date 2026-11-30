/**
 * The user's saved backgrounds, kept in this browser only.
 * Files live in IndexedDB; each one's name, thumbnail and look (dim, blur) live in localStorage.
 */
import { parseYouTube, youTubeThumb } from "@/lib/youtube";

export type Look = { dim: number; blur: number; auto: boolean };
/** A YouTube background: which video, where to start, and whether to play its sound (and how loud). */
export type YouTubeBgInfo = { id: string; start: number; audio: boolean; volume: number };
export type SavedBg = {
  id: string;
  name: string;
  kind: "image" | "video" | "youtube";
  /** Set for backgrounds added by link; uploads are read from IndexedDB. */
  url?: string;
  thumb?: string;
  /** The dim this picture needs for the clock to stay readable, worked out when it was added. */
  autoDim: number;
  look: Look;
  added: number;
  yt?: YouTubeBgInfo;
};

export const MAX_BACKGROUNDS = 24;
const DB = "undercurrent";
const STORE = "files";
const LIST = "undercurrent.backgrounds";
const LEGACY_KEY = "background"; // the single upload saved before the library existed
const FALLBACK_DIM = 0.45; // when a picture can't be measured (a link from a site that blocks it)

export const isVideoUrl = (s: string) => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(s);

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error ?? req.error);
    tx.onabort = () => reject(tx.error ?? new Error("aborted"));
  });
}

export function listBackgrounds(): SavedBg[] {
  try {
    const l = JSON.parse(localStorage.getItem(LIST) || "[]");
    return Array.isArray(l) ? l : [];
  } catch {
    return [];
  }
}

function writeList(list: SavedBg[]) {
  try {
    localStorage.setItem(LIST, JSON.stringify(list));
  } catch {
    // Storage full: drop thumbnails rather than lose the list.
    try { localStorage.setItem(LIST, JSON.stringify(list.map((b) => ({ ...b, thumb: undefined })))); } catch { /* ignore */ }
  }
}

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** How much to dim a picture so white text on it stays readable. */
export function dimFor(pixels: Uint8ClampedArray, w: number, h: number) {
  let sum = 0, sq = 0, wsum = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = (0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]) / 255;
      // The clock sits in the middle, so the middle counts double.
      const wt = x > w * 0.2 && x < w * 0.8 && y > h * 0.2 && y < h * 0.8 ? 2 : 1;
      sum += l * wt; sq += l * l * wt; wsum += wt;
    }
  }
  const mean = sum / wsum;
  const std = Math.sqrt(Math.max(0, sq / wsum - mean * mean));
  // Bright pictures need more dimming; busy (high-contrast) ones a little more.
  return Math.round(clamp(0.2 + Math.max(0, mean - 0.25) * 0.9 + std * 0.4, 0.2, 0.7) * 20) / 20;
}

/** Loads a picture or a video frame, makes a small thumbnail, and measures how much it needs dimming. */
export async function analyze(src: string, kind: "image" | "video", crossOrigin = false): Promise<{ thumb?: string; dim: number }> {
  const el = await new Promise<HTMLImageElement | HTMLVideoElement | null>((resolve) => {
    const timer = setTimeout(() => resolve(null), 8000);
    const done = (v: HTMLImageElement | HTMLVideoElement | null) => { clearTimeout(timer); resolve(v); };
    if (kind === "image") {
      const img = new Image();
      if (crossOrigin) img.crossOrigin = "anonymous";
      img.onload = () => done(img);
      img.onerror = () => done(null);
      img.src = src;
    } else {
      const v = document.createElement("video");
      if (crossOrigin) v.crossOrigin = "anonymous";
      v.muted = true;
      v.playsInline = true;
      v.preload = "auto";
      v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 3) / 3); };
      v.onseeked = () => done(v);
      v.onerror = () => done(null);
      v.src = src;
    }
  });
  if (!el) return { dim: FALLBACK_DIM };
  const sw = el instanceof HTMLVideoElement ? el.videoWidth : el.naturalWidth;
  const sh = el instanceof HTMLVideoElement ? el.videoHeight : el.naturalHeight;
  if (!sw || !sh) return { dim: FALLBACK_DIM };
  const W = 192, H = 108;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d");
  if (!ctx) return { dim: FALLBACK_DIM };
  // Cover-fit, like the background itself.
  const s = Math.max(W / sw, H / sh);
  ctx.drawImage(el, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
  try {
    const dim = dimFor(ctx.getImageData(0, 0, W, H).data, W, H);
    return { dim, thumb: c.toDataURL("image/jpeg", 0.72) };
  } catch {
    return { dim: FALLBACK_DIM }; // the site doesn't allow reading its pixels
  }
}

function addToList(item: SavedBg) {
  const list = [item, ...listBackgrounds()];
  writeList(list);
  return list;
}

export class LibraryFullError extends Error {}

export async function addFile(file: Blob, name: string): Promise<{ item: SavedBg; list: SavedBg[] }> {
  if (listBackgrounds().length >= MAX_BACKGROUNDS) throw new LibraryFullError();
  const id = newId();
  const kind = file.type.startsWith("video") ? "video" : "image";
  await idb("readwrite", (s) => s.put(file, `bg:${id}`));
  const tmp = URL.createObjectURL(file);
  const { thumb, dim } = await analyze(tmp, kind);
  URL.revokeObjectURL(tmp);
  const item: SavedBg = {
    id, kind, thumb,
    name: name.replace(/\.[^.]+$/, "").slice(0, 40) || "My background",
    autoDim: dim, look: { dim, blur: 0, auto: true }, added: Date.now(),
  };
  return { item, list: addToList(item) };
}

export async function addUrl(url: string): Promise<{ item: SavedBg; list: SavedBg[] }> {
  if (listBackgrounds().length >= MAX_BACKGROUNDS) throw new LibraryFullError();
  const kind = isVideoUrl(url) ? "video" : "image";
  const { thumb, dim } = await analyze(url, kind, true);
  let name = "Linked background";
  try { name = decodeURIComponent(new URL(url).pathname.split("/").pop() || "").replace(/\.[^.]+$/, "").slice(0, 40) || new URL(url).hostname; } catch { /* keep default */ }
  const item: SavedBg = { id: newId(), kind, url, thumb, name, autoDim: dim, look: { dim, blur: 0, auto: true }, added: Date.now() };
  return { item, list: addToList(item) };
}

/** Saves a YouTube link. Its title comes from YouTube's oEmbed when reachable. */
export async function addYouTube(url: string): Promise<{ item: SavedBg; list: SavedBg[] }> {
  if (listBackgrounds().length >= MAX_BACKGROUNDS) throw new LibraryFullError();
  const ref = parseYouTube(url);
  if (!ref) throw new Error("not a YouTube link");
  let name = "YouTube video";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${ref.id}`)}`, { signal: ctrl.signal });
    clearTimeout(t);
    if (r.ok) name = String((await r.json()).title || name).slice(0, 60);
  } catch { /* no title: keep the default */ }
  // Video can't be measured from here (another site's pixels), so start a little darker than a picture.
  const dim = 0.5;
  const item: SavedBg = {
    id: newId(), kind: "youtube", url: `https://www.youtube.com/watch?v=${ref.id}${ref.start ? `&t=${ref.start}` : ""}`,
    thumb: youTubeThumb(ref.id), name, autoDim: dim, look: { dim, blur: 0, auto: true }, added: Date.now(),
    yt: { id: ref.id, start: ref.start, audio: false, volume: 0.7 },
  };
  return { item, list: addToList(item) };
}

export async function removeBackground(id: string) {
  const list = listBackgrounds().filter((b) => b.id !== id);
  writeList(list);
  await idb("readwrite", (s) => s.delete(`bg:${id}`)).catch(() => undefined);
  return list;
}

export function updateBackground(id: string, patch: Partial<Pick<SavedBg, "name" | "look" | "yt">>) {
  const list = listBackgrounds().map((b) => (b.id === id ? { ...b, ...patch } : b));
  writeList(list);
  return list;
}

/** A URL the page can show: the link itself, or an object URL for an upload (caller revokes it). */
export async function backgroundSrc(id: string, url?: string): Promise<string | null> {
  if (url) return url;
  const blob = await idb<Blob | undefined>("readonly", (s) => s.get(`bg:${id}`)).catch(() => undefined);
  return blob ? URL.createObjectURL(blob) : null;
}

/** Moves a background saved by the old single-background version into the library. Returns its id. */
export async function migrateLegacy(oldUrl?: string): Promise<string | undefined> {
  try {
    const blob = await idb<Blob | undefined>("readonly", (s) => s.get(LEGACY_KEY)).catch(() => undefined);
    if (blob) {
      const { item } = await addFile(blob, "My background");
      await idb("readwrite", (s) => s.delete(LEGACY_KEY)).catch(() => undefined);
      return item.id;
    }
    if (oldUrl) return (await addUrl(oldUrl)).item.id;
  } catch { /* nothing to move, or storage unavailable */ }
  return undefined;
}
