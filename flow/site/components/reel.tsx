"use client";

import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { LivingScene, type LivingId } from "@/components/living-scene";
import { Particles, type ParticleKind } from "@/components/particles";
import { cn } from "@/lib/utils";

/**
 * The landing page promo, as a live, scripted page. It's recorded to /media/reel.mp4
 * (see scripts in the PR), and can also be watched at /reel.
 */

// ------------------------------------------------------------------ soundtrack (record mode with ?audio)

type ReelWin = Window & {
  __startReel?: () => void; __reelDone?: boolean; __beat0At?: number; __audioAt?: number; __stopAudio?: () => Promise<string>;
};
let reelAudio: FlowAudio | null = null;
/** A hard cut between tracks (setTrack's 3 s crossfade is too slow for a reel). */
function cutTo(id: string) {
  const a = reelAudio as unknown as { track: { stop: (s: number) => void } | null; trackId: string; _startTrack: (id: string, fade: number) => void } | null;
  if (!a || a.trackId === id) return;
  a.track?.stop(0.6);
  a.track = null;
  a._startTrack(id, 0.4);
}
const level = (db: number, ms: number) => { reelAudio?.setLevel(db, ms); };

async function startSoundtrack(w: ReelWin) {
  await import("@/lib/engine/audio-engine.js");
  const a = new window.FlowAudio({ volume: 1, track: "waves" });
  await a.unlock();
  a.setLevel(-48, 50);
  const internals = a as unknown as { limiter: AudioNode };
  const dest = a.ctx!.createMediaStreamDestination();
  internals.limiter.connect(dest);
  const rec = new MediaRecorder(dest.stream, { mimeType: "audio/webm;codecs=opus", audioBitsPerSecond: 192_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  await new Promise<void>((r) => { rec.onstart = () => { w.__audioAt = Date.now() / 1000; r(); }; rec.start(250); });
  w.__stopAudio = () => new Promise((resolve) => {
    rec.onstop = () => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result).split(",")[1]);
      fr.readAsDataURL(new Blob(chunks, { type: "audio/webm" }));
    };
    rec.stop();
  });
  reelAudio = a;
}

/** What plays under each beat. */
const SOUND: Array<() => void> = [
  () => { cutTo("waves"); level(0, 2200); },
  () => { cutTo("noir"); level(0, 300); },
  () => { cutTo("lofi"); level(0, 300); },
  () => { cutTo("noir"); level(0, 300); },
  () => { cutTo("drift"); level(0, 300); },
  () => { level(-2, 400); },
  () => { cutTo("prelude"); reelAudio?.setLevel(-14, 50); },
  () => { level(0, 900); setTimeout(() => level(-48, 2400), 1000); },
];

const Scene = memo(function Scene({ id }: { id: LivingId }) {
  return <LivingScene id={id} />;
});

function Words({ text, className, delay = 0, step = 90 }: { text: string; className?: string; delay?: number; step?: number }) {
  return (
    <span className={className}>
      {text.split(" ").map((w, i) => (
        <span key={i} className="reel-word inline-block" style={{ animationDelay: `${delay + i * step}ms` }}>{w}&nbsp;</span>
      ))}
    </span>
  );
}

function Tag({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <span className="reel-pop inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/35 px-4 py-1.5 font-mono text-sm uppercase tracking-[0.2em] text-white/90 backdrop-blur" style={{ animationDelay: `${delay}ms` }}>
      {children}
    </span>
  );
}

function NowPlaying({ name }: { name: string }) {
  return (
    <div className="reel-pop absolute right-8 top-8 flex items-center gap-3 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-white backdrop-blur" style={{ animationDelay: "250ms" }}>
      <span className="flex h-4 items-end gap-[3px]" aria-hidden>
        {[0, 1, 2, 3].map((i) => <i key={i} className="eq-bar w-[3px] rounded-full bg-warm" style={{ animationDelay: `${i * 0.18}s` }} />)}
      </span>
      <span className="text-sm">♪ {name}</span>
    </div>
  );
}

function VibeBeat({ id, tag, title, track }: { id: LivingId; tag: string; title: string; track: string }) {
  return (
    <>
      <div className="reel-push absolute inset-0"><Scene id={id} /></div>
      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-black/20" />
      <NowPlaying name={track} />
      <div className="absolute bottom-16 left-16 flex flex-col items-start gap-4">
        <Tag>{tag}</Tag>
        <Words text={title} delay={150} className="font-display text-[110px] font-bold leading-[0.95] tracking-tight text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.5)]" />
      </div>
    </>
  );
}

const VIBES: Array<{ name: string; kind: ParticleKind; leak?: boolean; grain?: boolean; tint: string }> = [
  { name: "Rain on glass", kind: "glass", grain: true, tint: "rgba(20,30,60,0.35)" },
  { name: "First snow", kind: "snow", tint: "rgba(40,50,80,0.25)" },
  { name: "Fireflies", kind: "fireflies", tint: "rgba(10,30,20,0.3)" },
  { name: "Campfire", kind: "embers", leak: true, grain: true, tint: "rgba(60,20,0,0.25)" },
  { name: "Stargazing", kind: "stars", tint: "rgba(5,10,40,0.45)" },
];

function CustomBeat() {
  const [i, setI] = useState(-1);
  useEffect(() => {
    const timers = VIBES.map((_, k) => setTimeout(() => setI(k), 1300 + k * 900));
    return () => timers.forEach(clearTimeout);
  }, []);
  const v = i >= 0 ? VIBES[i] : null;
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed still for the promo */}
      <img src="/scenes/dusk.jpg" alt="" className="fx-drift absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 transition-colors duration-300" style={{ backgroundColor: v?.tint ?? "rgba(0,0,0,0.15)" }} />
      {v && <Particles key={v.kind} kind={v.kind} amount={0.75} className="absolute inset-0 h-full w-full" />}
      {v?.leak && <div className="fx-leak absolute inset-0" />}
      {v?.grain && <div className="fx-grain absolute inset-0" />}
      {v && <div key={`flash-${i}`} className="reel-flash absolute inset-0 bg-white" />}
      <div className="absolute bottom-16 left-16 flex flex-col items-start gap-4">
        <Tag>Your photo · your vibe</Tag>
        {i < 0 ? (
          <Words key="a" text="Bring your own." delay={150} className="font-display text-[104px] font-bold leading-[0.95] tracking-tight text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.5)]" />
        ) : (
          <Words key="b" text="One tap. Any vibe." className="font-display text-[104px] font-bold leading-[0.95] tracking-tight text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.5)]" />
        )}
      </div>
      {/* .glass sets position: relative, so an outer box does the positioning */}
      <div className="absolute right-12 top-1/2 w-[340px] -translate-y-1/2">
      <div className="reel-slide glass rounded-3xl p-6 text-white" style={{ animationDelay: "700ms" }}>
        <p className="mb-4 text-xs uppercase tracking-[0.25em] text-white/60">Bring it to life</p>
        <div className="flex flex-wrap gap-2">
          {VIBES.map((x, k) => (
            <span key={x.name} className={cn("rounded-full px-3.5 py-1.5 text-base transition-all duration-200", k === i ? "scale-110 bg-white text-ink shadow-lg" : "bg-white/10 text-white/80")}>{x.name}</span>
          ))}
        </div>
      </div>
      </div>
    </>
  );
}

const TIMES: Array<[string, string]> = [["Pomodoro", "25:00"], ["Deep work", "50:00"], ["Animedoro", "40:00"], ["90-minute block", "90:00"]];
function TimerBeat() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => Math.min(TIMES.length - 1, x + 1)), 720);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- full-bleed still for the promo */}
      <img src="/scenes/office.jpg" alt="" className="reel-push absolute inset-0 h-full w-full object-cover blur-md" />
      <div className="absolute inset-0 bg-black/55" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-6">
        <Tag>Your rhythm</Tag>
        <p key={i} className="reel-flip font-display text-[220px] font-bold leading-none tabular-nums tracking-tight text-white [text-shadow:0_8px_60px_rgba(0,0,0,0.5)]">{TIMES[i][1]}</p>
        <div className="flex gap-2">
          {TIMES.map(([n], k) => (
            <span key={n} className={cn("rounded-full px-4 py-1.5 text-base transition-all duration-200", k === i ? "scale-110 bg-warm text-ink" : "bg-white/10 text-white/70")}>{n}</span>
          ))}
        </div>
      </div>
    </>
  );
}

const CODE = "const flow = follow(keyboard);\nfor (const task of today) {\n  focus(task);\n  ship(task);\n}";
function Bars({ level }: { level: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const cur = useRef(0.05);
  const target = useRef(level);
  useEffect(() => { target.current = level; }, [level]);
  useEffect(() => {
    let raf = 0;
    const draw = (t: number) => {
      cur.current += (target.current - cur.current) * 0.06;
      ref.current?.childNodes.forEach((b, i) => {
        const wave = 0.5 + 0.5 * Math.sin(t / 260 + i * 0.7) * Math.sin(t / 700 + i * 1.3);
        (b as HTMLElement).style.height = `${6 + cur.current * wave * 94}%`;
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <div ref={ref} className="flex h-24 items-end gap-1.5">
      {Array.from({ length: 40 }, (_, i) => <span key={i} className="w-full rounded-full bg-warm/85" style={{ height: "6%" }} />)}
    </div>
  );
}
function FlowBeat() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setN((x) => (x < CODE.length ? x + 1 : x)), 38);
    return () => clearInterval(id);
  }, []);
  const typing = n > 0 && n < CODE.length;
  const thinking = n >= CODE.length;
  const [late, setLate] = useState(false);
  useEffect(() => { if (thinking) { const t = setTimeout(() => setLate(true), 700); return () => clearTimeout(t); } }, [thinking]);
  // The soundtrack does what the product does: up while typing, softer once you stop.
  useEffect(() => { if (typing) level(0, 1200); }, [typing]);
  useEffect(() => { if (late) level(-9, 2200); }, [late]);
  return (
    <>
      <div className="reel-push absolute inset-0"><Scene id="commit" /></div>
      <div className={cn("absolute inset-0 transition-colors duration-[1500ms]", late ? "bg-black/70" : "bg-black/45")} />
      <div className="absolute inset-x-0 top-14 flex justify-center">
        <Words text="Music that follows your keyboard." className="font-display text-[64px] font-bold tracking-tight text-white [text-shadow:0_6px_40px_rgba(0,0,0,0.5)]" />
      </div>
      <div className="absolute left-1/2 top-[54%] w-[780px] -translate-x-1/2 -translate-y-1/2">
      <div className="reel-slide glass overflow-hidden rounded-3xl" style={{ animationDelay: "300ms" }}>
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-3 font-mono text-sm text-white/60">
          <span>flow.ts</span>
          <span className={cn("rounded-full border px-3 py-1 uppercase tracking-wider transition-colors duration-500", late ? "border-soft/60 text-soft" : "border-warm/60 text-warm")}>
            {late ? "Thinking · softer" : typing ? "In flow · music up" : "Ready"}
          </span>
        </div>
        <pre className="h-[200px] px-6 py-5 font-mono text-[22px] leading-relaxed text-fog">{CODE.slice(0, n)}<span className="reel-caret">▍</span></pre>
        <div className="border-t border-white/10 px-6 py-4"><Bars level={late ? 0.35 : typing ? 1 : 0.1} /></div>
      </div>
      </div>
    </>
  );
}

function TitleBeat({ lines, sub }: { lines: string[]; sub?: ReactNode }) {
  return (
    <>
      <video src="/media/underwater-surface.mp4" autoPlay muted loop playsInline className="reel-push absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(4,12,14,0.35),rgba(4,12,14,0.85))]" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
        {lines.map((l, i) => (
          <Words key={l} text={l} delay={i * 380} step={110} className={cn("font-display text-[118px] font-bold leading-[1] tracking-tight [text-shadow:0_6px_40px_rgba(0,0,0,0.5)]", i === lines.length - 1 ? "text-warm" : "text-white")} />
        ))}
        {sub}
      </div>
    </>
  );
}

const BEATS: Array<{ ms: number; node: () => ReactNode }> = [
  { ms: 2700, node: () => <TitleBeat lines={["What gets you", "in flow?"]} /> },
  { ms: 3100, node: () => <VibeBeat id="rooftop" tag="Rooftop Noir" title="Noir nights." track="Noir jazz" /> },
  { ms: 2900, node: () => <VibeBeat id="commit" tag="Late Commit" title="Lo-fi at 2am." track="Lo-fi" /> },
  { ms: 2900, node: () => <VibeBeat id="office" tag="Night Office" title="Neon. Rain. Jazz." track="Noir jazz" /> },
  { ms: 6200, node: () => <CustomBeat /> },
  { ms: 3600, node: () => <TimerBeat /> },
  { ms: 4600, node: () => <FlowBeat /> },
  {
    ms: 3600,
    node: () => (
      <TitleBeat lines={["Whatever gets you", "in flow."]} sub={
        <p className="reel-word mt-6 font-display text-4xl font-semibold text-white/90" style={{ animationDelay: "1100ms" }}>
          Undercurrent <span className="text-white/50">· focus-block-flow.vercel.app</span>
        </p>
      } />
    ),
  },
];
export const REEL_MS = BEATS.reduce((a, b) => a + b.ms, 0);

export function Reel() {
  const [beat, setBeat] = useState<number | null>(null);
  const [prev, setPrev] = useState<{ i: number; run: number } | null>(null);
  const [run, setRun] = useState(0);
  const record = useRef(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    record.current = q.has("record");
    if (!record.current) { const t = setTimeout(() => setBeat(0), 300); return () => clearTimeout(t); }
    const w = window as ReelWin;
    w.__startReel = async () => {
      if (q.has("audio")) await startSoundtrack(w);
      w.__beat0At = Date.now() / 1000;
      setBeat(0);
    };
  }, []);

  useEffect(() => {
    if (beat === null) return;
    SOUND[beat]?.();
    const t = setTimeout(() => {
      setPrev({ i: beat, run });
      if (beat + 1 < BEATS.length) setBeat(beat + 1);
      else if (!record.current) { setBeat(0); setRun((r) => r + 1); }
      else (window as ReelWin).__reelDone = true;
    }, BEATS[beat].ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run only labels the outgoing beat
  }, [beat]);

  // The outgoing beat stays underneath for a moment while the new one fades in.
  useEffect(() => {
    if (prev === null) return;
    const t = setTimeout(() => setPrev(null), 450);
    return () => clearTimeout(t);
  }, [prev]);

  return (
    <div className="relative h-[720px] w-[1280px] overflow-hidden bg-ink">
      {/* Same keys as when they were current, so the outgoing beat isn't remounted mid-crossfade. */}
      {prev && <div key={`b-${prev.run}-${prev.i}`} className="absolute inset-0">{BEATS[prev.i].node()}</div>}
      {beat !== null && <div key={`b-${run}-${beat}`} className="reel-in absolute inset-0">{BEATS[beat].node()}</div>}
    </div>
  );
}
