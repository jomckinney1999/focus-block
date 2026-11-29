"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Pause, Play, Volume2, VolumeX } from "lucide-react";

const VIBES = ["Noir jazz", "Lo-fi at 2am", "Rain on glass", "First snow", "Fireflies", "Campfire", "Your own photo", "Your timer"];

/** The promo reel: plays while it's on screen, pauses when it isn't (and stays still for reduced motion). */
export function ReelVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const userPaused = useRef(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      userPaused.current = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reads a browser-only setting once after mount
      setPaused(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !userPaused.current) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.35 });
    io.observe(v);
    return () => io.disconnect();
  }, []);

  const toggle = () => {
    const v = ref.current;
    if (!v) return;
    if (v.paused) { userPaused.current = false; v.play().catch(() => {}); setPaused(false); }
    else { userPaused.current = true; v.pause(); setPaused(true); }
  };

  const toggleSound = () => {
    const v = ref.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
    if (v.muted) return;
    // Hearing it from the start is nicer than joining mid-phrase.
    v.currentTime = 0;
    userPaused.current = false;
    v.play().catch(() => {});
    setPaused(false);
    // Only one thing on the page makes sound at a time.
    window.dispatchEvent(new CustomEvent("undercurrent:audio", { detail: "reel" }));
  };

  // Another demo started its sound: the reel goes quiet.
  useEffect(() => {
    const other = (e: Event) => {
      if ((e as CustomEvent).detail === "reel" || !ref.current) return;
      ref.current.muted = true;
      setMuted(true);
    };
    window.addEventListener("undercurrent:audio", other);
    return () => window.removeEventListener("undercurrent:audio", other);
  }, []);

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative w-full overflow-hidden rounded-3xl shadow-[0_30px_120px_-30px_rgba(226,180,106,0.35)] ring-1 ring-white/15">
        <video
          ref={ref}
          src="/media/reel.mp4"
          poster="/media/reel-poster.jpg"
          muted
          loop
          playsInline
          preload="metadata"
          aria-label="Undercurrent: noir rooftops, lo-fi rooms, your own photo with rain, snow or fireflies, your own timer, and music that follows your keyboard"
          className="block aspect-video w-full bg-ink"
        />
        {/* .glass sets position: relative, so an outer box places the button */}
        <div className="absolute bottom-4 right-4 flex gap-2">
          <button type="button" onClick={toggleSound} aria-label={muted ? "Turn sound on" : "Mute"} aria-pressed={!muted}
            className="glass flex h-10 items-center gap-2 rounded-full px-4 text-sm text-white hover:bg-white/15">
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4 text-warm" />}
            {muted ? "Sound on" : "Sound"}
          </button>
          <button type="button" onClick={toggle} aria-label={paused ? "Play video" : "Pause video"}
            className="glass flex size-10 items-center justify-center rounded-full text-white hover:bg-white/15">
            {paused ? <Play className="size-4 fill-current" /> : <Pause className="size-4 fill-current" />}
          </button>
        </div>
      </div>
      <ul className="flex flex-wrap justify-center gap-2" aria-label="Some of the vibes">
        {VIBES.map((v) => <li key={v} className="rounded-full border border-white/15 px-3 py-1 text-sm text-mist">{v}</li>)}
      </ul>
      <Link href="/focus" className="flex items-center gap-2 rounded-full bg-warm px-6 py-3 font-medium text-ink transition hover:brightness-110">
        Build your vibe <ArrowRight className="size-4" />
      </Link>
    </div>
  );
}
