"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Particles } from "@/components/particles";

/**
 * Illustrated "living" scenes: a still drawing with small loops in it (rain, a passing train,
 * a swinging pendulum), in the spirit of lo-fi streams. Original artwork, drawn in SVG.
 * Static layers never repaint; only the small animated layers do.
 */
export type LivingId = "rooftop" | "office" | "commit" | "corner" | "gym";

const W = 1600, H = 900;
const r1 = (n: number) => Math.round(n * 10) / 10;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Crops the 16:9 drawing around a focal point so portrait screens still see the subject. */
function useViewBox(focal: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [vb, setVb] = useState({ x: 0, w: W });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const a = el.clientWidth / Math.max(1, el.clientHeight);
      const w = Math.min(W, H * a);
      setVb({ x: Math.round(Math.min(W - w, Math.max(0, focal * W - w / 2))), w: Math.round(w) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [focal]);
  return { ref, vb };
}

/** Where a rectangle of the drawing lands on screen, as fractions of the element. */
function toArea(vb: { x: number; w: number }, x: number, y: number, w: number, h: number) {
  return { x: (x - vb.x) / vb.w, y: y / H, w: w / vb.w, h: h / H };
}

function Layer({ vb, children, className }: { vb: { x: number; w: number }; children: ReactNode; className?: string }) {
  return (
    <svg viewBox={`${vb.x} 0 ${vb.w} ${H}`} preserveAspectRatio="xMidYMid slice" className={`absolute inset-0 h-full w-full ${className ?? ""}`} aria-hidden>
      {children}
    </svg>
  );
}

const delay = (s: number, dur?: number): CSSProperties => ({ animationDelay: `${r1(s)}s`, ...(dur ? { animationDuration: `${r1(dur)}s` } : {}) });

// ------------------------------------------------------------------ city helpers

type Bld = { x: number; w: number; h: number; top: number };
function skyline(seed: number, from: number, to: number, minH: number, maxH: number, minW: number, maxW: number, skip?: [number, number]) {
  const r = rng(seed);
  const out: Bld[] = [];
  let x = from;
  while (x < to) {
    const w = minW + r() * (maxW - minW);
    const h = minH + r() * (maxH - minH);
    const top = Math.floor(r() * 5);
    if (!skip || x + w < skip[0] || x > skip[1]) out.push({ x, w, h, top });
    x += w + (r() < 0.25 ? r() * 18 : -r() * 6);
  }
  return out;
}
function bldPath({ x, w, h, top }: Bld, base: number) {
  const t = base - h;
  switch (top) {
    case 1: // gothic spire with pinnacles
      return `M${r1(x)} ${base}V${r1(t)}L${r1(x + w * 0.12)} ${r1(t - 14)}L${r1(x + w * 0.24)} ${r1(t)}L${r1(x + w * 0.5)} ${r1(t - h * 0.32)}L${r1(x + w * 0.76)} ${r1(t)}L${r1(x + w * 0.88)} ${r1(t - 14)}L${r1(x + w)} ${r1(t)}V${base}Z`;
    case 2: // art deco steps
      return `M${r1(x)} ${base}V${r1(t)}H${r1(x + w * 0.15)}V${r1(t - 16)}H${r1(x + w * 0.3)}V${r1(t - 32)}H${r1(x + w * 0.7)}V${r1(t - 16)}H${r1(x + w * 0.85)}V${r1(t)}H${r1(x + w)}V${base}Z`;
    case 3: // pitched
      return `M${r1(x)} ${base}V${r1(t)}L${r1(x + w / 2)} ${r1(t - w * 0.4)}L${r1(x + w)} ${r1(t)}V${base}Z`;
    default:
      return `M${r1(x)} ${base}V${r1(t)}H${r1(x + w)}V${base}Z`;
  }
}
function windows(seed: number, blds: Bld[], base: number, cw: number, ch: number, ww: number, wh: number, p: number, blinkShare: number) {
  const r = rng(seed);
  const lit: Array<[number, number]> = [];
  const blink: Array<[number, number, number, number]> = [];
  for (const b of blds) {
    for (let y = base - b.h + 14; y < base - 10; y += ch) {
      for (let x = b.x + 6; x < b.x + b.w - ww - 4; x += cw) {
        const v = r();
        if (v < p * blinkShare) blink.push([r1(x), r1(y), r1(r() * 30), r1(9 + r() * 22)]);
        else if (v < p) lit.push([r1(x), r1(y)]);
      }
    }
  }
  return { lit, blink };
}

// ------------------------------------------------------------------ Rooftop Noir

function Rooftop() {
  const { ref, vb } = useViewBox(0.66);
  const art = useMemo(() => {
    const far = skyline(11, -20, 1640, 160, 400, 50, 110);
    const mid = skyline(23, -20, 1640, 110, 320, 70, 150, [1070, 1320]);
    const farW = windows(5, far, 720, 11, 15, 3, 5, 0.16, 0);
    const midW = windows(9, mid, 790, 15, 19, 5, 8, 0.2, 0.12);
    const beacons = mid.filter((b) => b.top === 4 || b.h > 280).map((b) => [r1(b.x + b.w / 2), r1(790 - b.h)] as const);
    return { far, mid, farW, midW, beacons };
  }, []);

  return (
    <div ref={ref} className="lv absolute inset-0 overflow-hidden bg-[#05070d]">
      <Layer vb={vb}>
        <defs>
          <linearGradient id="rt-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#03050b" /><stop offset=".55" stopColor="#0b1222" /><stop offset="1" stopColor="#1f2638" />
          </linearGradient>
          <radialGradient id="rt-moon"><stop offset="0" stopColor="#cfd6e6" stopOpacity=".35" /><stop offset="1" stopColor="#cfd6e6" stopOpacity="0" /></radialGradient>
          <linearGradient id="rt-haze" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#2a3550" stopOpacity="0" /><stop offset="1" stopColor="#3a4566" stopOpacity=".7" />
          </linearGradient>
          <linearGradient id="rt-fog" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#56607e" stopOpacity="0" /><stop offset="1" stopColor="#7a7f96" stopOpacity=".45" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={W} height={H} fill="url(#rt-sky)" />
        <circle cx="1240" cy="170" r="240" fill="url(#rt-moon)" />
        <circle cx="1240" cy="170" r="44" fill="#dfe3ec" opacity=".9" />
        <circle cx="1226" cy="160" r="9" fill="#c3c9d6" opacity=".6" /><circle cx="1252" cy="184" r="6" fill="#c3c9d6" opacity=".5" />
      </Layer>

      {/* searchlights + clouds + lightning */}
      <Layer vb={vb}>
        <defs>
          <linearGradient id="rt-beam" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#dfe6ff" stopOpacity=".22" /><stop offset=".7" stopColor="#dfe6ff" stopOpacity=".06" /><stop offset="1" stopColor="#dfe6ff" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="rt-cloud"><stop offset="0" stopColor="#3a4560" stopOpacity=".75" /><stop offset="1" stopColor="#3a4560" stopOpacity="0" /></radialGradient>
          <radialGradient id="rt-cloudw"><stop offset="0" stopColor="#6a5a5a" stopOpacity=".35" /><stop offset="1" stopColor="#6a5a5a" stopOpacity="0" /></radialGradient>
        </defs>
        <polygon className="lv-sweep" points="474,760 486,760 650,-60 310,-60" fill="url(#rt-beam)" />
        <polygon className="lv-sweep" style={delay(-9, 31)} points="1404,760 1416,760 1590,-60 1230,-60" fill="url(#rt-beam)" />
        <g className="lv-drift" style={delay(0, 140)}>
          {[[200, 120, 380, 70], [620, 60, 420, 60], [1000, 140, 360, 80], [1500, 90, 420, 70], [1900, 130, 380, 70]].map(([x, y, rx, ry]) => (
            <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill="url(#rt-cloud)" />
          ))}
        </g>
        <g className="lv-drift" style={delay(-40, 210)}>
          {[[100, 300, 420, 60], [700, 340, 380, 50], [1300, 290, 460, 60], [1800, 330, 380, 50]].map(([x, y, rx, ry]) => (
            <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill="url(#rt-cloudw)" />
          ))}
        </g>
        <g className="lv-flash">
          <rect x="0" y="0" width={W} height={H} fill="#c9d3ff" opacity=".16" />
          <path d="M380 40 L352 120 L374 122 L336 220 L392 110 L368 108 L400 40Z" fill="#eef2ff" opacity=".85" />
        </g>
      </Layer>

      {/* far city, haze, mid city */}
      <Layer vb={vb}>
        {art.far.map((b, i) => <path key={i} d={bldPath(b, 720)} fill="#0e1527" />)}
        <g fill="#e8b86a" opacity=".32">{art.farW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="3" height="5" />)}</g>
        <rect x="0" y="430" width={W} height="300" fill="url(#rt-haze)" />
        {art.mid.map((b, i) => <path key={i} d={bldPath(b, 790)} fill="#070b15" />)}
        {art.mid.filter((b) => b.top === 4).map((b, i) => <line key={i} x1={r1(b.x + b.w / 2)} y1={r1(790 - b.h)} x2={r1(b.x + b.w / 2)} y2={r1(790 - b.h - 40)} stroke="#070b15" strokeWidth="3" />)}
        <g fill="#f0c27a" opacity=".85">{art.midW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="5" height="8" />)}</g>
        <rect x="0" y="600" width={W} height="170" fill="url(#rt-fog)" />
      </Layer>

      {/* small loops: windows switching on and off, aircraft beacons, the neon sign */}
      <Layer vb={vb}>
        <g fill="#f0c27a">{art.midW.blink.map(([x, y, d, dur], i) => <rect key={i} className="lv-win" style={delay(-d, dur)} x={x} y={y} width="5" height="8" />)}</g>
        {art.beacons.map(([x, y], i) => <circle key={i} className="lv-beacon" style={delay(-i * 0.7)} cx={x} cy={y - (i % 2 ? 0 : 40)} r="3" fill="#ff4b4b" />)}
        <g className="lv-neon">
          <rect x="1468" y="420" width="44" height="200" rx="4" fill="#120a10" />
          <text x="1490" y="460" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="34" fill="#ff4d6d" stroke="#ff4d6d" strokeOpacity=".35" strokeWidth="8" paintOrder="stroke">
            {"HOTEL".split("").map((c, i) => <tspan key={i} x="1490" dy={i ? 38 : 0}>{c}</tspan>)}
          </text>
          <ellipse cx="1420" cy="800" rx="120" ry="10" fill="#ff4d6d" opacity=".22" />
        </g>
      </Layer>

      {/* rooftop + detective */}
      <Layer vb={vb}>
        <defs>
          <linearGradient id="rt-roof" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0b0f19" /><stop offset="1" stopColor="#030409" /></linearGradient>
        </defs>
        {/* water tower */}
        <g fill="#04060b">
          <path d="M150 760 L170 600 M290 760 L270 600 M200 760 L205 600 M245 760 L240 600" stroke="#04060b" strokeWidth="7" />
          <path d="M152 690 L290 690" stroke="#04060b" strokeWidth="4" />
          <rect x="150" y="470" width="140" height="135" rx="6" />
          <path d="M144 474 L220 410 L296 474Z" />
          <path d="M150 470 V605 M290 470 V605" stroke="#1c2436" strokeWidth="2" opacity=".7" />
        </g>
        <rect x="414" y="672" width="44" height="90" fill="#05070c" />
        <rect x="408" y="664" width="56" height="12" fill="#070a12" />
        <rect x="0" y="760" width={W} height="140" fill="url(#rt-roof)" />
        <path d={`M0 760 H${W}`} stroke="#3a4560" strokeOpacity=".7" strokeWidth="2" />
        {Array.from({ length: 33 }, (_, i) => <rect key={i} x={i * 50} y="748" width="40" height="14" fill="#080b13" />)}
        <ellipse cx="760" cy="840" rx="210" ry="14" fill="#8fa0c8" opacity=".07" />
        <ellipse cx="1240" cy="860" rx="160" ry="10" fill="#e8b86a" opacity=".08" />
        <g transform="translate(1180 762) scale(1.15)">
          <path d="M-16 -62 L-14 0 L-4 0 L-3 -62Z M4 -62 L5 0 L15 0 L15 -62Z" fill="#020308" />
          <ellipse cx="-10" cy="-1" rx="10" ry="3.5" fill="#020308" /><ellipse cx="11" cy="-1" rx="10" ry="3.5" fill="#020308" />
          <path d="M-36 -196 Q-44 -160 -41 -120 L38 -120 Q41 -160 33 -196 Q0 -206 -36 -196Z" fill="#03050a" />
          <path d="M-36 -194 Q-50 -160 -44 -112 L-34 -110 Q-36 -150 -28 -180Z M33 -194 Q47 -160 41 -112 L31 -110 Q33 -150 25 -180Z" fill="#05070d" />
          <rect x="-41" y="-127" width="80" height="5" fill="#0d121d" />
          <path d="M-22 -200 L-10 -184 L0 -198 L10 -184 L22 -200 L14 -210 L-14 -210Z" fill="#070a12" />
          <circle cx="0" cy="-216" r="13" fill="#03050a" />
          <path d="M-31 -223 Q0 -231 31 -223 Q0 -216 -31 -223Z M-16 -225 L-14 -245 Q0 -251 14 -245 L16 -225Z" fill="#020308" />
          <path d="M-15 -231 H15" stroke="#151a26" strokeWidth="3" />
          <path d="M33 -196 Q41 -160 38 -120 M14 -245 L16 -225 M12 -214 A13 13 0 0 1 9 -205" stroke="#e8b86a" strokeOpacity=".4" strokeWidth="1.6" fill="none" />
          <path d="M-36 -196 Q-44 -160 -41 -120" stroke="#8fa0c8" strokeOpacity=".25" strokeWidth="1.4" fill="none" />
        </g>
      </Layer>

      {/* moving parts in front: coat in the wind, chimney smoke */}
      <Layer vb={vb}>
        <g transform="translate(1180 762) scale(1.15)">
          <path className="lv-coat" d="M-41 -124 L-58 -52 Q-6 -43 52 -54 L38 -124Z" fill="#03050a" />
          <path className="lv-coat" d="M38 -124 L52 -54" stroke="#e8b86a" strokeOpacity=".35" strokeWidth="1.4" fill="none" />
        </g>
        <defs><radialGradient id="rt-smoke"><stop offset="0" stopColor="#8d96aa" stopOpacity=".35" /><stop offset="1" stopColor="#8d96aa" stopOpacity="0" /></radialGradient></defs>
        {[0, 1, 2, 3, 4].map((i) => <circle key={i} className="lv-smoke" style={delay(-i * 2.2)} cx="436" cy="660" r="26" fill="url(#rt-smoke)" />)}
      </Layer>

      <Particles kind="rain" amount={0.6} ground={(762 / H)} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.55))]" />
    </div>
  );
}

// ------------------------------------------------------------------ Night Office

function Office() {
  const { ref, vb } = useViewBox(0.47);
  const city = useMemo(() => {
    const b = skyline(41, 500, 1400, 90, 330, 50, 120);
    return { b, w: windows(3, b, 610, 12, 16, 4, 6, 0.22, 0.1) };
  }, []);
  const win = { x: 530, y: 80, w: 840, h: 520 };

  return (
    <div ref={ref} className="lv absolute inset-0 overflow-hidden bg-[#0a0d16]">
      <Layer vb={vb}>
        <defs>
          <linearGradient id="of-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0c1019" /><stop offset="1" stopColor="#090b12" /></linearGradient>
          <linearGradient id="of-out" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0a1124" /><stop offset="1" stopColor="#23304c" /></linearGradient>
          <radialGradient id="of-lamp"><stop offset="0" stopColor="#ffbe6e" stopOpacity=".55" /><stop offset="1" stopColor="#ffbe6e" stopOpacity="0" /></radialGradient>
          <radialGradient id="of-lampwall"><stop offset="0" stopColor="#ffb46a" stopOpacity=".16" /><stop offset="1" stopColor="#ffb46a" stopOpacity="0" /></radialGradient>
          <clipPath id="of-win"><rect x={win.x} y={win.y} width={win.w} height={win.h} /></clipPath>
        </defs>
        <rect width={W} height={H} fill="url(#of-wall)" />
        {Array.from({ length: 40 }, (_, i) => <rect key={i} x={i * 40} y="0" width="1" height={H} fill="#ffffff" opacity=".015" />)}
        <g clipPath="url(#of-win)">
          <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="url(#of-out)" />
          {city.b.map((b, i) => <path key={i} d={bldPath(b, 610)} fill="#111a30" />)}
          <g fill="#e8b86a" opacity=".55">{city.w.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="4" height="6" />)}</g>
          <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="#8fa6d8" opacity=".05" />
        </g>
        <ellipse cx="1180" cy="660" rx="380" ry="200" fill="url(#of-lampwall)" />
      </Layer>

      {/* neon outside + its light through the blinds, window lights, rotating fan */}
      <Layer vb={vb}>
        <g className="lv-neon">
          <g clipPath="url(#of-win)">
            <ellipse cx="1250" cy="400" rx="190" ry="220" fill="#ff4d6d" opacity=".12" />
            <rect x="1226" y="262" width="50" height="230" rx="4" fill="#160a10" />
            <text x="1251" y="310" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="44" fill="#ff5a78" stroke="#ff4d6d" strokeOpacity=".35" strokeWidth="10" paintOrder="stroke">
              {"JAZZ".split("").map((c, i) => <tspan key={i} x="1251" dy={i ? 50 : 0}>{c}</tspan>)}
            </text>
          </g>
          {Array.from({ length: 8 }, (_, i) => (
            <polygon key={i} points={`40,${150 + i * 44} 500,${250 + i * 44} 500,${270 + i * 44} 40,${170 + i * 44}`} fill="#ff4d6d" opacity=".11" />
          ))}
          <path d="M1290 610 Q1300 640 1360 650" stroke="#ff4d6d" strokeOpacity=".25" strokeWidth="2" fill="none" />
        </g>
        <g clipPath="url(#of-win)" fill="#e8b86a">
          {city.w.blink.map(([x, y, d, dur], i) => <rect key={i} className="lv-win" style={delay(-d, dur)} x={x} y={y} width="4" height="6" />)}
        </g>
        <line x1="950" y1="0" x2="950" y2="26" stroke="#05070c" strokeWidth="4" />
        <g transform="translate(950 34) scale(1 .16)">
          <g className="lv-fan">
            {[0, 120, 240].map((a) => <ellipse key={a} cx="110" cy="0" rx="110" ry="20" fill="#06080e" transform={`rotate(${a})`} />)}
            <circle r="20" fill="#06080e" />
          </g>
        </g>
        <ellipse cx="950" cy="34" rx="16" ry="7" fill="#0b0e16" />
      </Layer>

      {/* window frame, blinds, room */}
      <Layer vb={vb}>
        <defs>
          <linearGradient id="of-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2a7a58" /><stop offset="1" stopColor="#123d2b" /></linearGradient>
        </defs>
        <rect x={win.x} y={win.y} width={win.w} height={win.h} fill="none" stroke="#05070c" strokeWidth="20" />
        <rect x="944" y={win.y} width="12" height={win.h} fill="#05070c" />
        <rect x={win.x} y="334" width={win.w} height="12" fill="#05070c" />
        {Array.from({ length: 13 }, (_, i) => (
          <g key={i}><rect x={win.x} y={win.y + 4 + i * 12} width={win.w} height="9" fill="#141a28" /><rect x={win.x} y={win.y + 4 + i * 12} width={win.w} height="1.5" fill="#2a3246" /></g>
        ))}
        <rect x={win.x - 10} y={win.y + 160} width={win.w + 20} height="8" fill="#0e131e" />
        <line x1="1330" y1="90" x2="1330" y2="360" stroke="#1d2433" strokeWidth="2" />
        <rect x="500" y="598" width="900" height="16" fill="#0e121c" />

        {/* regulator clock */}
        <rect x="262" y="178" width="76" height="294" rx="8" fill="#1a120e" stroke="#2c1e16" strokeWidth="3" />
        <circle cx="300" cy="224" r="30" fill="#d6ccb4" opacity=".85" />
        {Array.from({ length: 12 }, (_, i) => <line key={i} x1="300" y1="198" x2="300" y2="203" stroke="#2b2320" strokeWidth="2" transform={`rotate(${i * 30} 300 224)`} />)}
        <line x1="300" y1="224" x2="300" y2="208" stroke="#1a1410" strokeWidth="3" strokeLinecap="round" transform="rotate(320 300 224)" />
        <line x1="300" y1="224" x2="300" y2="200" stroke="#1a1410" strokeWidth="2" strokeLinecap="round" transform="rotate(62 300 224)" />
        <rect x="276" y="270" width="48" height="186" rx="4" fill="#0b0807" stroke="#2c1e16" strokeWidth="2" />

        {/* filing cabinet */}
        <rect x="1440" y="410" width="140" height="250" rx="4" fill="#10141d" />
        {[0, 1, 2].map((i) => <g key={i}><rect x="1450" y={420 + i * 80} width="120" height="70" rx="3" fill="#141925" /><rect x="1494" y={448 + i * 80} width="32" height="7" rx="3" fill="#3a4256" /></g>)}

        {/* desk */}
        <polygon points="360,610 1530,610 1600,670 290,670" fill="#1c130e" />
        <path d="M360 610 H1530" stroke="#3a281c" strokeWidth="2" />
        <rect x="290" y="670" width="1310" height="230" fill="#120c09" />
        <ellipse cx="1180" cy="640" rx="230" ry="34" fill="url(#of-lamp)" />
        {/* papers + phone */}
        <polygon points="1260,628 1350,620 1372,640 1280,650" fill="#d8ccb0" opacity=".55" />
        <polygon points="1240,636 1330,630 1345,648 1258,656" fill="#cbbd9e" opacity=".45" />
        <path d="M430 640 Q432 612 470 610 L510 610 Q548 612 550 640Z" fill="#07080c" />
        <path d="M424 606 Q490 586 556 606 L548 616 Q490 600 432 616Z" fill="#0a0c12" />
        <circle cx="490" cy="626" r="11" fill="none" stroke="#1d2230" strokeWidth="3" />
        {/* banker's lamp */}
        <ellipse cx="1180" cy="640" rx="34" ry="7" fill="#3a2c16" />
        <rect x="1176" y="566" width="8" height="74" fill="#8a6a34" />
        <path d="M1104 570 Q1108 536 1180 532 Q1252 536 1256 570Z" fill="url(#of-shade)" />
        <path d="M1110 560 Q1150 540 1220 542" stroke="#7fd1a8" strokeOpacity=".35" strokeWidth="3" fill="none" />
        <rect x="1104" y="568" width="152" height="5" rx="2" fill="#ffd28a" opacity=".85" />
        {/* cup */}
        <path d="M996 612 H1036 L1032 644 H1000Z" fill="#c9c2b4" opacity=".75" />
        <path d="M1035 618 Q1050 622 1034 636" stroke="#c9c2b4" strokeOpacity=".75" strokeWidth="4" fill="none" />
      </Layer>

      {/* pendulum, second hand, steam, the detective breathing */}
      <Layer vb={vb}>
        <line className="lv-tick" x1="300" y1="224" x2="300" y2="198" stroke="#7a1f1f" strokeWidth="1.5" />
        <g className="lv-swing">
          <line x1="300" y1="274" x2="300" y2="420" stroke="#b08a4a" strokeWidth="3" />
          <circle cx="300" cy="426" r="14" fill="#c7a058" />
        </g>
        {[0, 1, 2].map((i) => (
          <path key={i} className="lv-steam" style={delay(-i * 1.4)} d="M1016 606 q-8 -14 0 -26 q8 -12 0 -26" stroke="#d9dde6" strokeOpacity=".35" strokeWidth="3" fill="none" strokeLinecap="round" />
        ))}
        <path d="M600 900 L600 712 Q600 648 664 642 L856 642 Q920 648 920 712 L920 900Z" fill="#1a0e0c" />
        {[[650, 700], [710, 690], [760, 686], [810, 690], [870, 700], [680, 760], [760, 752], [840, 760]].map(([x, y]) => <circle key={x * y} cx={x} cy={y} r="3" fill="#000" opacity=".45" />)}
        <path d="M604 712 Q604 650 664 646 L856 646 Q916 650 916 712" stroke="#ff9a6a" strokeOpacity=".12" strokeWidth="2" fill="none" />
        <g className="lv-breathe">
          <path d="M640 664 Q652 604 722 594 L798 594 Q866 604 880 664Z" fill="#05060a" />
          <rect x="746" y="570" width="28" height="30" fill="#05060a" />
          <circle cx="760" cy="550" r="34" fill="#05060a" />
          <path d="M686 528 Q760 512 834 528 Q760 542 686 528Z M718 528 L722 486 Q760 474 798 486 L802 528Z" fill="#030407" />
          <rect x="720" y="512" width="80" height="9" fill="#141824" />
          <path d="M798 486 L802 528 M832 528 Q800 536 770 538 M794 552 A34 34 0 0 1 786 574 M866 604 Q878 630 880 664" stroke="#ff6d8a" strokeOpacity=".4" strokeWidth="1.6" fill="none" />
        </g>
      </Layer>

      <Particles kind="glass" amount={0.55} area={toArea(vb, win.x, win.y, win.w, win.h)} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.6))]" />
    </div>
  );
}

// ------------------------------------------------------------------ Late Commit (lo-fi)

const CODE_COLORS = ["#c792ea", "#82aaff", "#c3e88d", "#f78c6c", "#89ddff", "#ffcb6b", "#6c7a96"];
function Commit() {
  const { ref, vb } = useViewBox(0.6);
  const art = useMemo(() => {
    const r = rng(77);
    const lines = Array.from({ length: 36 }, () => {
      const indent = Math.floor(r() * 4) * 16;
      let x = indent;
      return Array.from({ length: 1 + Math.floor(r() * 4) }, () => {
        const w = 14 + r() * 60;
        const t = { x: r1(x), w: r1(w), c: CODE_COLORS[Math.floor(r() * CODE_COLORS.length)] };
        x += w + 8;
        return t;
      }).filter((t) => t.x + t.w < 300);
    });
    const stars = Array.from({ length: 46 }, () => [r1(130 + r() * 600), r1(90 + r() * 260), r1(0.6 + r() * 1.3), r1(r() * 6), r1(2 + r() * 4)] as const);
    const city = skyline(5, 120, 760, 30, 120, 30, 70);
    const cityW = windows(8, city, 500, 10, 13, 3, 4, 0.3, 0.12);
    const books = (() => { let x = 1240; const out: Array<[number, number, number, string]> = []; const c = ["#6b4e71", "#4f6d7a", "#b5838d", "#e5989b", "#8d6a9f", "#c9a46b", "#55707a"]; while (x < 1500) { const w = 12 + r() * 14, h = 44 + r() * 36; out.push([r1(x), r1(w), r1(h), c[Math.floor(r() * c.length)]]); x += w + 2; } return out; })();
    const bulbs = Array.from({ length: 11 }, (_, i) => { const t = (i + 0.5) / 11; const x = (1 - t) * (1 - t) * 110 + 2 * (1 - t) * t * 430 + t * t * 750; const y = (1 - t) * (1 - t) * 70 + 2 * (1 - t) * t * 130 + t * t * 70; return [r1(x), r1(y + 8), r1(r() * 4)] as const; });
    return { lines, stars, city, cityW, books, bulbs };
  }, []);
  const codeBlock = (dy: number) => art.lines.map((ln, i) => ln.map((t, j) => <rect key={`${dy}-${i}-${j}`} x={1036 + t.x} y={356 + dy + i * 16} width={t.w} height="6" rx="3" fill={t.c} opacity=".85" />));

  return (
    <div ref={ref} className="lv absolute inset-0 overflow-hidden bg-[#221a34]">
      <Layer vb={vb}>
        <defs>
          <linearGradient id="cm-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#231b38" /><stop offset="1" stopColor="#2e2342" /></linearGradient>
          <linearGradient id="cm-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#121a42" /><stop offset=".6" stopColor="#2c2a5e" /><stop offset="1" stopColor="#6a4a78" /></linearGradient>
          <radialGradient id="cm-moon"><stop offset="0" stopColor="#f6e7c6" stopOpacity=".35" /><stop offset="1" stopColor="#f6e7c6" stopOpacity="0" /></radialGradient>
          <radialGradient id="cm-lamp"><stop offset="0" stopColor="#ffb870" stopOpacity=".45" /><stop offset="1" stopColor="#ffb870" stopOpacity="0" /></radialGradient>
          <radialGradient id="cm-screen"><stop offset="0" stopColor="#6f8cff" stopOpacity=".28" /><stop offset="1" stopColor="#6f8cff" stopOpacity="0" /></radialGradient>
          <clipPath id="cm-win"><rect x="120" y="80" width="620" height="420" /></clipPath>
        </defs>
        <rect width={W} height={H} fill="url(#cm-wall)" />
        <g clipPath="url(#cm-win)">
          <rect x="120" y="80" width="620" height="420" fill="url(#cm-sky)" />
          <circle cx="620" cy="170" r="130" fill="url(#cm-moon)" />
          <circle cx="620" cy="170" r="30" fill="#f6e7c6" />
          <circle cx="632" cy="162" r="27" fill="#2a2a5a" opacity=".0" />
          {art.city.map((b, i) => <path key={i} d={bldPath(b, 500)} fill="#1b1838" />)}
          <g fill="#ffcf8a" opacity=".7">{art.cityW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="3" height="4" />)}</g>
          <path d="M120 430 H740 V440 H120Z" fill="#15122c" />
          {[180, 300, 420, 540, 660].map((x) => <path key={x} d={`M${x - 50} 500 Q${x} 440 ${x + 50} 500`} stroke="#15122c" strokeWidth="8" fill="none" />)}
        </g>
        <ellipse cx="1190" cy="470" rx="420" ry="300" fill="url(#cm-screen)" />
        <ellipse cx="660" cy="560" rx="420" ry="260" fill="url(#cm-lamp)" />
      </Layer>

      {/* sky loops: stars, clouds, the night train */}
      <Layer vb={vb}>
        <defs><radialGradient id="cm-cloud"><stop offset="0" stopColor="#8a78b0" stopOpacity=".35" /><stop offset="1" stopColor="#8a78b0" stopOpacity="0" /></radialGradient></defs>
        <g clipPath="url(#cm-win)">
          {art.stars.map(([x, y, r, d, dur], i) => <circle key={i} className="lv-twinkle" style={delay(-d, dur)} cx={x} cy={y} r={r} fill="#fff" />)}
          <g className="lv-drift" style={delay(0, 120)}>
            {[[200, 140, 160, 26], [480, 230, 200, 22], [760, 120, 170, 24], [1000, 210, 190, 24]].map(([x, y, rx, ry]) => <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill="url(#cm-cloud)" />)}
          </g>
          <g className="lv-train">
            <rect x="-460" y="414" width="420" height="16" rx="4" fill="#120f24" />
            {Array.from({ length: 24 }, (_, i) => <rect key={i} x={-452 + i * 17} y="418" width="9" height="6" fill="#ffd79a" opacity=".9" />)}
            <circle cx="-38" cy="422" r="4" fill="#fff3c4" />
          </g>
        </g>
      </Layer>

      {/* room */}
      <Layer vb={vb}>
        <rect x="120" y="80" width="620" height="420" fill="none" stroke="#3b2a2e" strokeWidth="16" />
        <rect x="424" y="80" width="12" height="420" fill="#3b2a2e" />
        <rect x="120" y="284" width="620" height="12" fill="#3b2a2e" />
        <rect x="96" y="500" width="668" height="20" rx="3" fill="#4a3434" />
        <path d="M110 70 Q430 130 750 70" stroke="#1a1424" strokeWidth="2" fill="none" />
        {/* shelf + books */}
        <rect x="1226" y="200" width="340" height="12" fill="#4a3434" />
        {art.books.map(([x, w, h, c], i) => <rect key={i} x={x} y={200 - h} width={w} height={h} rx="2" fill={c} opacity=".8" />)}
        <rect x="1226" y="330" width="340" height="12" fill="#4a3434" />
        <path d="M1260 330 Q1250 290 1276 286 Q1300 290 1292 330Z" fill="#8a4a3a" />
        <path d="M1276 288 Q1262 250 1240 246 M1278 288 Q1286 248 1310 244 M1276 290 Q1276 256 1280 236" stroke="#4c7a58" strokeWidth="6" strokeLinecap="round" fill="none" />
        <rect x="1340" y="286" width="60" height="44" rx="4" fill="#191427" />
        <circle cx="1370" cy="308" r="13" fill="#2a2240" />
        {/* plant pot on the sill */}
        <path d="M176 500 L186 450 H246 L256 500Z" fill="#8a4a3a" />
        {/* desk */}
        <polygon points="0,610 1600,610 1600,650 0,650" fill="#5a3d3a" />
        <path d="M0 610 H1600" stroke="#7a5450" strokeWidth="2" />
        <rect x="0" y="650" width={W} height="250" fill="#2a1d2c" />
        <ellipse cx="700" cy="625" rx="260" ry="26" fill="url(#cm-lamp)" />
        {/* lamp */}
        <ellipse cx="560" cy="612" rx="34" ry="8" fill="#1d1824" />
        <path d="M560 610 L530 480 L640 430" stroke="#1d1824" strokeWidth="8" fill="none" strokeLinejoin="round" />
        <path d="M612 412 L686 430 L664 472 Q630 470 606 452Z" fill="#1d1824" />
        <ellipse cx="648" cy="466" rx="26" ry="8" fill="#ffd49a" transform="rotate(25 648 466)" />
        {/* mug */}
        <rect x="944" y="574" width="38" height="40" rx="5" fill="#c7a17a" />
        <path d="M981 584 Q996 590 981 604" stroke="#c7a17a" strokeWidth="5" fill="none" />
        {/* monitor */}
        <rect x="1010" y="330" width="360" height="230" rx="10" fill="#0b0b12" />
        <rect x="1022" y="342" width="336" height="206" fill="#0e1326" />
        <rect x="1180" y="560" width="22" height="40" fill="#0b0b12" />
        <ellipse cx="1191" cy="610" rx="60" ry="8" fill="#0b0b12" />
        {/* keyboard */}
        <polygon points="1060,640 1320,640 1340,658 1040,658" fill="#14111c" />
      </Layer>

      {/* loops: code scrolling, cursor, string lights, plant, steam, cat, the coder */}
      <Layer vb={vb}>
        <defs><clipPath id="cm-scr"><rect x="1022" y="342" width="336" height="206" /></clipPath></defs>
        <g clipPath="url(#cm-scr)">
          <g className="lv-scroll" style={{ ["--lv-h" as string]: `${art.lines.length * 16}px` }}>
            {codeBlock(0)}{codeBlock(art.lines.length * 16)}
          </g>
          <rect className="lv-cursor" x="1150" y="524" width="8" height="12" fill="#e8e8f0" />
        </g>
        {art.bulbs.map(([x, y, d], i) => (
          <g key={i} className="lv-bulb" style={delay(-d)}>
            <circle cx={x} cy={y} r="16" fill="#ffcf7a" opacity=".16" />
            <circle cx={x} cy={y} r="5" fill="#ffd98f" />
          </g>
        ))}
        <g className="lv-sway">
          <path d="M216 452 Q190 400 160 390 M216 452 Q222 394 250 370 M216 452 Q240 420 284 414 M216 452 Q200 410 210 360" stroke="#4c7a58" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M216 452 Q180 424 150 430" stroke="#3a6248" strokeWidth="8" strokeLinecap="round" fill="none" />
        </g>
        {[0, 1].map((i) => <path key={i} className="lv-steam" style={delay(-i * 1.8)} d="M963 568 q-7 -12 0 -24 q7 -12 0 -24" stroke="#f1e6dc" strokeOpacity=".4" strokeWidth="3" fill="none" strokeLinecap="round" />)}
        {/* cat, asleep on the desk */}
        <g className="lv-catbreathe">
          <ellipse cx="870" cy="590" rx="60" ry="26" fill="#1a1424" />
          <path d="M816 586 Q840 566 900 566 Q925 568 930 590" stroke="#ffb870" strokeOpacity=".35" strokeWidth="2.5" fill="none" />
        </g>
        <circle cx="818" cy="590" r="21" fill="#1a1424" />
        <path d="M802 578 L800 556 L816 572Z M824 572 L838 558 L836 580Z" fill="#1a1424" />
        <path d="M806 592 q5 3 10 0 M822 592 q5 3 10 0" stroke="#ffb870" strokeOpacity=".4" strokeWidth="1.5" fill="none" />
        <path d="M926 600 Q948 608 924 612 Q890 616 866 610" stroke="#1a1424" strokeWidth="10" strokeLinecap="round" fill="none" />
        <path className="lv-tail" d="M866 610 Q846 606 838 612" stroke="#1a1424" strokeWidth="10" strokeLinecap="round" fill="none" />
        {/* the coder, from behind */}
        <path d="M1020 900 L1030 700 Q1040 614 1104 596 L1196 596 Q1260 614 1270 700 L1280 900Z" fill="#3a2f55" />
        <path d="M1040 700 Q1046 640 1100 612" stroke="#8fa8ff" strokeOpacity=".2" strokeWidth="3" fill="none" />
        <path className="lv-type" d="M1028 700 Q1022 660 1050 630 L1070 680Z" fill="#33294b" />
        <path className="lv-type" style={delay(-0.13, 0.27)} d="M1272 700 Q1278 660 1250 630 L1230 680Z" fill="#33294b" />
        <path d="M1098 604 Q1150 640 1202 604 Q1192 572 1150 568 Q1108 572 1098 604Z" fill="#2c2342" />
        <g className="lv-bob">
          <circle cx="1150" cy="520" r="50" fill="#1e1726" />
          <path d="M1104 506 Q1120 470 1150 468 Q1188 470 1198 504 Q1184 486 1150 484 Q1118 488 1104 506Z" fill="#2a2036" />
          <path d="M1098 520 Q1150 438 1202 520" stroke="#0f0d16" strokeWidth="9" fill="none" />
          <rect x="1086" y="498" width="22" height="46" rx="9" fill="#0f0d16" />
          <rect x="1192" y="498" width="22" height="46" rx="9" fill="#0f0d16" />
          <rect x="1088" y="512" width="4" height="18" rx="2" fill="#e8b86a" opacity=".7" />
          <path d="M1112 478 Q1150 456 1188 478" stroke="#9ab0ff" strokeOpacity=".45" strokeWidth="2.5" fill="none" />
        </g>
      </Layer>

      <Particles kind="dust" amount={0.15} area={toArea(vb, 380, 380, 760, 260)} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(10,5,20,0.45))]" />
    </div>
  );
}

// ------------------------------------------------------------------ Corner Office (closer)

function Corner() {
  const { ref, vb } = useViewBox(0.6);
  const art = useMemo(() => {
    const far = skyline(61, 500, 1640, 140, 420, 40, 90);
    const near = skyline(67, 500, 1640, 60, 300, 70, 140);
    const farW = windows(12, far, 560, 9, 12, 3, 4, 0.22, 0);
    const nearW = windows(14, near, 640, 13, 16, 5, 7, 0.26, 0.1);
    const left = skyline(71, 0, 520, 120, 360, 50, 110);
    const leftW = windows(16, left, 620, 11, 14, 4, 6, 0.24, 0.08);
    const r = rng(5);
    const records = Array.from({ length: 22 }, (_, i) => [r1(96 + i * 15), ["#1b1d26", "#2a2230", "#3a2a24", "#1f2a33", "#5a4630"][Math.floor(r() * 5)]] as const);
    return { far, near, farW, nearW, left, leftW, records };
  }, []);
  return (
    <div ref={ref} className="lv absolute inset-0 overflow-hidden bg-[#070a12]">
      <Layer vb={vb}>
        <defs>
          <linearGradient id="co-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#060a18" /><stop offset=".7" stopColor="#141c36" /><stop offset="1" stopColor="#2a2a48" /></linearGradient>
          <linearGradient id="co-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#12151f" /><stop offset="1" stopColor="#06070b" /></linearGradient>
          <linearGradient id="co-refl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f0c27a" stopOpacity=".16" /><stop offset="1" stopColor="#f0c27a" stopOpacity="0" /></linearGradient>
          <radialGradient id="co-lamp"><stop offset="0" stopColor="#ffd08a" stopOpacity=".45" /><stop offset="1" stopColor="#ffd08a" stopOpacity="0" /></radialGradient>
          <filter id="co-soft" x="-50%" y="-10%" width="200%" height="120%"><feGaussianBlur stdDeviation="9" /></filter>
          <clipPath id="co-glass"><path d="M0 0 L520 70 V700 L0 800Z M520 70 H1600 V700 H520Z" /></clipPath>
        </defs>
        <rect width={W} height={H} fill="#07090f" />
        <g clipPath="url(#co-glass)">
          <rect width={W} height="800" fill="url(#co-sky)" />
          <circle cx="1380" cy="150" r="26" fill="#e9e4d6" opacity=".85" />
          {art.far.map((b, i) => <path key={i} d={bldPath(b, 560)} fill="#121a30" />)}
          <g fill="#f0c27a" opacity=".45">{art.farW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="3" height="4" />)}</g>
          {art.near.map((b, i) => <path key={i} d={bldPath(b, 700)} fill="#0b1122" />)}
          <g fill="#f4cb86" opacity=".85">{art.nearW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="5" height="7" />)}</g>
          <g transform="translate(0 40) skewY(8)">
            {art.left.map((b, i) => <path key={i} d={bldPath(b, 620)} fill="#0d1428" />)}
            <g fill="#f0c27a" opacity=".7">{art.leftW.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="4" height="6" />)}</g>
          </g>
          <rect width={W} height="800" fill="#7d93c8" opacity=".05" />
        </g>
        {/* ceiling + glass frame */}
        <path d="M0 0 H1600 V70 H520Z" fill="#05070c" />
        <path d="M0 0 L520 70" stroke="#1c2233" strokeWidth="3" />
        {[810, 1080, 1350].map((x) => <rect key={x} x={x - 5} y="70" width="10" height="630" fill="#0a0d16" />)}
        {[140, 300, 430].map((x, i) => <path key={x} d={`M${x} ${r1(70 * x / 520)} L${x} ${r1(800 - 100 * x / 520)}`} stroke="#0a0d16" strokeWidth={12 - i * 2} />)}
        <rect x="514" y="64" width="12" height="640" fill="#0c101a" />
        {/* floor with reflections */}
        <path d="M0 800 L520 700 H1600 V900 H0Z" fill="url(#co-floor)" />
        <g filter="url(#co-soft)" opacity=".7">
          {[[600, 40], [720, 24], [880, 36], [1120, 30], [1240, 50], [1420, 28], [1530, 36]].map(([x, w]) => <rect key={x} x={x} y="704" width={w} height="170" fill="url(#co-refl)" />)}
        </g>
        {/* records shelf + credenza + turntable */}
        <rect x="70" y="650" width="400" height="120" rx="4" fill="#100d0c" />
        <rect x="70" y="650" width="400" height="5" fill="#3a2c22" />
        {art.records.map(([x, c], i) => <rect key={i} x={x} y="672" width="11" height="86" fill={c} />)}
        <rect x="186" y="618" width="170" height="34" rx="4" fill="#1a1512" />
        <rect x="186" y="618" width="170" height="3" fill="#5a4630" />
        {/* desk, laptop, lamp */}
        <rect x="1130" y="632" width="460" height="14" rx="3" fill="#15110f" />
        <rect x="1130" y="632" width="460" height="3" fill="#6a5238" />
        <rect x="1160" y="646" width="8" height="140" fill="#0d0b0a" /><rect x="1556" y="646" width="8" height="140" fill="#0d0b0a" />
        <ellipse cx="1296" cy="590" rx="80" ry="40" fill="#8fa8ff" opacity=".07" />
        <path d="M1250 630 L1262 566 Q1263 562 1268 562 H1324 Q1329 562 1330 566 L1342 630Z" fill="#191c26" />
        <circle cx="1296" cy="594" r="4" fill="#a9b8e8" opacity=".35" />
        <rect x="1236" y="628" width="120" height="5" rx="2" fill="#2a2e3a" />
        <ellipse cx="1500" cy="640" rx="150" ry="22" fill="url(#co-lamp)" />
        <path d="M1500 632 V520 Q1500 500 1478 494" stroke="#2a2420" strokeWidth="5" fill="none" />
        <path d="M1452 486 L1500 486 L1490 506 L1462 506Z" fill="#2a2420" />
        <rect x="1462" y="504" width="28" height="3" fill="#ffd99a" />
        <ellipse cx="1500" cy="634" rx="24" ry="5" fill="#2a2420" />
      </Layer>

      {/* loops: lights in the towers, a plane crossing, the record spinning, the closer breathing */}
      <Layer vb={vb}>
        <g clipPath="url(#co-glass)">
          <g fill="#f4cb86">{art.nearW.blink.map(([x, y, d, dur], i) => <rect key={i} className="lv-win" style={delay(-d, dur)} x={x} y={y} width="5" height="7" />)}</g>
          <g className="lv-plane"><circle cx="560" cy="200" r="2.5" fill="#fff" /><circle cx="548" cy="201" r="2" fill="#ff5a5a" className="lv-beacon" /></g>
          <circle className="lv-beacon" cx="1205" cy="190" r="3" fill="#ff4b4b" />
        </g>
        <g transform="translate(271 618) scale(1 .28)">
          <g className="lv-vinyl">
            <circle r="68" fill="#0a0a0c" />
            {[60, 50, 40, 30].map((rr) => <circle key={rr} r={rr} fill="none" stroke="#1c1c22" strokeWidth="1.2" />)}
            <circle r="20" fill="#b0452e" />
            <rect x="-2" y="-20" width="4" height="14" fill="#f0e0c8" />
            <circle r="3" fill="#ddd" />
          </g>
        </g>
        <path d="M340 600 L336 616 L296 622" stroke="#c9c2b4" strokeWidth="3" fill="none" strokeLinecap="round" />
        {/* the closer, at the glass */}
        <g className="lv-breathe">
          <g transform="translate(1000 704) scale(1.12)">
            <path d="M-17 -98 L-15 0 L-4 0 L-2 -98Z M3 -98 L5 0 L16 0 L17 -98Z" fill="#05060a" />
            <ellipse cx="-10" cy="-1" rx="10" ry="3" fill="#05060a" /><ellipse cx="11" cy="-1" rx="10" ry="3" fill="#05060a" />
            <path d="M-36 -216 Q-42 -190 -38 -150 L-30 -98 H30 L36 -150 Q40 -190 34 -216 Q0 -226 -36 -216Z" fill="#070910" />
            <path d="M-36 -212 Q-48 -180 -42 -140 L-30 -120 Q-36 -160 -28 -196Z M34 -212 Q46 -180 40 -140 L28 -120 Q34 -160 26 -196Z" fill="#0a0d16" />
            <path d="M-5 -222 L0 -170 L5 -222" stroke="#1d2233" strokeWidth="2" fill="none" />
            <rect x="-7" y="-232" width="14" height="12" fill="#06070b" />
            <path d="M-13 -244 Q-14 -262 0 -264 Q14 -262 13 -244 Q12 -232 0 -230 Q-12 -232 -13 -244Z" fill="#06070b" />
            <path d="M-13 -250 Q-10 -266 4 -265 Q14 -262 13 -252" fill="#0b0c12" />
            <path d="M34 -216 Q40 -190 36 -150 L30 -98 M13 -250 Q14 -240 10 -233" stroke="#f0c27a" strokeOpacity=".35" strokeWidth="1.5" fill="none" />
            <path d="M-36 -216 Q-42 -190 -38 -150" stroke="#8fa8e8" strokeOpacity=".3" strokeWidth="1.5" fill="none" />
          </g>
        </g>
      </Layer>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_50%,rgba(0,0,0,0.5))]" />
    </div>
  );
}

// ------------------------------------------------------------------ 4 AM (the gym)

function Gym() {
  const { ref, vb } = useViewBox(0.55);
  // The shot and the net use SMIL, which the reduced-motion CSS rule doesn't reach.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) ref.current?.querySelectorAll("svg").forEach((s) => s.pauseAnimations());
  }, [ref]);
  const lights = [400, 900, 1300];
  return (
    <div ref={ref} className="lv absolute inset-0 overflow-hidden bg-[#050608]">
      <Layer vb={vb}>
        <defs>
          <linearGradient id="gy-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#06070a" /><stop offset="1" stopColor="#101218" /></linearGradient>
          <linearGradient id="gy-floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#7a4a22" /><stop offset=".5" stopColor="#5a3418" /><stop offset="1" stopColor="#2a170a" /></linearGradient>
          <radialGradient id="gy-pool"><stop offset="0" stopColor="#fff1d6" stopOpacity=".35" /><stop offset="1" stopColor="#fff1d6" stopOpacity="0" /></radialGradient>
          <linearGradient id="gy-window" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#0e1630" /><stop offset="1" stopColor="#1a2240" /></linearGradient>
        </defs>
        <rect width={W} height={H} fill="url(#gy-wall)" />
        {[0, 1, 2, 3, 4, 5, 6].map((i) => <rect key={i} x={140 + i * 200} y="96" width="150" height="56" fill="url(#gy-window)" stroke="#0a0b10" strokeWidth="6" />)}
        {/* bleachers */}
        {Array.from({ length: 9 }, (_, i) => (
          <g key={i}><rect x="0" y={300 + i * 32} width={W} height="32" fill={i % 2 ? "#0c0e13" : "#0e1016"} /><rect x="0" y={300 + i * 32} width={W} height="2" fill="#1d2130" opacity=".7" /></g>
        ))}
        {/* hanging banners (no names) */}
        {[200, 1060, 1440].map((x, i) => (
          <g key={x}><rect x={x} y="170" width="70" height="110" fill={["#2a1d38", "#1e2738", "#33201f"][i]} /><path d={`M${x} 280 L${x + 35} 300 L${x + 70} 280Z`} fill={["#2a1d38", "#1e2738", "#33201f"][i]} /><path d={`M${x + 35} 198 l5 12 h13 l-10 8 l4 13 l-12 -8 l-12 8 l4 -13 l-10 -8 h13z`} fill="#c9a55a" opacity=".55" /></g>
        ))}
        {/* scoreboard */}
        <rect x="340" y="176" width="200" height="86" rx="6" fill="#090a0d" stroke="#1c1f28" strokeWidth="3" />
        <text x="440" y="236" textAnchor="middle" fontFamily="ui-monospace, monospace" fontWeight="700" fontSize="46" fill="#ff5a3c" stroke="#ff5a3c" strokeOpacity=".3" strokeWidth="6" paintOrder="stroke">4:00</text>
        <text x="518" y="254" textAnchor="middle" fontFamily="ui-monospace, monospace" fontSize="13" fill="#ff5a3c" opacity=".8">AM</text>
        {/* floor */}
        <rect x="0" y="588" width={W} height="312" fill="url(#gy-floor)" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={`M0 ${r1(600 + i * i * 2.4)} H${W}`} stroke="#000" strokeOpacity=".18" strokeWidth="1.5" />)}
        <path d="M0 588 H1600" stroke="#c9a55a" strokeOpacity=".35" strokeWidth="2" />
        <path d="M1060 760 L1150 610 H1600 V760Z" fill="#3a1f10" opacity=".55" />
        <path d="M1060 760 L1150 610 M1060 760 H1600" stroke="#e8dcc4" strokeOpacity=".55" strokeWidth="3" fill="none" />
        <ellipse cx="140" cy="720" rx="190" ry="60" fill="none" stroke="#e8dcc4" strokeOpacity=".35" strokeWidth="3" />
        {lights.map((x) => <ellipse key={x} cx={x} cy="700" rx="230" ry="46" fill="url(#gy-pool)" />)}
        {/* hoop */}
        <rect x="1452" y="300" width="14" height="420" fill="#14161c" />
        <path d="M1460 318 H1390" stroke="#14161c" strokeWidth="10" />
        <rect x="1236" y="236" width="170" height="118" rx="4" fill="#cfd8e6" opacity=".18" stroke="#e8eef8" strokeOpacity=".7" strokeWidth="4" />
        <rect x="1290" y="290" width="62" height="50" fill="none" stroke="#e8eef8" strokeOpacity=".7" strokeWidth="3" />
        {/* ball rack + bottle + towel */}
        <rect x="120" y="640" width="140" height="8" rx="3" fill="#1a1c22" />
        {[140, 172, 204, 236].map((x) => <circle key={x} cx={x} cy="626" r="15" fill="#b4612a" />)}
        <rect x="320" y="660" width="16" height="40" rx="5" fill="#3d6a8a" opacity=".85" />
        <path d="M352 700 Q380 690 412 700 L406 706 Q380 698 356 706Z" fill="#c8c2b6" opacity=".6" />
      </Layer>

      {/* light cones (one flickers), the shot, the net */}
      <Layer vb={vb}>
        <defs>
          <linearGradient id="gy-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff4dc" stopOpacity=".22" /><stop offset="1" stopColor="#fff4dc" stopOpacity="0" /></linearGradient>
          <radialGradient id="gy-ball" cx=".35" cy=".35"><stop offset="0" stopColor="#e8894a" /><stop offset="1" stopColor="#8a3e14" /></radialGradient>
        </defs>
        {lights.map((x, i) => (
          <g key={x} className={i === 2 ? "lv-flicker" : undefined}>
            <polygon points={`${x - 26},70 ${x + 26},70 ${x + 230},700 ${x - 230},700`} fill="url(#gy-cone)" />
            <line x1={x} y1="0" x2={x} y2="56" stroke="#14161c" strokeWidth="3" />
            <path d={`M${x - 32} 72 Q${x} 44 ${x + 32} 72Z`} fill="#1a1c22" />
            <ellipse cx={x} cy="72" rx="26" ry="4" fill="#fff8e6" />
          </g>
        ))}
        {/* net (swishes when the ball drops through) */}
        <g>
          <animateTransform attributeName="transform" type="translate" values="0 0;0 0;0 6;0 -2;0 0;0 0" keyTimes="0;0.4;0.45;0.52;0.6;1" dur="5s" repeatCount="indefinite" />
          <path d="M1290 374 L1300 430 M1306 376 L1310 432 M1322 376 L1320 432 M1338 376 L1330 432 M1354 374 L1342 430 M1300 430 H1342 M1294 400 H1350 M1290 374 L1310 432 M1354 374 L1330 432" stroke="#e8eef8" strokeOpacity=".75" strokeWidth="2" fill="none" />
        </g>
        <ellipse cx="1322" cy="372" rx="34" ry="7" fill="none" stroke="#d8582a" strokeWidth="5" />
        {/* the shooter, in follow-through, seen from his left */}
        <g transform="translate(420 716) scale(1.32)">
          <g fill="#07080b">
            <path d="M-20 -100 L-18 -4 L-6 -4 L-4 -100Z M4 -100 L8 -6 L20 -8 L20 -100Z" />
            <path d="M-26 -2 Q-12 -8 -4 -2 L-4 2 L-26 2Z M6 -4 Q22 -10 30 -2 L30 2 L6 2Z" />
            <path d="M-24 -98 L-26 -152 H26 L28 -98 Q2 -92 -24 -98Z" />
            <path d="M-26 -150 L-30 -206 Q-30 -226 -14 -230 L18 -230 Q32 -226 30 -206 L26 -150Z" />
            <rect x="-6" y="-246" width="12" height="18" />
            <circle cx="4" cy="-262" r="15" />
          </g>
          {/* shooting arm (far side) up to the flicked wrist; guide arm (near side) peeling away */}
          <path d="M22 -222 L38 -272 L44 -318" stroke="#07080b" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M44 -318 L56 -324" stroke="#07080b" strokeWidth="9" strokeLinecap="round" fill="none" />
          <path d="M-22 -220 L-20 -258 L6 -284" stroke="#0a0b10" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M30 -206 L26 -150 L28 -98 M15 -262 A15 15 0 0 0 10 -246 M38 -272 L44 -318 M20 -100 L20 -8" stroke="#fff1d6" strokeOpacity=".38" strokeWidth="1.6" fill="none" />
        </g>
        {/* the ball: release, arc, swish, bounce */}
        <g>
          <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.04;0.66;0.72;1" dur="5s" repeatCount="indefinite" />
          <animateMotion dur="5s" repeatCount="indefinite" calcMode="linear" keyPoints="0;0.48;1;1" keyTimes="0;0.4;0.68;1"
            path="M495 288 Q900 -40 1322 368 L1323 440 Q1330 590 1340 704 Q1370 612 1400 706 Q1420 664 1440 708 L1470 710" />
          <circle r="15" fill="url(#gy-ball)" />
          <path d="M-15 0 H15 M0 -15 Q8 0 0 15 M-10 -11 Q-2 0 -10 11" stroke="#3a1a08" strokeWidth="1.4" fill="none" />
        </g>
      </Layer>
      <Particles kind="dust" amount={0.12} area={toArea(vb, 150, 80, 1350, 620)} className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_45%,rgba(0,0,0,0.6))]" />
    </div>
  );
}

export function LivingScene({ id }: { id: LivingId }) {
  if (id === "rooftop") return <Rooftop />;
  if (id === "office") return <Office />;
  if (id === "corner") return <Corner />;
  if (id === "gym") return <Gym />;
  return <Commit />;
}
