"use client";

import { useEffect, useRef } from "react";
import { loadYouTubeApi, youTubeError, type YTPlayer } from "@/lib/youtube";
import { cn } from "@/lib/utils";

/**
 * A YouTube video as a full-bleed, looping background (official IFrame Player API, privacy-enhanced host).
 * It always starts muted (browsers only autoplay silent video); `volume` > 0 turns its sound on.
 */
export function YouTubeBg({ id, start, volume, onError, className, style }: {
  id: string; start: number; volume: number; onError: (msg: string) => void;
  className?: string; style?: React.CSSProperties;
}) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const vol = useRef(volume);
  const errRef = useRef(onError);
  useEffect(() => { errRef.current = onError; }, [onError]);

  const applyVolume = (v: number) => {
    const p = player.current;
    if (!p || !ready.current) return;
    if (v > 0) { p.unMute(); p.setVolume(Math.round(v * 100)); }
    else p.mute();
  };

  useEffect(() => {
    let cancelled = false;
    const el = document.createElement("div");
    host.current?.appendChild(el);
    const slow = setTimeout(() => { if (!ready.current) errRef.current("Couldn't reach YouTube. Check your connection, or allow youtube.com if a blocker is on."); }, 12_000);
    loadYouTubeApi()
      .then((YT) => {
        if (cancelled) return;
        player.current = new YT.Player(el, {
          videoId: id,
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 1, mute: 1, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, rel: 0,
            playsinline: 1, modestbranding: 1, loop: 1, playlist: id, start,
          },
          events: {
            onReady: (e) => {
              ready.current = true;
              clearTimeout(slow);
              e.target.playVideo();
              applyVolume(vol.current);
            },
            // 0 = ended: go back to the start (loop also covers this, but not for every video).
            onStateChange: (e) => { if (e.data === 0) { e.target.seekTo(start, true); e.target.playVideo(); } },
            onError: (e) => errRef.current(youTubeError(e.data)),
          },
        });
      })
      .catch(() => errRef.current("Couldn't reach YouTube. Check your connection, or allow youtube.com if a blocker is on."));
    return () => {
      cancelled = true;
      clearTimeout(slow);
      ready.current = false;
      try { player.current?.destroy(); } catch { /* already gone */ }
      player.current = null;
      el.remove();
    };
  }, [id, start]);

  useEffect(() => {
    vol.current = volume;
    applyVolume(volume);
  }, [volume]);

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} style={style} aria-hidden data-testid="yt-bg">
      {/* Cover-fit a 16:9 frame to any screen shape. */}
      <div ref={host} className="absolute left-1/2 top-1/2 h-[max(100%,56.25vw)] w-[max(100%,177.78vh)] -translate-x-1/2 -translate-y-1/2 [&_iframe]:h-full [&_iframe]:w-full" />
    </div>
  );
}
