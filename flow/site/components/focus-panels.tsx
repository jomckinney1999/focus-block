"use client";

import { useState, type ReactNode } from "react";
import { Check, ImagePlus, Link2, Minus, Plus, Play, Trash2, Video, Wand2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  LIMITS, TEMPLATES, VIBES, matchTemplate,
  type BreakMusic, type ClockFont, type ClockSize, type Fx, type Motion, type Settings, type Setup,
} from "@/lib/focus-settings";
import type { ParticleKind } from "@/components/particles";
import { MAX_BACKGROUNDS, type Look, type SavedBg, type YouTubeBgInfo } from "@/lib/bg-library";
import type { SceneId } from "@/lib/scenes";

// Positioned by the outer box: .glass sets position: relative, which would override "absolute".
export const panelPos = "absolute bottom-4 left-4 right-4 top-20 z-30 sm:bottom-28 sm:left-auto sm:right-6 sm:w-[380px]";
export const panelBox = "glass flex h-full flex-col overflow-hidden rounded-2xl text-sm text-white";
const chip = (on: boolean) => cn("rounded-full px-3 py-1", on ? "bg-white text-ink" : "bg-white/10 text-white/80 hover:bg-white/20");

function PanelHead({ title, onClose }: { title: string; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
      <span className="font-display text-base font-semibold">{title}</span>
      <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white"><X className="size-4" /></button>
    </div>
  );
}
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-white/50">{title}</p>
      {children}
    </section>
  );
}
function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-white/85">
      {label}
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[#e2b46a]" />
    </label>
  );
}
function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-white/85">{label}</span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {options.map(([v, name]) => (
          <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={chip(value === v)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

/** Minutes (or a count) with − / + buttons and a box you can type into. */
function Stepper({ id, label, value, min, max, step, unit, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v))));
  const commit = () => { if (draft !== null && draft.trim() !== "" && !Number.isNaN(Number(draft))) set(Number(draft)); setDraft(null); };
  const btn = "flex size-8 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30";
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-white/85">{label}</label>
      <div className="flex items-center gap-1.5">
        <button type="button" className={btn} onClick={() => set(value - step)} disabled={value <= min} aria-label={`Less ${label.toLowerCase()}`}><Minus className="size-3.5" /></button>
        <span className="flex items-baseline gap-1">
          <input id={id} inputMode="numeric" value={draft ?? String(value)}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") { commit(); (e.target as HTMLInputElement).blur(); } }}
            className="w-10 rounded-lg border border-white/15 bg-black/30 py-1 text-center tabular-nums text-white focus:border-white/40 focus:outline-none" />
          <span className="w-7 text-xs text-white/50">{unit}</span>
        </span>
        <button type="button" className={btn} onClick={() => set(value + step)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}><Plus className="size-3.5" /></button>
      </div>
    </div>
  );
}

export function TimerPanel({ settings, update, onDuration, setups, onApplySetup, onSaveSetup, onRemoveSetup, onClose }: {
  settings: Settings;
  update: (p: Partial<Settings>) => void;
  onDuration: (p: Partial<Settings>) => void;
  setups: Setup[];
  onApplySetup: (s: Setup) => void;
  onSaveSetup: (name: string) => void;
  onRemoveSetup: (id: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [saved, setSaved] = useState(false);
  const current = matchTemplate(settings);
  const dur = (key: "focus" | "short" | "long", label: string, step: number) => (
    <Stepper id={`t-${key}`} label={label} value={settings[key]} min={LIMITS[key][0]} max={LIMITS[key][1]} step={step} unit="min" onChange={(v) => onDuration({ [key]: v })} />
  );
  return (
    <div className={panelPos}>
    <div className={panelBox} role="dialog" aria-label="Timer settings">
      <PanelHead title="Timer" onClose={onClose} />
      <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-5 py-5">
        <Section title="Templates">
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" aria-pressed={current === t.id} onClick={() => onDuration(t.t)}
                className={cn("rounded-xl border px-3 py-2 text-left transition", current === t.id ? "border-white bg-white text-ink" : "border-white/15 bg-white/5 hover:bg-white/10")}>
                <span className="block font-medium">{t.name}</span>
                <span className={cn("text-xs", current === t.id ? "text-ink/70" : "text-white/55")}>{t.line}</span>
              </button>
            ))}
            <div className={cn("rounded-xl border px-3 py-2", !current ? "border-warm/70 bg-warm/10" : "border-dashed border-white/15")}>
              <span className="block font-medium">Custom</span>
              <span className="text-xs text-white/55">{!current ? `${settings.focus} / ${settings.short}` : "Set your own below"}</span>
            </div>
          </div>
        </Section>

        <Section title="Lengths">
          {dur("focus", "Focus", 5)}
          {dur("short", "Short break", 1)}
          {dur("long", "Long break", 5)}
          <Stepper id="t-every" label="Long break every" value={settings.every} min={LIMITS.every[0]} max={LIMITS.every[1]} step={1} unit="focus" onChange={(v) => update({ every: v })} />
        </Section>

        <Section title="Flow">
          <Toggle label="Start breaks automatically" checked={settings.autoBreak} onChange={(v) => update({ autoBreak: v })} />
          <Toggle label="Start the next focus automatically" checked={settings.autoFocus} onChange={(v) => update({ autoFocus: v })} />
          <Stepper id="t-goal" label="Daily goal" value={settings.dailyGoal} min={LIMITS.dailyGoal[0]} max={LIMITS.dailyGoal[1]} step={1}
            unit={settings.dailyGoal === 0 ? "off" : "focus"} onChange={(v) => update({ dailyGoal: v })} />
        </Section>

        <Section title="Sound">
          <div className="grid gap-1">
            <Toggle label="Flow mode: music follows your typing" checked={settings.flowMode} onChange={(v) => update({ flowMode: v })} />
            <p className="text-xs text-white/55">
              No autoplay: the music comes in when you type in Notes (N), softens when you pause to think, and fades if you step away.
              To follow typing in your editor or anywhere on the web, use the VS Code or Chrome extension.
            </p>
          </div>
          <Toggle label="Chime between sessions" checked={settings.chime} onChange={(v) => update({ chime: v })} />
          <Choice<BreakMusic> label="Music on breaks" value={settings.breakMusic} onChange={(v) => update({ breakMusic: v })}
            options={[["soft", "Softer"], ["full", "Same"], ["off", "Off"]]} />
        </Section>

        <Section title="Clock">
          <Choice<ClockSize> label="Size" value={settings.clockSize} onChange={(v) => update({ clockSize: v })} options={[["s", "S"], ["m", "M"], ["l", "L"]]} />
          <Choice<ClockFont> label="Style" value={settings.clockFont} onChange={(v) => update({ clockFont: v })}
            options={[["display", "Bold"], ["light", "Light"], ["mono", "Mono"]]} />
          <Toggle label="Show progress bar" checked={settings.showProgress} onChange={(v) => update({ showProgress: v })} />
        </Section>

        <Section title="Your setups">
          <p className="-mt-1 text-xs text-white/55">Saves this mood, background, music and timer together. They show up on the moods page.</p>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onSaveSetup(name.trim() || "My setup"); setName(""); setSaved(true); setTimeout(() => setSaved(false), 1800); }}>
            <label htmlFor="setup-name" className="sr-only">Setup name</label>
            <input id="setup-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={32} placeholder="Name it, like Morning deep work"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none" />
            <button type="submit" className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 font-medium text-ink hover:bg-fog">
              {saved ? <><Check className="size-4" /> Saved</> : "Save"}
            </button>
          </form>
          {setups.length > 0 && (
            <ul className="grid gap-1.5">
              {setups.map((s) => (
                <li key={s.id} className="flex items-center gap-2 rounded-xl bg-white/5 py-1 pl-3 pr-1">
                  <button type="button" onClick={() => onApplySetup(s)} className="min-w-0 flex-1 truncate py-1 text-left hover:text-warm">
                    {s.name} <span className="text-xs text-white/50">· {s.timer.focus} / {s.timer.short}</span>
                  </button>
                  <button type="button" onClick={() => onRemoveSetup(s.id)} aria-label={`Delete ${s.name}`} className="rounded-full p-1.5 text-white/50 hover:bg-white/10 hover:text-white">
                    <Trash2 className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
    </div>
  );
}

const PARTICLES: Array<[ParticleKind | "none", string]> = [
  ["none", "None"], ["rain", "Rain"], ["glass", "Rain on glass"], ["snow", "Snow"],
  ["dust", "Dust in light"], ["fireflies", "Fireflies"], ["embers", "Embers"], ["stars", "Stars"],
];
const MOTIONS: Array<[Motion, string]> = [["still", "Still"], ["drift", "Drift"], ["breathe", "Breathe"], ["parallax", "Follow mouse"]];

export function NotesPanel({ value, onChange, onType, flowOn, onClose }: {
  value: string; onChange: (v: string) => void; onType: () => void; flowOn: boolean; onClose: () => void;
}) {
  return (
    <div className={panelPos}>
      <div className={panelBox} role="dialog" aria-label="Notes">
        <PanelHead title="Notes" onClose={onClose} />
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-5">
          <label htmlFor="focus-notes" className="sr-only">Notes</label>
          <textarea id="focus-notes" value={value} autoFocus spellCheck={false}
            onChange={(e) => { onChange(e.target.value); onType(); }}
            placeholder={"Plan the session, sketch the code, write the draft…"}
            className="min-h-0 flex-1 resize-none rounded-xl border border-white/10 bg-black/30 p-3 font-mono text-sm leading-relaxed text-white placeholder:text-white/35 focus:border-white/30 focus:outline-none" />
          <p className="text-xs text-white/55">
            {flowOn ? "Flow mode is on: the music follows your typing here." : "Turn on Flow mode in Timer settings and the music will follow your typing here."} Saved on this device.
          </p>
        </div>
      </div>
    </div>
  );
}

export function BackgroundPanel({ sceneId, sceneName, library, active, busy, error, fx, onFx, onVibe, onUpload, onUrl, onPick, onRemove, onLook, onYouTube, running, onClose }: {
  sceneId: SceneId; sceneName: string; library: SavedBg[]; active?: SavedBg; busy: boolean; error: string;
  fx: Fx; onFx: (p: Partial<Fx>) => void; onVibe: (v: (typeof VIBES)[number]) => void;
  onUpload: (f: File | undefined) => void; onUrl: (url: string) => void; onPick: (id: string) => void;
  onRemove: (id: string) => void; onLook: (look: Look) => void;
  onYouTube: (p: Partial<YouTubeBgInfo>) => void; running: boolean; onClose: () => void;
}) {
  const vibeOn = (v: (typeof VIBES)[number]) => Object.entries(v.fx).every(([k, val]) => fx[k as keyof Fx] === val);
  const [url, setUrl] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const tile = (on: boolean) => cn("group relative aspect-video overflow-hidden rounded-lg ring-2 transition", on ? "ring-warm" : "ring-transparent hover:ring-white/40");
  return (
    <div className={panelPos}>
    <div className={panelBox} role="dialog" aria-label="Background">
      <PanelHead title="Background" onClose={onClose} />
      <div className="grid min-h-0 flex-1 content-start gap-6 overflow-y-auto overscroll-contain px-5 py-5">
        <Section title="Add">
          <label htmlFor="bg-file" className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 font-medium text-ink hover:bg-fog", busy && "pointer-events-none opacity-60")}>
            <ImagePlus className="size-4" /> {busy ? "Saving…" : "Upload an image or video"}
          </label>
          <input id="bg-file" type="file" accept="image/*,video/*" className="sr-only" onChange={(e) => { onUpload(e.target.files?.[0]); e.target.value = ""; }} />
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); onUrl(url.trim()); setUrl(""); }}>
            <label htmlFor="bg-url" className="sr-only">Image, video or YouTube link</label>
            <input id="bg-url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="…or paste a YouTube or image link"
              className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-white placeholder:text-white/40 focus:border-white/40 focus:outline-none" />
            <button type="submit" className="rounded-xl bg-white/15 px-3 py-2 hover:bg-white/25" aria-label="Use this link"><Link2 className="size-4" /></button>
          </form>
          {error && <p className="text-xs text-red-300">{error}</p>}
        </Section>

        {active?.kind === "youtube" && active.yt && (
          <Section title="YouTube">
            <Toggle label="Play its sound" checked={active.yt.audio} onChange={(v) => onYouTube({ audio: v })} />
            {active.yt.audio && (
              <label className="grid gap-1.5">
                <span className="flex justify-between text-white/85">Video volume <span className="tabular-nums text-white/55">{Math.round(active.yt.volume * 100)}%</span></span>
                <input type="range" min={0.05} max={1} step={0.05} value={active.yt.volume} aria-label="Video volume"
                  onChange={(e) => onYouTube({ volume: Number(e.target.value) })} className="accent-[#e2b46a]" />
              </label>
            )}
            <p className="-mt-1 text-xs text-white/55">
              {active.yt.audio
                ? `Undercurrent's music steps aside while the video's sound is on. It plays with the timer${running ? "" : ": press Start to hear it"}, and goes quiet when you pause.`
                : "Plays silently behind the timer. Turn on its sound for commentary, a talk or a speech."}
            </p>
          </Section>
        )}

        <Section title="Bring it to life">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Vibes">
            {VIBES.map((v) => (
              <button key={v.id} type="button" aria-pressed={vibeOn(v)} onClick={() => onVibe(v)} className={chip(vibeOn(v))}>{v.name}</button>
            ))}
          </div>
          {active && (
            <div className="grid gap-2">
              <span className="text-white/85">Motion</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Motion">
                {MOTIONS.map(([v, name]) => <button key={v} type="button" role="radio" aria-checked={fx.motion === v} onClick={() => onFx({ motion: v })} className={chip(fx.motion === v)}>{name}</button>)}
              </div>
            </div>
          )}
          <div className="grid gap-2">
            <span className="text-white/85">Particles</span>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Particles">
              {PARTICLES.map(([v, name]) => <button key={v} type="button" role="radio" aria-checked={fx.particles === v} onClick={() => onFx({ particles: v })} className={chip(fx.particles === v)}>{name}</button>)}
            </div>
          </div>
          {fx.particles !== "none" && (
            <label className="grid gap-1.5">
              <span className="flex justify-between text-white/85">Amount <span className="tabular-nums text-white/55">{Math.round(fx.amount * 100)}%</span></span>
              <input type="range" min={0.1} max={1} step={0.05} value={fx.amount} aria-label="Amount" onChange={(e) => onFx({ amount: Number(e.target.value) })} className="accent-[#e2b46a]" />
            </label>
          )}
          <Toggle label="Film grain" checked={fx.grain} onChange={(v) => onFx({ grain: v })} />
          <Toggle label="Warm light leak" checked={fx.leak} onChange={(v) => onFx({ leak: v })} />
        </Section>

        {active && (
          <Section title="Readability">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-white/60">{active.look.auto ? "Set automatically so the timer stands out on this picture." : "Adjusted by you."}</p>
              <button type="button" aria-pressed={active.look.auto} onClick={() => onLook({ ...active.look, dim: active.autoDim, auto: true })}
                className={cn("flex shrink-0 items-center gap-1.5", chip(active.look.auto))}>
                <Wand2 className="size-3.5" /> Auto
              </button>
            </div>
            <label className="grid gap-1.5">
              <span className="flex justify-between text-white/85">Dim <span className="tabular-nums text-white/55">{Math.round(active.look.dim * 100)}%</span></span>
              <input type="range" min={0} max={0.85} step={0.05} value={active.look.dim} aria-label="Dim"
                onChange={(e) => onLook({ ...active.look, dim: Number(e.target.value), auto: false })} className="accent-[#e2b46a]" />
            </label>
            <label className="grid gap-1.5">
              <span className="flex justify-between text-white/85">Blur <span className="tabular-nums text-white/55">{active.look.blur}px</span></span>
              <input type="range" min={0} max={16} step={1} value={active.look.blur} aria-label="Blur"
                onChange={(e) => onLook({ ...active.look, blur: Number(e.target.value) })} className="accent-[#e2b46a]" />
            </label>
          </Section>
        )}

        <Section title={`Saved · ${library.length} of ${MAX_BACKGROUNDS}`}>
          <div className="grid grid-cols-3 gap-2">
            <button type="button" onClick={() => onPick("")} aria-label={`Back to the ${sceneName} scene`} aria-pressed={!active} className={tile(!active)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- tiny local thumbnail */}
              <img src={`/scenes/${sceneId}.jpg`} alt="" className="h-full w-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-3 text-left text-[11px]">Live scene</span>
            </button>
            {library.map((b) => (
              <div key={b.id} className={tile(active?.id === b.id)}>
                <button type="button" onClick={() => onPick(b.id)} aria-label={`Use ${b.name}`} aria-pressed={active?.id === b.id} className="absolute inset-0">
                  {b.thumb || (b.kind === "image" && b.url) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- user thumbnail (data URL, YouTube's, or their link)
                    <img src={b.thumb || b.url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-white/10"><Video className="size-5 text-white/60" /></span>
                  )}
                  <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/80 to-transparent px-1.5 pb-1 pt-3 text-left text-[11px]">{b.name}</span>
                  {b.kind === "youtube" && (
                    <span className="absolute left-1 top-1 flex items-center rounded bg-[#ff0033] px-1 py-0.5" aria-label="YouTube"><Play className="size-2.5 fill-white text-white" /></span>
                  )}
                </button>
                {confirm === b.id ? (
                  <button type="button" onClick={() => { onRemove(b.id); setConfirm(null); }} onBlur={() => setConfirm(null)} autoFocus
                    className="absolute right-1 top-1 rounded-full bg-red-500 px-2 py-0.5 text-[11px] font-medium text-white">Remove</button>
                ) : (
                  <button type="button" onClick={() => setConfirm(b.id)} aria-label={`Remove ${b.name}`}
                    className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white/80 opacity-0 transition hover:text-white focus:opacity-100 group-hover:opacity-100">
                    <X className="size-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {library.length === 0 && <p className="text-xs text-white/55">Pictures you add are saved here so you can switch back any time.</p>}
        </Section>
        <p className="text-xs text-white/45">Uploads stay on this device. Nothing is sent anywhere.</p>
      </div>
    </div>
    </div>
  );
}
