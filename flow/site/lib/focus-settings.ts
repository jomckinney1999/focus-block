/** Focus room settings, timer templates and saved setups. All kept in this browser only. */
import type { SceneId } from "@/lib/scenes";
import type { ParticleKind } from "@/components/particles";

export type Source = "undercurrent" | "spotify";
export type BreakMusic = "soft" | "full" | "off";
export type ClockSize = "s" | "m" | "l";
export type ClockFont = "display" | "mono" | "light";

/** What brings a background to life: camera motion, particles, film touches. */
export type Motion = "still" | "drift" | "breathe" | "parallax";
export type Fx = { motion: Motion; particles: ParticleKind | "none"; amount: number; grain: boolean; leak: boolean };
export const FX_OFF: Fx = { motion: "still", particles: "none", amount: 0.5, grain: false, leak: false };
/** Your own pictures drift gently by default, so a still never feels frozen. */
export const FX_PICTURE: Fx = { ...FX_OFF, motion: "drift" };
export const fxKey = (bgId: string, sceneId: SceneId) => (bgId ? `bg:${bgId}` : `scene:${sceneId}`);

export const VIBES: Array<{ id: string; name: string; fx: Partial<Fx>; track: string }> = [
  { id: "rainy", name: "Rainy night", fx: { particles: "glass", grain: true, leak: false }, track: "rain" },
  { id: "noir", name: "Noir", fx: { particles: "rain", grain: true, leak: false }, track: "noir" },
  { id: "sunbeam", name: "Sunbeam", fx: { particles: "dust", grain: true, leak: true }, track: "lofi" },
  { id: "snow", name: "First snow", fx: { particles: "snow", grain: false, leak: false }, track: "drift" },
  { id: "summer", name: "Summer night", fx: { particles: "fireflies", grain: false, leak: false }, track: "tide" },
  { id: "campfire", name: "Campfire", fx: { particles: "embers", grain: true, leak: true }, track: "hearth" },
  { id: "stars", name: "Stargazing", fx: { particles: "stars", grain: false, leak: false }, track: "tide" },
  { id: "clear", name: "Just the picture", fx: { particles: "none", grain: false, leak: false }, track: "" },
];

export type Timer = {
  focus: number; short: number; long: number; every: number;
  autoBreak: boolean; autoFocus: boolean;
};
export type Settings = Timer & {
  chime: boolean; breakMusic: BreakMusic;
  flowMode: boolean; // music follows your typing instead of playing on its own
  clockSize: ClockSize; clockFont: ClockFont; showProgress: boolean;
  dailyGoal: number; // focus sessions a day; 0 = off
  volume: number; source: Source; spotify: string; pauseSpotifyOnBreak: boolean;
  bgId: string; // "" = the mood's own scene
  fx: Record<string, Fx>; // per background, keyed by fxKey()
};

export const DEFAULTS: Settings = {
  focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: true,
  chime: true, breakMusic: "soft", flowMode: false,
  clockSize: "m", clockFont: "display", showProgress: true, dailyGoal: 0,
  volume: 0.6, source: "undercurrent", spotify: "", pauseSpotifyOnBreak: true, bgId: "", fx: {},
};

export const LIMITS = { focus: [1, 180], short: [1, 60], long: [1, 90], every: [2, 8], dailyGoal: [0, 16] } as const;

export const TEMPLATES: Array<{ id: string; name: string; line: string; t: Pick<Timer, "focus" | "short" | "long" | "every"> }> = [
  { id: "pomodoro", name: "Pomodoro", line: "25 / 5", t: { focus: 25, short: 5, long: 15, every: 4 } },
  { id: "deep", name: "Deep work", line: "50 / 10", t: { focus: 50, short: 10, long: 30, every: 3 } },
  { id: "animedoro", name: "Animedoro", line: "40 / 20", t: { focus: 40, short: 20, long: 30, every: 3 } },
  { id: "ultradian", name: "90-minute block", line: "90 / 20", t: { focus: 90, short: 20, long: 30, every: 2 } },
  { id: "sprint", name: "Sprints", line: "15 / 3", t: { focus: 15, short: 3, long: 10, every: 4 } },
];
export const matchTemplate = (s: Timer) =>
  TEMPLATES.find(({ t }) => t.focus === s.focus && t.short === s.short && t.long === s.long && t.every === s.every)?.id;

const STORE = "undercurrent.focus";

/** Reads settings, upgrading older saves. Also returns a background link saved by the old version, if any. */
export function loadSettings(): { settings: Settings; legacyBgUrl?: string } {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || "{}");
    const { bgUrl, autoNext, ...rest } = raw;
    const s: Settings = { ...DEFAULTS, ...rest };
    if (typeof autoNext === "boolean" && !("autoBreak" in raw)) { s.autoBreak = autoNext; s.autoFocus = autoNext; }
    return { settings: s, legacyBgUrl: typeof bgUrl === "string" && bgUrl ? bgUrl : undefined };
  } catch {
    return { settings: DEFAULTS };
  }
}
export function saveSettings(s: Settings) {
  try { localStorage.setItem(STORE, JSON.stringify(s)); } catch { /* private mode: settings just won't persist */ }
}

// ------------------------------------------------------------------ saved setups

export type Setup = {
  id: string; name: string; mood: SceneId; bgId: string; track: string; source: Source;
  timer: Timer; clockSize: ClockSize; clockFont: ClockFont; added: number; fx?: Fx;
};
const SETUPS = "undercurrent.setups";

export function listSetups(): Setup[] {
  try {
    const l = JSON.parse(localStorage.getItem(SETUPS) || "[]");
    return Array.isArray(l) ? l : [];
  } catch { return []; }
}
function writeSetups(l: Setup[]) {
  try { localStorage.setItem(SETUPS, JSON.stringify(l)); } catch { /* ignore */ }
  return l;
}
export function addSetup(s: Omit<Setup, "id" | "added">) {
  return writeSetups([{ ...s, id: Date.now().toString(36), added: Date.now() }, ...listSetups()].slice(0, 12));
}
export const removeSetup = (id: string) => writeSetups(listSetups().filter((s) => s.id !== id));
export const timerOf = (s: Settings): Timer =>
  ({ focus: s.focus, short: s.short, long: s.long, every: s.every, autoBreak: s.autoBreak, autoFocus: s.autoFocus });
