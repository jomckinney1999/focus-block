/** YouTube backgrounds: link parsing and the official IFrame Player API. */

export type YouTubeRef = { id: string; start: number };

/** Reads a time like "90", "90s", "1m30s" or "1h2m3s" into seconds. */
function seconds(t: string | null): number {
  if (!t) return 0;
  if (/^\d+$/.test(t)) return Number(t);
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/**
 * Accepts the usual YouTube links: watch?v=, youtu.be/, shorts/, live/, embed/, music.youtube.com,
 * with an optional t= / start= time. Returns null for anything else.
 */
export function parseYouTube(input: string): YouTubeRef | null {
  let u: URL;
  try { u = new URL(input.trim()); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/);
      if (m) id = m[1];
    }
  }
  if (!id || !/^[\w-]{11}$/.test(id)) return null;
  return { id, start: seconds(u.searchParams.get("t") ?? u.searchParams.get("start")) };
}

export const youTubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

// ------------------------------------------------------------------ the IFrame API (loaded once)

export type YTPlayer = {
  playVideo(): void; pauseVideo(): void; mute(): void; unMute(): void; isMuted(): boolean;
  setVolume(v: number): void; seekTo(s: number, allowSeekAhead?: boolean): void; destroy(): void;
};
type YTNamespace = {
  Player: new (el: HTMLElement, opts: {
    videoId: string; host?: string; width?: string; height?: string;
    playerVars?: Record<string, string | number>;
    events?: { onReady?: (e: { target: YTPlayer }) => void; onStateChange?: (e: { data: number; target: YTPlayer }) => void; onError?: (e: { data: number }) => void };
  }) => YTPlayer;
};
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

let api: Promise<YTNamespace> | null = null;
export function loadYouTubeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (api) return api;
  api = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); if (window.YT) resolve(window.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.async = true;
    s.onerror = () => { api = null; reject(new Error("YouTube didn't load")); };
    document.head.appendChild(s);
  });
  return api;
}

/** What YouTube's error codes mean, in plain words. */
export function youTubeError(code: number) {
  if (code === 101 || code === 150 || code === 153) return "This video's owner doesn't allow it to play on other sites. Try another link.";
  if (code === 100) return "That video isn't available (removed or private).";
  return "That YouTube link didn't play. Try another one.";
}
