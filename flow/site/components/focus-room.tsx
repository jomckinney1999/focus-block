"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft, Pause, Play, RotateCcw, Settings2, Maximize2, Minimize2, Volume2, VolumeX,
  Waves, Moon, Sunset, CloudRain, Flame, Sparkles, ImagePlus, X, Music2, Keyboard, Building2, LampDesk, CodeXml, Briefcase, Dumbbell, Timer, NotebookPen, type LucideIcon,
} from "lucide-react";
import { SceneCanvas } from "@/components/scene-canvas";
import { LivingScene, type LivingId } from "@/components/living-scene";
import { Particles } from "@/components/particles";
import { YouTubeBg } from "@/components/youtube-bg";
import { parseYouTube } from "@/lib/youtube";
import { SCENES, type SceneId } from "@/lib/scenes";
import { toSpotifyUri, loadSpotifyApi, type SpotifyController } from "@/lib/spotify";
import {
  addFile, addUrl, addYouTube, backgroundSrc, listBackgrounds, migrateLegacy, removeBackground, updateBackground,
  LibraryFullError, MAX_BACKGROUNDS, type Look, type SavedBg, type YouTubeBgInfo,
} from "@/lib/bg-library";
import {
  DEFAULTS, loadSettings, saveSettings, listSetups, addSetup, removeSetup, timerOf, FX_OFF, FX_PICTURE, fxKey,
  type Fx, type Settings, type Setup, type Source, type VIBES,
} from "@/lib/focus-settings";
import { TimerPanel, BackgroundPanel, NotesPanel } from "@/components/focus-panels";
import type FlowModelType from "@/lib/engine/flow-model.js";
import type { FlowState, FlowTransition } from "@/lib/engine";
import { cn } from "@/lib/utils";
import { chime } from "@/lib/chime";

type Phase = "focus" | "short" | "long";
const PHASE_LABEL: Record<Phase, string> = { focus: "Focus", short: "Short break", long: "Long break" };
const ICONS: Record<SceneId, LucideIcon> = { rooftop: Building2, office: LampDesk, commit: CodeXml, corner: Briefcase, gym: Dumbbell, minimal: Timer, deep: Sparkles, noir: Moon, dusk: Sunset, rain: CloudRain, ocean: Waves, fire: Flame };
const TRACKS = [
  ["prelude", "Bach"], ["ground", "Baroque"], ["noir", "Noir jazz"], ["lofi", "Lo-fi"], ["drift", "Piano"],
  ["closer", "Closer"], ["grind", "Grind"], ["tide", "Ambient"], ["rain", "Rain"], ["waves", "Waves"], ["hearth", "Fire"],
  ["brown", "Brown noise"], ["none", "Silence"],
] as const;
const NOTES = "undercurrent.notes";
const FLOW_LABEL: Record<FlowState, string> = { flow: "In flow", soft: "Thinking · softer", resting: "Type to bring the music in", paused: "Paused" };
const SESSION = "undercurrent.session"; // where you left off
const STATS = "undercurrent.stats"; // focus minutes per day, this device only

type Snapshot = { mood: SceneId; phase: Phase; running: boolean; endAt: number; remaining: number; done: number; track: string; savedAt: number; left?: number };

const dayKey = (t = Date.now()) => new Date(t).toLocaleDateString("en-CA");
function readStats(): Record<string, { ms: number; sessions: number }> {
  try { return JSON.parse(localStorage.getItem(STATS) || "{}"); } catch { return {}; }
}
function addFocus(ms: number) {
  const all = readStats();
  const k = dayKey();
  all[k] = { ms: (all[k]?.ms ?? 0) + ms, sessions: (all[k]?.sessions ?? 0) + 1 };
  try { localStorage.setItem(STATS, JSON.stringify(all)); } catch { /* ignore */ }
  return all[k];
}
const todayStats = () => readStats()[dayKey()] ?? { ms: 0, sessions: 0 };
function readSnapshot(): Snapshot | null {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION) || "null") as Snapshot | null;
    // Forget anything older than half a day.
    return s && Date.now() - s.savedAt < 12 * 3600_000 ? s : null;
  } catch { return null; }
}
const fmtLong = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};
const SHORTCUTS: Array<[string, string]> = [
  ["Space", "Start or pause"], ["R", "Reset the timer"], ["F", "Full screen"], ["M", "Mute"],
  ["S", "Timer settings"], ["B", "Background"], ["N", "Notes"], ["1 – 9", "Switch mood"], ["Esc", "Close or go back"], ["?", "These shortcuts"],
];
const CLOCK_SIZE = { s: "text-[clamp(3.5rem,12vw,7rem)]", m: "text-[clamp(5rem,18vw,11rem)]", l: "text-[clamp(6rem,24vw,15rem)]" } as const;
const CLOCK_FONT = {
  display: "font-display font-bold tracking-tight",
  light: "font-sans font-extralight tracking-tight",
  mono: "font-mono font-medium tracking-tighter",
} as const;
const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/** A label that appears under an icon button on hover or keyboard focus. */
function Tip({ label, children, side = "bottom" }: { label: string; children: ReactNode; side?: "bottom" | "top" }) {
  return (
    <span className="group/tip relative inline-flex">
      {children}
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-lg bg-black/80 px-2.5 py-1 text-xs text-white opacity-0 shadow-lg backdrop-blur transition-opacity duration-150 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100",
          side === "bottom" ? "top-full mt-2" : "bottom-full mb-2",
        )}
      >
        {label}
      </span>
    </span>
  );
}

const iconBtn = "glass flex size-11 items-center justify-center rounded-full text-white hover:bg-white/15";

export function FocusRoom() {
  const [scene, setScene] = useState<number | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [phase, setPhase] = useState<Phase>("focus");
  const [remaining, setRemaining] = useState(DEFAULTS.focus * 60_000);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [track, setTrack] = useState<string>("prelude");
  const [muted, setMuted] = useState(false);
  const [panel, setPanel] = useState<null | "settings" | "background" | "notes">(null);
  const [notes, setNotes] = useState("");
  const [flowState, setFlowState] = useState<FlowState>("resting");
  const [showMusic, setShowMusic] = useState(false); // Minimal hides the music bar until asked
  const modelRef = useRef<FlowModelType | null>(null);
  const [full, setFull] = useState(false);
  const [library, setLibrary] = useState<SavedBg[]>([]);
  const [bgSrc, setBgSrc] = useState<string | null>(null);
  const [bgBusy, setBgBusy] = useState(false);
  const [setups, setSetups] = useState<Setup[]>([]);
  const [spotifyInput, setSpotifyInput] = useState("");
  const [spotifyError, setSpotifyError] = useState("");
  const [spotifyReady, setSpotifyReady] = useState(false);
  const [bgError, setBgError] = useState("");
  const [idle, setIdle] = useState(false);
  const [help, setHelp] = useState(false);
  const [celebrate, setCelebrate] = useState<null | { ms: number; sessions: number }>(null);
  const [resumeOffer, setResumeOffer] = useState<Snapshot | null>(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [today, setToday] = useState({ ms: 0, sessions: 0 });
  const audioRef = useRef<FlowAudio | null>(null);
  const spotifyRef = useRef<SpotifyController | null>(null);
  const spotifyEl = useRef<HTMLDivElement>(null);
  const spotifyStarted = useRef(false);
  const endRef = useRef(0);

  const update = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const s = { ...prev, ...patch };
      saveSettings(s);
      return s;
    });
  }, []);

  // Settings, saved backgrounds and setups live in this browser only.
  useEffect(() => {
    const { settings: s, legacyBgUrl } = loadSettings();
    /* eslint-disable react-hooks/set-state-in-effect -- reads browser storage once after mount */
    setSettings(s);
    setRemaining(s.focus * 60_000);
    setSpotifyInput(s.spotify);
    setLibrary(listBackgrounds());
    setSetups(listSetups());
    /* eslint-enable react-hooks/set-state-in-effect */
    // A background saved by the old one-picture version moves into the library.
    migrateLegacy(legacyBgUrl).then((id) => {
      if (!id) return;
      setLibrary(listBackgrounds());
      update({ bgId: id });
    });
  }, [update]);

  // The chosen background's file (or link). Only re-read when the choice changes, not when its look does.
  const active = library.find((b) => b.id === settings.bgId);
  // A YouTube background with its sound on stands in for the music: it plays with the timer,
  // softer on breaks, quiet when paused, and follows your typing in Flow mode.
  const ytInfo = active?.kind === "youtube" ? active.yt : undefined;
  const ytSound = !!ytInfo?.audio;
  let ytVolume = 0;
  if (ytInfo && ytSound && running && !muted && !needsTap) {
    ytVolume = ytInfo.volume;
    if (phase !== "focus") ytVolume *= settings.breakMusic === "off" ? 0 : settings.breakMusic === "full" ? 1 : 0.4;
    else if (settings.flowMode) ytVolume *= flowState === "flow" ? 1 : flowState === "soft" ? 0.35 : 0;
  }
  const activeId = active?.id ?? "";
  const activeUrl = active?.url;
  useEffect(() => {
    if (!activeId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no custom background chosen
      setBgSrc(null);
      return;
    }
    let src: string | null = null;
    let cancelled = false;
    backgroundSrc(activeId, activeUrl).then((u) => {
      if (cancelled) { if (u && !activeUrl) URL.revokeObjectURL(u); return; }
      src = u;
      setBgSrc(u);
      if (!u) setBgError("That background isn't saved on this device any more.");
    });
    return () => { cancelled = true; if (src && !activeUrl) URL.revokeObjectURL(src); };
  }, [activeId, activeUrl]);

  // ------------------------------------------------------------------ music

  const level = useCallback((p: Phase, isRunning: boolean, ramp = 3000) => {
    const a = audioRef.current;
    if (!a) return;
    // Undercurrent's own music: full in focus, softer on breaks, resting when paused. Silent if Spotify is the source.
    // In Flow mode, focus follows your typing (the flow model's level) instead of playing on its own.
    const on = settings.source === "undercurrent" && isRunning && track !== "none" && !ytSound;
    const onBreak = settings.breakMusic === "off" ? -48 : settings.breakMusic === "full" ? 0 : -10;
    const focusDb = settings.flowMode ? (modelRef.current?.level() ?? -48) : 0;
    a.setLevel(!on ? -48 : p === "focus" ? focusDb : onBreak, ramp);
  }, [settings.source, settings.breakMusic, settings.flowMode, track, ytSound]);

  const spotifyFollow = useCallback((p: Phase, isRunning: boolean) => {
    const c = spotifyRef.current;
    if (!c || settings.source !== "spotify") return;
    const shouldPlay = isRunning && (p === "focus" || !settings.pauseSpotifyOnBreak);
    if (shouldPlay) {
      if (spotifyStarted.current) c.resume();
      else { c.play(); spotifyStarted.current = true; }
    } else c.pause();
  }, [settings.source, settings.pauseSpotifyOnBreak]);

  const ensureAudio = useCallback(async () => {
    if (!audioRef.current) {
      await import("@/lib/engine/audio-engine.js");
      audioRef.current = new window.FlowAudio({ volume: settings.volume, track: track === "none" ? "tide" : track });
    }
    await audioRef.current.unlock();
    audioRef.current.setVolume(muted ? 0 : settings.volume);
  }, [settings.volume, track, muted]);

  // Mount the Spotify player whenever Spotify is the source and a link is set.
  useEffect(() => {
    const uri = toSpotifyUri(settings.spotify);
    if (scene === null || settings.source !== "spotify" || !uri || !spotifyEl.current) return;
    let cancelled = false;
    if (spotifyRef.current) {
      spotifyRef.current.loadUri(uri);
      spotifyStarted.current = false;
      return;
    }
    const host = document.createElement("div");
    spotifyEl.current.appendChild(host);
    // If the player hasn't appeared after 10 s (offline, or blocked by an extension), say so.
    const slow = setTimeout(() => {
      if (!spotifyRef.current) setSpotifyError("Spotify didn't load. Check your connection, or allow open.spotify.com if an ad blocker is on.");
    }, 10_000);
    loadSpotifyApi()
      .then((api) => {
        if (cancelled) return;
        api.createController(host, { uri, width: "100%", height: 152 }, (c) => {
          spotifyRef.current = c;
          setSpotifyReady(true);
          setSpotifyError("");
        });
      })
      .catch(() => setSpotifyError("Couldn't reach Spotify. Check your connection and try again."));
    return () => { cancelled = true; clearTimeout(slow); };
  }, [scene, settings.source, settings.spotify]);

  // Leaving the room or switching source tears the player down.
  useEffect(() => {
    if (scene !== null && settings.source === "spotify") return;
    spotifyRef.current?.destroy();
    spotifyRef.current = null;
    spotifyStarted.current = false;
    if (spotifyEl.current) spotifyEl.current.innerHTML = "";
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets the player's status when it's torn down
    setSpotifyReady(false);
  }, [scene, settings.source]);

  // ------------------------------------------------------------------ timer

  const durationOf = useCallback((p: Phase) => settings[p] * 60_000, [settings]);

  const goTo = useCallback((p: Phase, autoStart: boolean) => {
    setPhase(p);
    setRemaining(durationOf(p));
    setRunning(autoStart);
    if (autoStart) endRef.current = Date.now() + durationOf(p);
    level(p, autoStart);
    spotifyFollow(p, autoStart);
  }, [durationOf, level, spotifyFollow]);

  // Counts down to a fixed end time, so it stays right even if the tab sleeps.
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      const left = endRef.current - Date.now();
      if (left > 0) { setRemaining(left); return; }
      clearInterval(id);
      const ctx = audioRef.current?.ctx ?? null;
      if (phase === "focus") {
        const n = done + 1;
        setDone(n);
        if (settings.chime) chime(ctx, false);
        const t = addFocus(durationOf("focus"));
        setToday(t);
        setCelebrate(t);
        setTimeout(() => setCelebrate(null), 5200);
        goTo(n % settings.every === 0 ? "long" : "short", settings.autoBreak);
      } else {
        if (settings.chime) chime(ctx, true);
        goTo("focus", settings.autoFocus);
      }
    }, 250);
    return () => clearInterval(id);
  }, [running, phase, done, settings.every, settings.autoBreak, settings.autoFocus, settings.chime, goTo, durationOf]);

  useEffect(() => {
    document.title = scene === null ? "Focus room · Undercurrent" : `${fmt(remaining)} · ${PHASE_LABEL[phase]}`;
  }, [remaining, phase, scene]);

  const start = async () => {
    await ensureAudio();
    setNeedsTap(false);
    endRef.current = Date.now() + remaining;
    setRunning(true);
    level(phase, true, 4000);
    spotifyFollow(phase, true);
  };
  const pause = useCallback(() => {
    setRunning(false);
    level(phase, false, 1500);
    spotifyFollow(phase, false);
  }, [phase, level, spotifyFollow]);
  const reset = () => {
    pause();
    setRemaining(durationOf(phase));
  };

  // ------------------------------------------------------------------ navigation (URL is the source of truth)

  const closeSession = useCallback(() => {
    pause();
    setScene(null);
    setPanel(null);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [pause]);
  const closeRef = useRef(closeSession);
  useEffect(() => { closeRef.current = closeSession; }, [closeSession]);

  const openMood = useCallback((i: number) => {
    setScene(i);
    setTrack(SCENES[i].track);
    if (SCENES[i].track !== "none") audioRef.current?.setTrack(SCENES[i].track);
  }, []);

  const enter = (i: number) => {
    window.history.pushState({ mood: SCENES[i].id }, "", `?mood=${SCENES[i].id}`);
    openMood(i);
  };
  const leave = useCallback(() => {
    if (window.history.state?.mood) window.history.back(); // keeps the Back button and this button in agreement
    else {
      window.history.replaceState(null, "", window.location.pathname);
      closeRef.current();
    }
  }, []);

  // Open the mood in the URL once on load, then follow Back/Forward.
  useEffect(() => {
    const fromUrl = () => {
      const i = SCENES.findIndex((sc) => sc.id === new URLSearchParams(window.location.search).get("mood"));
      return i >= 0 ? i : null;
    };
    const first = fromUrl();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- opens a mood linked in the URL, once after mount
    if (first !== null) openMood(first);
    const onPop = () => {
      const i = fromUrl();
      if (i === null) closeRef.current();
      else openMood(i);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [openMood]);

  // ------------------------------------------------------------------ pick up where you left off

  // Save the session as it changes, so a refresh or a return visit continues it.
  useEffect(() => {
    if (scene === null) return;
    const snap: Snapshot = {
      mood: SCENES[scene].id, phase, running, endAt: running ? endRef.current : 0,
      remaining, done, track, savedAt: Date.now(),
    };
    try { localStorage.setItem(SESSION, JSON.stringify(snap)); } catch { /* ignore */ }
    // remaining is saved on each phase/run change; while running, endAt carries the time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, phase, running, done, track]);

  // On load: continue a session in progress (same mood in the URL), or offer it on the grid.
  useEffect(() => {
    const snap = readSnapshot();
    const fresh = (p: Phase) => settings[p] * 60_000;
    /* eslint-disable react-hooks/set-state-in-effect -- restores saved state once after mount */
    setToday(todayStats());
    if (!snap) return;
    const left = snap.running ? snap.endAt - Date.now() : snap.remaining;
    const meaningful = snap.running || snap.remaining < fresh(snap.phase) - 1000 || snap.done > 0;
    const urlMood = new URLSearchParams(window.location.search).get("mood");
    if (urlMood === snap.mood) {
      setPhase(snap.phase);
      setDone(snap.done);
      setTrack(snap.track);
      if (snap.running && left > 0) {
        endRef.current = snap.endAt;
        setRemaining(left);
        setRunning(true);
        setNeedsTap(true); // browsers need a tap before music can play again
      } else setRemaining(Math.max(0, left) || fresh(snap.phase));
    } else if (!urlMood && meaningful && left > 0) setResumeOffer({ ...snap, left });
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a refresh mid-session, the first tap or key brings the music back.
  useEffect(() => {
    if (!needsTap) return;
    const wake = async () => {
      await ensureAudio();
      level(phase, running, 3000);
      spotifyFollow(phase, running);
      setNeedsTap(false);
    };
    window.addEventListener("pointerdown", wake, { once: true });
    window.addEventListener("keydown", wake, { once: true });
    return () => { window.removeEventListener("pointerdown", wake); window.removeEventListener("keydown", wake); };
  }, [needsTap, ensureAudio, level, spotifyFollow, phase, running]);

  const resume = async (snap: Snapshot) => {
    const i = SCENES.findIndex((sc) => sc.id === snap.mood);
    if (i < 0) return;
    window.history.pushState({ mood: snap.mood }, "", `?mood=${snap.mood}`);
    openMood(i);
    setTrack(snap.track);
    setPhase(snap.phase);
    setDone(snap.done);
    setResumeOffer(null);
    const left = snap.running ? snap.endAt - Date.now() : snap.remaining;
    setRemaining(left);
    await ensureAudio();
    audioRef.current?.setTrack(snap.track);
    if (snap.running) {
      endRef.current = snap.endAt;
      setRunning(true);
      level(snap.phase, true, 3000);
    }
  };

  // ------------------------------------------------------------------ distraction-free + screen awake

  // While the timer runs, everything but the clock fades after a few still seconds.
  useEffect(() => {
    if (scene === null || !running || panel || help) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- leaving idle mode when its conditions end
      setIdle(false);
      return;
    }
    let t = setTimeout(() => setIdle(true), 4000);
    const wake = () => {
      setIdle(false);
      clearTimeout(t);
      t = setTimeout(() => setIdle(true), 4000);
    };
    const events = ["pointermove", "pointerdown", "keydown", "touchstart", "wheel"] as const;
    events.forEach((e) => window.addEventListener(e, wake, { passive: true }));
    return () => { clearTimeout(t); events.forEach((e) => window.removeEventListener(e, wake)); };
  }, [scene, running, panel, help]);

  // Keep the screen from sleeping during a session (where the browser allows it).
  useEffect(() => {
    if (scene === null || !running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    const get = () => navigator.wakeLock.request("screen").then((l) => { lock = l; }).catch(() => {});
    const onVis = () => { if (document.visibilityState === "visible") get(); };
    get();
    document.addEventListener("visibilitychange", onVis);
    return () => { document.removeEventListener("visibilitychange", onVis); lock?.release().catch(() => {}); };
  }, [scene, running]);


  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // ------------------------------------------------------------------ controls

  const pickTrack = (id: string) => {
    setTrack(id);
    if (id !== "none") audioRef.current?.setTrack(id);
  };

  // Track, Silence or Flow mode changed: bring the level in line.
  useEffect(() => {
    level(phase, running, 1500);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when what's playing (or how) changes
  }, [track, settings.flowMode, ytSound]);

  // ------------------------------------------------------------------ flow mode: the music follows your typing

  const applyFlow = (tr: FlowTransition | null) => {
    if (!tr) return;
    setFlowState(tr.state);
    const a = audioRef.current;
    if (a && running && phase === "focus" && settings.source === "undercurrent" && track !== "none" && !ytSound) a.setLevel(tr.db, tr.rampMs, tr.fromDb);
  };
  const applyRef = useRef(applyFlow);
  useEffect(() => { applyRef.current = applyFlow; });
  useEffect(() => {
    if (!settings.flowMode || scene === null) return;
    let id: ReturnType<typeof setInterval>;
    let cancelled = false;
    import("@/lib/engine/flow-model.js").then(({ default: FlowModel }) => {
      if (cancelled) return;
      if (!modelRef.current) modelRef.current = new FlowModel();
      id = setInterval(() => applyRef.current(modelRef.current!.tick(Date.now())), 1000);
    });
    return () => { cancelled = true; clearInterval(id); };
  }, [settings.flowMode, scene]);
  const flowEdit = () => {
    if (settings.flowMode && modelRef.current) applyFlow(modelRef.current.edit(Date.now()));
  };

  // Notes live in this browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser storage once after mount
    try { setNotes(localStorage.getItem(NOTES) ?? ""); } catch { /* ignore */ }
  }, []);
  const saveNotes = (v: string) => {
    setNotes(v);
    try { localStorage.setItem(NOTES, v); } catch { /* ignore */ }
  };
  const toggleMute = () => {
    const m = !muted;
    setMuted(m);
    audioRef.current?.setVolume(m ? 0 : settings.volume);
  };
  const setSource = (source: Source) => {
    update({ source });
    // Swap immediately if a session is running.
    const a = audioRef.current;
    if (a) a.setLevel(source === "undercurrent" && running ? (phase === "focus" || settings.breakMusic === "full" ? 0 : settings.breakMusic === "off" ? -48 : -10) : -48, 1500);
  };
  const connectSpotify = () => {
    const uri = toSpotifyUri(spotifyInput);
    if (!uri) {
      setSpotifyError("Paste a Spotify playlist, album or track link, like open.spotify.com/playlist/…");
      return;
    }
    setSpotifyError("");
    update({ spotify: spotifyInput.trim(), source: "spotify" });
  };
  // Backgrounds: every one you add is saved, with a dim worked out so the timer stays readable on it.
  const addBackground = async (make: () => Promise<{ item: SavedBg; list: SavedBg[] }>, failure: string) => {
    setBgError("");
    setBgBusy(true);
    try {
      const { item, list } = await make();
      setLibrary(list);
      update({ bgId: item.id });
    } catch (e) {
      setBgError(e instanceof LibraryFullError ? `You've saved ${MAX_BACKGROUNDS} backgrounds. Remove one to add another.` : failure);
    } finally {
      setBgBusy(false);
    }
  };
  const chooseBgFile = (file: File | undefined) => {
    if (!file) return;
    if (!/^(image|video)\//.test(file.type)) { setBgError("Choose an image or a video file."); return; }
    addBackground(() => addFile(file, file.name), "Couldn't save that file. It may be too big for this browser's storage.");
  };
  const chooseBgUrl = (url: string) => {
    if (parseYouTube(url)) { addBackground(() => addYouTube(url), "Couldn't save that YouTube link."); return; }
    if (/youtu\.?be/i.test(url)) { setBgError("That doesn't look like a YouTube video link. Copy it from the Share button and try again."); return; }
    if (!/^https:\/\//i.test(url)) { setBgError("Use a YouTube link, or an https:// link to an image or video file."); return; }
    addBackground(() => addUrl(url), "Couldn't save that link.");
  };
  const pickBg = (id: string) => { setBgError(""); update({ bgId: id }); };
  const removeBg = async (id: string) => {
    setLibrary(await removeBackground(id));
    if (settings.bgId === id) update({ bgId: "" });
  };
  const setLook = (look: Look) => { if (active) setLibrary(updateBackground(active.id, { look })); };
  const setYouTube = (p: Partial<YouTubeBgInfo>) => { if (active?.yt) setLibrary(updateBackground(active.id, { yt: { ...active.yt, ...p } })); };

  // What brings the current background to life (motion, particles, film), remembered per background.
  const fxK = scene === null ? "" : fxKey(active ? active.id : "", SCENES[scene].id);
  const fx: Fx = settings.fx[fxK] ?? (active ? FX_PICTURE : FX_OFF);
  const setFx = (patch: Partial<Fx>) => { if (fxK) update({ fx: { ...settings.fx, [fxK]: { ...fx, ...patch } } }); };
  const applyVibe = (v: (typeof VIBES)[number]) => {
    setFx(v.fx);
    if (v.track && settings.source === "undercurrent") pickTrack(v.track);
  };
  const mainRef = useRef<HTMLElement>(null);
  const onParallax = (e: ReactPointerEvent) => {
    if (fx.motion !== "parallax" || !mainRef.current) return;
    mainRef.current.style.setProperty("--px", ((e.clientX / window.innerWidth) * 2 - 1).toFixed(3));
    mainRef.current.style.setProperty("--py", ((e.clientY / window.innerHeight) * 2 - 1).toFixed(3));
  };

  // Timer lengths: a change to the phase you're on resets its clock if it isn't running.
  const setDurations = (patch: Partial<Settings>) => {
    update(patch);
    const m = patch[phase];
    if (!running && typeof m === "number") setRemaining(m * 60_000);
  };

  // Setups: a mood, background, music and timer saved together.
  const saveSetup = (name: string) => {
    if (scene === null) return;
    setSetups(addSetup({
      name, mood: SCENES[scene].id, bgId: settings.bgId, track, source: settings.source,
      timer: timerOf(settings), clockSize: settings.clockSize, clockFont: settings.clockFont, fx,
    }));
  };
  const applySetup = (st: Setup) => {
    const i = SCENES.findIndex((sc) => sc.id === st.mood);
    if (i < 0) return;
    const bgId = library.some((b) => b.id === st.bgId) ? st.bgId : "";
    update({
      ...st.timer, clockSize: st.clockSize, clockFont: st.clockFont, source: st.source, bgId,
      ...(st.fx ? { fx: { ...settings.fx, [fxKey(bgId, st.mood)]: st.fx } } : {}),
    });
    if (scene === null) enter(i);
    else { window.history.replaceState({ mood: st.mood }, "", `?mood=${st.mood}`); openMood(i); }
    pickTrack(st.track);
    if (!running) { setPhase("focus"); setRemaining(st.timer.focus * 60_000); }
    setPanel(null);
  };
  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  // ------------------------------------------------------------------ keyboard

  // One listener for the life of the page; useEffectEvent gives it the latest state each time.
  // (Re-subscribing on every render left gaps while the timer re-rendered 4×/s, so keys could be lost.)
  const onKey = useEffectEvent((e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const inField = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (inField) {
        // Esc in a field leaves it and closes its panel (never the room); every other key belongs to the field.
        if (e.key !== "Escape") return;
        el.blur();
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === "?") { e.preventDefault(); setHelp((h) => !h); return; }
      if (key === "Escape") {
        if (document.fullscreenElement) return;
        if (help) setHelp(false);
        else if (panel) setPanel(null);
        else if (!inField && new URLSearchParams(window.location.search).get("mood")) leave();
        return;
      }
      if (/^[1-9]$/.test(key)) {
        const i = Number(key) - 1;
        if (scene === null) enter(i);
        else { window.history.replaceState({ mood: SCENES[i].id }, "", `?mood=${SCENES[i].id}`); openMood(i); }
        return;
      }
      if (scene === null) return;
      const actions: Record<string, () => void> = {
        " ": () => (running ? pause() : start()),
        r: () => reset(),
        f: () => toggleFull(),
        m: () => toggleMute(),
        s: () => setPanel((p) => (p === "settings" ? null : "settings")),
        b: () => setPanel((p) => (p === "background" ? null : "background")),
        n: () => setPanel((p) => (p === "notes" ? null : "notes")),
      };
      if (actions[key]) { e.preventDefault(); actions[key](); }
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const helpSheet = help && (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm" onClick={() => setHelp(false)}>
      <div role="dialog" aria-label="Keyboard shortcuts" className="glass w-full max-w-sm rounded-2xl p-6 text-sm text-white" onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <p className="font-display text-lg font-semibold">Keyboard shortcuts</p>
          <button type="button" onClick={() => setHelp(false)} aria-label="Close" className="rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
        </div>
        <dl className="grid gap-2.5">
          {SHORTCUTS.map(([k, label]) => (
            <div key={k} className="flex items-center justify-between gap-4">
              <dt className="text-white/80">{label}</dt>
              <dd><kbd className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 font-mono text-xs">{k}</kbd></dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );

  // ------------------------------------------------------------------ mood grid
  if (scene === null) {
    return (
      <main className="min-h-dvh bg-ink px-4 py-6 sm:px-8">
        <header className="mx-auto mb-6 flex max-w-6xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold text-fog hover:text-white">
            <ArrowLeft className="size-4" /> Undercurrent
          </Link>
          <span className="font-mono text-xs uppercase tracking-[0.25em] text-sea">Focus room</span>
        </header>
        {setups.length > 0 && (
          <section className="mx-auto mb-6 max-w-6xl" aria-label="Your setups">
            <p className="mb-3 text-xs uppercase tracking-[0.2em] text-sea">Your setups</p>
            <div className="flex gap-3 overflow-x-auto pb-1">
              {setups.map((st) => {
                const b = library.find((x) => x.id === st.bgId);
                const img = b?.thumb || (b?.kind === "image" && b.url) || `/scenes/${st.mood}.jpg`;
                return (
                  <div key={st.id} className="group relative h-28 w-56 shrink-0 overflow-hidden rounded-2xl ring-1 ring-white/10 transition hover:ring-white/40">
                    <button type="button" onClick={() => applySetup(st)} aria-label={`Start ${st.name}`} className="absolute inset-0 text-left">
                      {/* eslint-disable-next-line @next/next/no-img-element -- local thumbnail or the user's own link */}
                      <img src={img} alt="" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                      <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                      <span className="absolute inset-x-3 bottom-2.5">
                        <span className="block truncate font-display font-semibold text-white">{st.name}</span>
                        <span className="text-xs text-white/70">{SCENES.find((sc) => sc.id === st.mood)?.name} · {st.timer.focus} / {st.timer.short} min</span>
                      </span>
                    </button>
                    <button type="button" onClick={() => setSetups(removeSetup(st.id))} aria-label={`Delete ${st.name}`}
                      className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white/80 opacity-0 transition hover:text-white focus:opacity-100 group-hover:opacity-100">
                      <X className="size-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}
        {(resumeOffer || today.ms > 0 || settings.dailyGoal > 0) && (
          <div className="mx-auto mb-4 flex max-w-6xl flex-wrap items-center justify-between gap-3">
            {resumeOffer ? (
              <div className="glass flex flex-1 flex-wrap items-center gap-4 rounded-2xl px-5 py-3">
                <div className="flex-1">
                  <p className="text-xs uppercase tracking-[0.2em] text-sea">Pick up where you left off</p>
                  <p className="font-display text-lg font-semibold text-white">
                    {SCENES.find((sc) => sc.id === resumeOffer.mood)?.name} · {PHASE_LABEL[resumeOffer.phase]} ·{" "}
                    {fmt(resumeOffer.left ?? resumeOffer.remaining)} left
                  </p>
                </div>
                <button type="button" onClick={() => resume(resumeOffer)} className="flex items-center gap-2 rounded-full bg-white px-5 py-2 font-medium text-ink hover:bg-fog">
                  <Play className="size-4 fill-current" /> Continue
                </button>
                <button type="button" onClick={() => { setResumeOffer(null); try { localStorage.removeItem(SESSION); } catch { /* ignore */ } }} aria-label="Dismiss" className="rounded-full p-2 text-white/60 hover:bg-white/10 hover:text-white">
                  <X className="size-4" />
                </button>
              </div>
            ) : <span />}
            {(today.ms > 0 || settings.dailyGoal > 0) && (
              <p className="text-sm text-mist">
                Today: <span className="text-fog">{fmtLong(today.ms)}</span> focused ·{" "}
                {settings.dailyGoal > 0
                  ? <>{today.sessions} of {settings.dailyGoal} sessions{today.sessions >= settings.dailyGoal && <span className="text-warm"> · goal reached</span>}</>
                  : <>{today.sessions} {today.sessions === 1 ? "session" : "sessions"}</>}
              </p>
            )}
          </div>
        )}
        <div className="mx-auto grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SCENES.map((s, i) => {
            const Icon = ICONS[s.id];
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => enter(i)}
                className="group relative aspect-[3/2] overflow-hidden rounded-2xl text-left ring-1 ring-white/10 transition hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-black/50 hover:ring-white/40"
              >
                <Image src={`/scenes/${s.id}.jpg`} alt="" fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover transition duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <Icon className="absolute left-5 top-5 size-6 text-white/90" aria-hidden />
                <div className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-3">
                  <div>
                    <p className="font-display text-xl font-semibold text-white">{s.name}</p>
                    <p className="text-sm text-white/70">{s.line}</p>
                  </div>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white text-ink opacity-80 shadow-lg transition group-hover:scale-110 group-hover:opacity-100">
                    <Play className="size-4 fill-current" aria-hidden />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
        <p className="mx-auto mt-8 max-w-6xl text-center text-sm text-mist">
          Pick a mood. Press start. Bring your own Spotify or background inside.{" "}
          <button type="button" onClick={() => setHelp(true)} className="underline-offset-4 hover:text-fog hover:underline">Keyboard shortcuts</button>
        </p>
        {helpSheet}
      </main>
    );
  }

  // ------------------------------------------------------------------ session
  const s = SCENES[scene];
  const progress = 1 - remaining / durationOf(phase);
  const custom = !!active && !!bgSrc;
  const minimal = s.kind === "plain" && !custom;
  const motionClass = fx.motion === "drift" ? "fx-drift" : fx.motion === "breathe" ? "fx-breathe" : "";
  const blurStyle: CSSProperties = {
    ...(active?.look.blur ? { filter: `blur(${active.look.blur}px)` } : {}),
    ...(fx.motion === "parallax"
      ? { transform: "scale(1.1) translate(calc(var(--px, 0) * -1.6%), calc(var(--py, 0) * -1.6%))", transition: "transform 0.9s cubic-bezier(.2,.7,.2,1)" }
      : fx.motion === "still" && active?.look.blur ? { transform: "scale(1.08)" } : {}),
  };

  return (
    <main ref={mainRef} onPointerMove={onParallax} className={cn("relative h-dvh overflow-clip bg-ink text-fog", idle && "cursor-none")}>
      {!custom && (s.kind === "living"
        ? <LivingScene id={s.id as LivingId} />
        : s.kind === "plain"
          ? <div className="absolute inset-0 bg-[#0a0a0b]" />
          : <SceneCanvas scene={s.shader} className="absolute inset-0" />)}
      {custom && active.kind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element -- user-supplied file or URL, not in next.config remotePatterns
        <img src={bgSrc} alt="" style={blurStyle} className={cn("absolute inset-0 h-full w-full object-cover", motionClass)} onError={() => setBgError("That background couldn't be loaded.")} />
      )}
      {custom && active.kind === "youtube" && active.yt && (
        <YouTubeBg id={active.yt.id} start={active.yt.start} volume={ytVolume} onError={setBgError} style={blurStyle} className={motionClass} />
      )}
      {custom && active.kind === "video" && (
        <video src={bgSrc} style={blurStyle} autoPlay muted loop playsInline className={cn("absolute inset-0 h-full w-full object-cover", motionClass)} onError={() => setBgError("That background couldn't be loaded.")} />
      )}
      {custom ? (
        <>
          {/* Readability: an even dim set per picture, plus a soft pool of shade behind the clock and the edges. */}
          <div className="absolute inset-0 transition-colors duration-300" style={{ backgroundColor: `rgba(4,8,12,${active.look.dim})` }} aria-hidden data-testid="bg-dim" />
          <div className="pointer-events-none absolute inset-0" aria-hidden style={{
            background: `radial-gradient(ellipse 52% 42% at 50% 47%, rgba(0,0,0,${(0.12 + active.look.dim * 0.45).toFixed(2)}), transparent 72%), linear-gradient(to bottom, rgba(0,0,0,0.38), transparent 20%, transparent 70%, rgba(0,0,0,0.5))`,
          }} />
        </>
      ) : (
        <div className="absolute inset-0 bg-black/25" aria-hidden />
      )}
      {fx.particles !== "none" && <Particles kind={fx.particles} amount={fx.amount} className="pointer-events-none absolute inset-0 h-full w-full" />}
      {fx.leak && <div className="fx-leak pointer-events-none absolute inset-0" aria-hidden />}
      {fx.grain && <div className="fx-grain pointer-events-none absolute inset-0" aria-hidden />}

      <header className={cn("absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 p-4 transition-opacity duration-700 sm:p-6", minimal && "opacity-40 hover:opacity-100 focus-within:opacity-100", idle && "pointer-events-none opacity-0")}>
        <button type="button" onClick={leave} className="glass flex items-center gap-2 rounded-full px-4 py-2.5 text-sm text-white hover:bg-white/15">
          <ArrowLeft className="size-4" /> Moods
        </button>
        <p className={cn("hidden font-display text-lg font-semibold text-white/90 sm:block", minimal && "invisible")}>{custom ? active.name : s.name}</p>
        <div className="flex gap-2">
          <Tip label="Notes (N)">
            <button type="button" onClick={() => setPanel(panel === "notes" ? null : "notes")} aria-label="Notes" aria-expanded={panel === "notes"} className={iconBtn}>
              <NotebookPen className="size-4" />
            </button>
          </Tip>
          <Tip label="Keyboard shortcuts (?)">
            <button type="button" onClick={() => setHelp(true)} aria-label="Keyboard shortcuts" className={iconBtn}>
              <Keyboard className="size-4" />
            </button>
          </Tip>
          <Tip label="Change background">
            <button type="button" onClick={() => setPanel(panel === "background" ? null : "background")} aria-label="Change background" aria-expanded={panel === "background"} className={iconBtn}>
              <ImagePlus className="size-4" />
            </button>
          </Tip>
          <Tip label={full ? "Exit full screen" : "Full screen"}>
            <button type="button" onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"} className={iconBtn}>
              {full ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </Tip>
        </div>
      </header>

      <section className={cn("pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-6 px-4 pb-24 [&>*]:pointer-events-auto", panel && "max-sm:invisible")}>
        {minimal ? (
          <p className="text-xs uppercase tracking-[0.35em] text-white/40">{PHASE_LABEL[phase]}</p>
        ) : (
          <div className={cn("glass flex rounded-full p-1 text-sm transition-opacity duration-700", idle && "pointer-events-none opacity-0")} role="tablist" aria-label="Timer mode">
            {(["focus", "short", "long"] as Phase[]).map((p) => (
              <button key={p} type="button" role="tab" aria-selected={phase === p} onClick={() => goTo(p, false)}
                className={cn("rounded-full px-4 py-1.5", phase === p ? "bg-white text-ink" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                {PHASE_LABEL[p]}
              </button>
            ))}
          </div>
        )}
        {settings.flowMode && !minimal && (
          <button type="button" onClick={() => setPanel("notes")} aria-live="polite"
            className={cn("rounded-full border px-3 py-1 font-mono text-[11px] uppercase tracking-wider backdrop-blur transition-colors duration-700",
              !running || phase !== "focus" ? "border-white/20 text-white/60" : flowState === "flow" ? "border-warm/60 text-warm" : "border-soft/60 text-soft")}>
            {!running ? "Flow mode on" : phase !== "focus" ? "Break" : FLOW_LABEL[flowState]}
          </button>
        )}

        <p className={cn(
          "leading-none text-white tabular-nums transition-opacity duration-700",
          CLOCK_SIZE[settings.clockSize], CLOCK_FONT[minimal && settings.clockFont === "display" ? "light" : settings.clockFont],
          custom ? "[text-shadow:0_2px_30px_rgba(0,0,0,0.55),0_1px_3px_rgba(0,0,0,0.5)]" : "[text-shadow:0_4px_40px_rgba(0,0,0,0.35)]",
          celebrate && "opacity-0",
        )}>
          {fmt(remaining)}
        </p>

        {settings.showProgress && (
          <div className={cn("overflow-hidden rounded-full transition-opacity duration-700", minimal ? "h-px w-40 bg-white/10" : "h-1 w-56 bg-white/15", idle && "opacity-30")} aria-hidden>
            <div className={cn("h-full rounded-full transition-[width] duration-300", minimal ? "bg-white/50" : "bg-warm")} style={{ width: `${Math.min(100, progress * 100)}%` }} />
          </div>
        )}

        <div className={cn("flex items-center gap-3 transition-opacity duration-700", idle && "pointer-events-none opacity-0")}>
          <button type="button" onClick={running ? pause : start}
            className={cn("flex min-w-36 items-center justify-center gap-2 rounded-full px-8 py-3 font-medium",
              minimal ? "border border-white/20 text-white/80 hover:bg-white/10" : "bg-white text-ink shadow-lg shadow-black/30 hover:bg-fog")}>
            {running ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
            {running ? "Pause" : "Start"}
          </button>
          <Tip label="Reset timer">
            <button type="button" onClick={reset} aria-label="Reset timer" className={iconBtn}><RotateCcw className="size-4" /></button>
          </Tip>
          <Tip label="Timer settings">
            <button type="button" onClick={() => setPanel(panel === "settings" ? null : "settings")} aria-label="Timer settings" aria-expanded={panel === "settings"} className={iconBtn}>
              <Settings2 className="size-4" />
            </button>
          </Tip>
        </div>

        <div className={cn("flex gap-2 transition-opacity duration-700", (idle || minimal) && "opacity-0")} aria-label={`${done % settings.every} of ${settings.every} sessions before a long break`}>
          {Array.from({ length: settings.every }, (_, i) => (
            <span key={i} className={cn("size-2 rounded-full", i < done % settings.every ? "bg-warm" : "bg-white/25")} />
          ))}
        </div>

      </section>

      {panel === "settings" && (
        <TimerPanel settings={settings} update={update} onDuration={setDurations} setups={setups}
          onApplySetup={applySetup} onSaveSetup={saveSetup} onRemoveSetup={(id) => setSetups(removeSetup(id))} onClose={() => setPanel(null)} />
      )}
      {panel === "notes" && (
        <NotesPanel value={notes} onChange={saveNotes} onType={flowEdit} flowOn={settings.flowMode} onClose={() => setPanel(null)} />
      )}
      {panel === "background" && (
        <BackgroundPanel sceneId={s.id} sceneName={s.name} library={library} active={active} busy={bgBusy} error={bgError} fx={fx} onFx={setFx} onVibe={applyVibe}
          onUpload={chooseBgFile} onUrl={chooseBgUrl} onPick={pickBg} onRemove={removeBg} onLook={setLook} onYouTube={setYouTube} running={running} onClose={() => setPanel(null)} />
      )}

      {needsTap && (
        <p className="pointer-events-none absolute inset-x-0 top-20 z-20 text-center text-sm text-white/80">Session continued. Tap anywhere to bring the music back.</p>
      )}

      {celebrate && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center motion-safe:animate-[celebrate_5.2s_ease-in-out_forwards]" aria-live="polite">
          <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_50%,rgba(226,180,106,0.35),transparent_70%)]" />
          <div className="relative text-center">
            <p className="font-display text-[clamp(2.5rem,7vw,4.5rem)] font-bold tracking-tight text-white [text-shadow:0_4px_30px_rgba(0,0,0,0.4)]">Session complete</p>
            <p className="mt-3 text-lg text-white/85">
              {fmtLong(celebrate.ms)} of focus today ·{" "}
              {settings.dailyGoal > 0
                ? celebrate.sessions >= settings.dailyGoal ? "daily goal reached" : `${celebrate.sessions} of ${settings.dailyGoal} sessions`
                : `${celebrate.sessions} ${celebrate.sessions === 1 ? "session" : "sessions"}`}
            </p>
          </div>
        </div>
      )}

      {helpSheet}

      {minimal && !showMusic && (
        <button type="button" onClick={() => setShowMusic(true)}
          className={cn("absolute bottom-6 left-1/2 z-20 -translate-x-1/2 rounded-full px-4 py-2 text-xs text-white/35 transition hover:text-white/80", idle && "opacity-0")}>
          <Music2 className="mr-1.5 inline size-3.5" /> Add music
        </button>
      )}
      <footer className={cn("absolute inset-x-0 bottom-0 z-20 flex flex-col gap-3 p-4 transition-opacity duration-700 sm:p-6", idle && "pointer-events-none opacity-0", panel && "max-sm:invisible", minimal && !showMusic && "hidden")}>
        {settings.source === "spotify" && (
          <div className="w-full max-w-sm">
            <div ref={spotifyEl} className="overflow-hidden rounded-xl [&_iframe]:block [&_iframe]:rounded-xl" />
            {toSpotifyUri(settings.spotify) && !spotifyReady && (
              <div className="glass rounded-2xl px-4 py-3 text-sm text-white/85">
                {spotifyError ? <span className="text-red-200">{spotifyError}</span> : "Loading Spotify…"}
              </div>
            )}
            {!toSpotifyUri(settings.spotify) && (
              <div className="glass grid gap-2 rounded-2xl p-3 text-sm text-white">
                <label htmlFor="spotify-link" className="text-white/80">Paste a Spotify playlist, album or track link</label>
                <div className="flex gap-2">
                  <input id="spotify-link" value={spotifyInput} onChange={(e) => setSpotifyInput(e.target.value)} onKeyDown={(e) => e.key === "Enter" && connectSpotify()}
                    placeholder="https://open.spotify.com/playlist/…"
                    className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none" />
                  <button type="button" onClick={connectSpotify} className="rounded-xl bg-[#1ed760] px-3 py-2 font-medium text-black hover:brightness-110">Connect</button>
                </div>
                {spotifyError && <p className="text-xs text-red-300">{spotifyError}</p>}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-between">
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2">
            <div className="glass flex rounded-full p-1 text-xs" role="tablist" aria-label="Music source">
              <button type="button" role="tab" aria-selected={settings.source === "undercurrent"} onClick={() => setSource("undercurrent")}
                className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5", settings.source === "undercurrent" ? "bg-white text-ink" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                <Music2 className="size-3.5" /> Undercurrent
              </button>
              <button type="button" role="tab" aria-selected={settings.source === "spotify"} onClick={() => setSource("spotify")}
                className={cn("flex items-center gap-1.5 rounded-full px-3 py-1.5", settings.source === "spotify" ? "bg-[#1ed760] text-black" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                Spotify
              </button>
            </div>
            {settings.source === "undercurrent" ? (
              <div className="glass flex max-w-full items-center gap-1 overflow-x-auto rounded-full p-1 text-xs">
                {TRACKS.map(([id, name]) => (
                  <button key={id} type="button" onClick={() => pickTrack(id)}
                    className={cn("shrink-0 rounded-full px-3 py-1.5", track === id ? "bg-white text-ink" : "text-white/80 hover:bg-white/10 hover:text-white")}>
                    {name}
                  </button>
                ))}
              </div>
            ) : (
              <div className="glass flex items-center gap-3 rounded-full px-4 py-2 text-xs text-white/85">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={settings.pauseSpotifyOnBreak} onChange={(e) => update({ pauseSpotifyOnBreak: e.target.checked })} className="accent-[#1ed760]" />
                  Pause on breaks
                </label>
                {toSpotifyUri(settings.spotify) && (
                  <button type="button" onClick={() => { update({ spotify: "" }); setSpotifyInput(""); spotifyRef.current?.destroy(); spotifyRef.current = null; if (spotifyEl.current) spotifyEl.current.innerHTML = ""; }}
                    className="rounded-full px-2 py-0.5 text-white/70 hover:bg-white/10 hover:text-white">
                    Change link
                  </button>
                )}
              </div>
            )}
          </div>
          {settings.source === "undercurrent" && (
            <div className="glass flex items-center gap-3 rounded-full px-4 py-2 text-white">
              <Tip label={muted ? "Unmute" : "Mute"} side="top">
                <button type="button" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} className="rounded-full p-0.5 hover:text-warm">
                  {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
                </button>
              </Tip>
              <label htmlFor="focus-volume" className="sr-only">Volume</label>
              <input id="focus-volume" type="range" min={0} max={1} step={0.01} value={settings.volume}
                onChange={(e) => { const v = Number(e.target.value); update({ volume: v }); if (!muted) audioRef.current?.setVolume(v); }}
                className="w-28 accent-[#e2b46a]" />
            </div>
          )}
        </div>
      </footer>
    </main>
  );
}
