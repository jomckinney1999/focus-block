"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Pause, Play, RotateCcw, Keyboard } from "lucide-react";
import { LivingScene, type LivingId } from "@/components/living-scene";
import { SceneCanvas } from "@/components/scene-canvas";
import { SCENES } from "@/lib/scenes";
import { chime } from "@/lib/chime";
import { cn } from "@/lib/utils";
import type FlowModelType from "@/lib/engine/flow-model.js";
import type { FlowState, FlowTransition } from "@/lib/engine";

const MOODS = ["rooftop", "corner", "gym", "commit", "office", "ocean"].map((id) => SCENES.find((s) => s.id === id)!);
const LENGTHS = [1, 5, 25];
const TRACKS = [["noir", "Noir jazz"], ["closer", "Closer"], ["grind", "Grind"], ["lofi", "Lo-fi"], ["prelude", "Bach"], ["drift", "Piano"], ["rain", "Rain"], ["waves", "Waves"]] as const;
const LABEL: Record<FlowState, string> = { flow: "In flow", soft: "Thinking", resting: "Away", paused: "Paused" };
const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const breakOf = (min: number) => Math.max(15_000, min * 60_000 * 0.2);

/** Only one demo on the page makes sound at a time. */
const claimAudio = (who: string) => window.dispatchEvent(new CustomEvent("undercurrent:audio", { detail: who }));

/**
 * A small working focus room for the landing page: pick a scene and music, run a short timer,
 * and turn on Flow mode to hear the music follow your typing (demo timing runs 10× faster).
 */
export function FocusDemo() {
  const [mood, setMood] = useState(0);
  const [len, setLen] = useState(1);
  const [phase, setPhase] = useState<"focus" | "break">("focus");
  const [remaining, setRemaining] = useState(60_000);
  const [running, setRunning] = useState(false);
  const [flowOn, setFlowOn] = useState(true);
  const [flow, setFlow] = useState<FlowState>("resting");
  const [track, setTrack] = useState<string>(MOODS[0].track);
  const [visible, setVisible] = useState(false);
  const [done, setDone] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<FlowAudio | null>(null);
  const modelRef = useRef<FlowModelType | null>(null);
  const endRef = useRef(0);
  const live = useRef({ running, phase, flowOn });
  useEffect(() => { live.current = { running, phase, flowOn }; }, [running, phase, flowOn]);

  // Only animate the scene while it's on screen.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const applyFlow = useCallback((tr: FlowTransition | null) => {
    if (!tr) return;
    setFlow(tr.state);
    const { running: r, phase: p, flowOn: f } = live.current;
    if (r && p === "focus" && f) audioRef.current?.setLevel(tr.db, tr.rampMs, tr.fromDb);
  }, []);

  // The flow model, in demo time.
  useEffect(() => {
    let id: ReturnType<typeof setInterval>;
    let cancelled = false;
    import("@/lib/engine/flow-model.js").then(({ default: FlowModel }) => {
      if (cancelled) return;
      modelRef.current = new FlowModel({ adaptive: false, graceMs: 6000, softRampMs: 4500, restAfterMs: 30000, restRampMs: 12000 });
      id = setInterval(() => applyFlow(modelRef.current!.tick(Date.now())), 250);
    });
    return () => { cancelled = true; clearInterval(id); };
  }, [applyFlow]);

  // Another demo on the page started its sound: this one goes quiet.
  useEffect(() => {
    const other = (e: Event) => {
      if ((e as CustomEvent).detail === "room" || !live.current.running) return;
      setRunning(false);
      audioRef.current?.setLevel(-48, 800);
    };
    window.addEventListener("undercurrent:audio", other);
    return () => window.removeEventListener("undercurrent:audio", other);
  }, []);

  const ensureAudio = async () => {
    if (!audioRef.current) {
      await import("@/lib/engine/audio-engine.js");
      audioRef.current = new window.FlowAudio({ volume: 0.6, track });
    }
    await audioRef.current.unlock();
    audioRef.current.setVolume(0.6);
    claimAudio("room");
  };

  const steadyDb = (p: "focus" | "break") => (p === "break" ? -10 : 0);

  const start = async () => {
    await ensureAudio();
    endRef.current = Date.now() + remaining;
    setRunning(true);
    live.current.running = true;
    if (phase === "focus" && flowOn && modelRef.current) {
      const tr = modelRef.current.play(Date.now());
      if (tr) applyFlow(tr);
      else audioRef.current?.setLevel(modelRef.current.level(), 3000);
    } else audioRef.current?.setLevel(steadyDb(phase), 3000);
  };
  const pause = () => {
    setRunning(false);
    audioRef.current?.setLevel(-48, 1200);
  };
  const reset = (min = len) => {
    pause();
    setPhase("focus");
    setRemaining(min * 60_000);
  };

  // Timer: counts to a fixed end time; focus → a short break → focus again.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = endRef.current - Date.now();
      if (left > 0) { setRemaining(left); return; }
      const next = phase === "focus" ? "break" : "focus";
      const ms = next === "break" ? breakOf(len) : len * 60_000;
      chime(audioRef.current?.ctx ?? null, next === "focus");
      if (next === "break") { setDone(true); setTimeout(() => setDone(false), 3500); }
      setPhase(next);
      setRemaining(ms);
      endRef.current = Date.now() + ms;
      live.current.phase = next;
      if (next === "focus" && flowOn && modelRef.current) audioRef.current?.setLevel(modelRef.current.level(), 3000);
      else audioRef.current?.setLevel(steadyDb(next), 3000);
    }, 250);
    return () => clearInterval(id);
  }, [running, phase, len, flowOn]);

  const toggleFlow = () => {
    const on = !flowOn;
    setFlowOn(on);
    live.current.flowOn = on;
    if (!running || phase !== "focus") return;
    if (on && modelRef.current) { modelRef.current.play(Date.now()); audioRef.current?.setLevel(0, 1500); setFlow("flow"); }
    else audioRef.current?.setLevel(0, 1500);
  };
  const type = () => applyFlow(modelRef.current?.edit(Date.now()) ?? null);
  const pickMood = (i: number) => {
    setMood(i);
    setTrack(MOODS[i].track);
    audioRef.current?.setTrack(MOODS[i].track);
  };
  const pickTrack = (id: string) => { setTrack(id); audioRef.current?.setTrack(id); };

  const s = MOODS[mood];
  const drifting = flowOn && running && phase === "focus" && flow !== "flow";
  const total = phase === "focus" ? len * 60_000 : breakOf(len);

  return (
    <div className="glass mx-auto w-full max-w-4xl overflow-hidden rounded-3xl">
      <div ref={boxRef} className="relative aspect-[4/5] overflow-hidden bg-ink sm:aspect-[16/9]">
        {visible ? (
          s.kind === "living" ? <LivingScene id={s.id as LivingId} /> : <SceneCanvas scene={s.shader} className="absolute inset-0 h-full w-full" />
        ) : (
          <Image src={`/scenes/${s.id}.jpg`} alt="" fill sizes="(min-width: 896px) 896px, 100vw" className="object-cover" />
        )}
        <div className={cn("absolute inset-0 transition-colors duration-[2500ms]", drifting ? "bg-black/55" : "bg-black/25")} aria-hidden />

        <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 p-4 text-sm">
          <span className="glass rounded-full px-3 py-1.5 text-white/90">{s.name}</span>
          {flowOn && (
            <span aria-live="polite" className={cn("rounded-full border px-3 py-1.5 font-mono text-xs uppercase tracking-wider backdrop-blur transition-colors duration-700",
              !running ? "border-white/20 text-white/60" : flow === "flow" ? "border-warm/60 text-warm" : "border-soft/60 text-soft")}>
              {running ? (phase === "break" ? "Break" : LABEL[flow]) : "Flow mode on"}
            </span>
          )}
        </div>

        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-4 text-center">
          <p className="text-xs uppercase tracking-[0.25em] text-white/70">{phase === "focus" ? "Focus" : "Break"}</p>
          <p className={cn("font-display text-[clamp(3.5rem,11vw,7rem)] font-bold leading-none tabular-nums text-white transition-opacity duration-500 [text-shadow:0_4px_30px_rgba(0,0,0,0.45)]", done && "opacity-0")}>
            {fmt(remaining)}
          </p>
          <div className="h-1 w-48 overflow-hidden rounded-full bg-white/15" aria-hidden>
            <div className="h-full rounded-full bg-warm transition-[width] duration-300" style={{ width: `${Math.min(100, (1 - remaining / total) * 100)}%` }} />
          </div>
          <div className="flex items-center gap-3">
            <button type="button" onClick={running ? pause : start}
              className="flex min-w-32 items-center justify-center gap-2 rounded-full bg-white px-7 py-2.5 font-medium text-ink shadow-lg shadow-black/30 hover:bg-fog">
              {running ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
              {running ? "Pause" : "Start"}
            </button>
            <button type="button" onClick={() => reset()} aria-label="Reset timer" className="glass flex size-10 items-center justify-center rounded-full text-white hover:bg-white/15">
              <RotateCcw className="size-4" />
            </button>
          </div>
        </div>
        {done && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center font-display text-[clamp(2rem,6vw,3.5rem)] font-bold text-white [text-shadow:0_4px_30px_rgba(0,0,0,0.5)]" aria-live="polite">
            Session complete
          </p>
        )}
      </div>

      <div className="grid gap-4 p-5 text-sm">
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Scene">
          <span className="w-16 text-xs uppercase tracking-[0.2em] text-mist">Scene</span>
          {MOODS.map((m, i) => (
            <button key={m.id} type="button" role="radio" aria-checked={mood === i} onClick={() => pickMood(i)}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", mood === i ? "border-warm bg-warm/15 text-warm" : "border-white/15 text-mist hover:text-fog")}>
              {m.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Music">
          <span className="w-16 text-xs uppercase tracking-[0.2em] text-mist">Music</span>
          {TRACKS.map(([id, name]) => (
            <button key={id} type="button" role="radio" aria-checked={track === id} onClick={() => pickTrack(id)}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", track === id ? "border-warm bg-warm/15 text-warm" : "border-white/15 text-mist hover:text-fog")}>
              {name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Timer length">
          <span className="w-16 text-xs uppercase tracking-[0.2em] text-mist">Timer</span>
          {LENGTHS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={len === m} onClick={() => { setLen(m); reset(m); }}
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", len === m ? "border-warm bg-warm/15 text-warm" : "border-white/15 text-mist hover:text-fog")}>
              {m} min
            </button>
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="font-medium text-fog">Flow mode</p>
              <p className="text-xs text-mist">Music follows your typing: stop to think and it softens, type and it comes back.</p>
            </div>
            <button type="button" role="switch" aria-checked={flowOn} aria-label="Flow mode" onClick={toggleFlow}
              className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", flowOn ? "bg-warm" : "bg-white/20")}>
              <span className={cn("absolute top-1 size-5 rounded-full bg-white shadow transition-[left]", flowOn ? "left-6" : "left-1")} />
            </button>
          </div>
          {flowOn && (
            <div className="mt-3">
              <label htmlFor="flow-type" className="mb-1.5 flex items-center gap-2 text-xs text-mist">
                <Keyboard className="size-3.5" /> {running ? "Type here, then stop for a few seconds and listen." : "Press Start, then type here."}
              </label>
              <textarea id="flow-type" onInput={type} rows={2} spellCheck={false} placeholder="// start typing…"
                className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-3 py-2 font-mono text-sm text-fog placeholder:text-white/30 focus:border-white/30 focus:outline-none" />
              <p className="mt-1 text-right font-mono text-[11px] text-mist/70">demo runs 10× faster</p>
            </div>
          )}
        </div>

        <Link href={`/focus?mood=${s.id}`} className="flex items-center justify-center gap-2 rounded-xl bg-warm px-5 py-3 font-medium text-ink transition hover:brightness-110">
          Open the full focus room <ArrowRight className="size-4" />
        </Link>
      </div>
    </div>
  );
}
