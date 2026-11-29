"use client";

import { useEffect, useRef } from "react";

export type ParticleKind = "rain" | "glass" | "snow" | "dust" | "fireflies" | "embers" | "stars";
/** A region of the canvas, as fractions (0–1) of its width and height. */
export type Area = { x: number; y: number; w: number; h: number };

const BASE: Record<ParticleKind, number> = { rain: 240, glass: 130, snow: 150, dust: 80, fireflies: 28, embers: 70, stars: 160 };
const FULL: Area = { x: 0, y: 0, w: 1, h: 1 };
const rand = (a: number, b: number) => a + Math.random() * (b - a);

type P = { x: number; y: number; r: number; v: number; a: number; ph: number; vx: number; vy: number; life: number };
type Splash = { x: number; t: number };
type Trail = { x: number; y: number; r: number; life: number };

/**
 * Lightweight 2D particle layer (rain, snow, fireflies…). ~30 fps, pauses in hidden tabs,
 * draws one still frame for reduced motion. Positions are kept as fractions so resizing is free.
 */
export function Particles({ kind, amount = 0.5, area, ground, className }: {
  kind: ParticleKind; amount?: number; area?: Area; ground?: number; className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<Area>(area ?? FULL);
  const groundRef = useRef<number | undefined>(ground);
  useEffect(() => { areaRef.current = area ?? FULL; groundRef.current = ground; }, [area, ground]);

  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let W = 0, H = 0;
    const resize = () => {
      W = c.clientWidth; H = c.clientHeight;
      if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) {
        c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const n = Math.max(6, Math.round(BASE[kind] * (0.25 + amount * 1.5)));

    const make = (fresh: boolean): P => {
      const p: P = { x: Math.random(), y: Math.random(), r: 1, v: 0, a: 1, ph: rand(0, 6.28), vx: 0, vy: 0, life: rand(2, 9) };
      switch (kind) {
        case "rain": p.r = rand(0.025, 0.06); p.v = rand(1.3, 2.1); p.a = rand(0.12, 0.38); if (!fresh) p.y = -p.r; break;
        case "glass": p.r = rand(1.2, 4.2); p.life = rand(4, 16); break;
        case "snow": p.r = rand(0.8, 3.4); p.v = rand(0.025, 0.08) * (0.6 + p.r / 3); p.a = rand(0.45, 0.95); if (!fresh) p.y = -0.02; break;
        case "dust": p.r = rand(0.5, 1.8); p.vx = rand(-0.006, 0.006); p.vy = rand(-0.008, 0.004); p.v = rand(0.4, 1.4); break;
        case "fireflies": p.y = rand(0.35, 1); p.v = rand(0.5, 1.4); p.vx = rand(-0.02, 0.02); p.vy = rand(-0.02, 0.02); break;
        case "embers": p.y = fresh ? rand(0.3, 1.05) : rand(1, 1.08); p.vy = -rand(0.05, 0.16); p.vx = rand(-0.02, 0.02); p.r = rand(0.7, 2.2); p.v = rand(3, 9); break;
        case "stars": p.y = rand(0, 0.7); p.r = rand(0.4, 1.5); p.v = rand(0.3, 1.6); break;
      }
      return p;
    };
    const ps: P[] = Array.from({ length: n }, () => make(true));
    const splashes: Splash[] = [];
    const sliders: P[] = [];
    const trails: Trail[] = [];
    const streaks = kind === "glass" ? Array.from({ length: 50 }, () => make(true)).map((p) => ({ ...p, r: rand(0.04, 0.09), v: rand(0.9, 1.5), a: rand(0.04, 0.09) })) : [];
    let shoot = { t: -1, x: 0, y: 0 };
    let nextSlide = 0;
    let time = 0;

    const step = (dt: number) => {
      time += dt;
      const ar = areaRef.current;
      const aspect = (ar.w * W) / Math.max(1, ar.h * H);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        switch (kind) {
          case "rain":
            p.y += p.v * dt; p.x += 0.16 * p.v * dt / aspect;
            if (p.y > 1) {
              if (groundRef.current !== undefined && p.a > 0.26 && splashes.length < 60) splashes.push({ x: p.x, t: 0 });
              ps[i] = make(false); ps[i].x = rand(-0.1, 1);
            }
            break;
          case "glass":
            p.life -= dt;
            if (p.life < 0) ps[i] = make(true);
            break;
          case "snow":
            p.y += p.v * dt; p.x += Math.sin(time * 0.7 + p.ph) * 0.012 * dt;
            if (p.y > 1.02) { ps[i] = make(false); }
            break;
          case "dust":
            p.x += p.vx * dt; p.y += p.vy * dt + Math.sin(time * 0.3 + p.ph) * 0.002 * dt;
            if (p.x < -0.02) p.x = 1.02; if (p.x > 1.02) p.x = -0.02; if (p.y < -0.02) p.y = 1.02; if (p.y > 1.02) p.y = -0.02;
            break;
          case "fireflies":
            p.vx += rand(-0.03, 0.03) * dt; p.vy += rand(-0.03, 0.03) * dt;
            p.vx = Math.max(-0.03, Math.min(0.03, p.vx)); p.vy = Math.max(-0.025, Math.min(0.025, p.vy));
            p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.x < 0 || p.x > 1) p.vx *= -1; if (p.y < 0.3 || p.y > 1) p.vy *= -1;
            break;
          case "embers":
            p.y += p.vy * dt; p.x += (p.vx + Math.sin(time * 1.3 + p.ph) * 0.01) * dt; p.life -= dt;
            if (p.y < 0.15 || p.life < 0) ps[i] = make(false);
            break;
        }
      }
      if (kind === "rain") for (let i = splashes.length - 1; i >= 0; i--) { splashes[i].t += dt; if (splashes[i].t > 0.28) splashes.splice(i, 1); }
      if (kind === "glass") {
        for (const s of streaks) { s.y += s.v * dt; if (s.y > 1.1) { s.y = -0.1; s.x = Math.random(); } }
        nextSlide -= dt;
        if (nextSlide < 0 && sliders.length < 4 + amount * 4) {
          sliders.push({ ...make(true), y: rand(0, 0.5), r: rand(3, 5.5), v: 0.01 });
          nextSlide = rand(0.4, 1.6) / (0.5 + amount);
        }
        for (let i = sliders.length - 1; i >= 0; i--) {
          const s = sliders[i];
          s.v = Math.min(0.3, s.v + 0.05 * dt); s.y += s.v * dt; s.x += Math.sin(time * 2 + s.ph) * 0.002 * dt;
          if (Math.random() < 0.5) trails.push({ x: s.x + rand(-0.002, 0.002), y: s.y - 0.01, r: s.r * rand(0.25, 0.45), life: rand(2, 5) });
          if (s.y > 1.05) sliders.splice(i, 1);
        }
        for (let i = trails.length - 1; i >= 0; i--) { trails[i].life -= dt; if (trails[i].life < 0) trails.splice(i, 1); }
        if (trails.length > 400) trails.splice(0, trails.length - 400);
      }
      if (kind === "stars") {
        if (shoot.t < 0 && Math.random() < dt / 14) shoot = { t: 0, x: rand(0.3, 0.95), y: rand(0.05, 0.35) };
        if (shoot.t >= 0) { shoot.t += dt; if (shoot.t > 1.1) shoot.t = -1; }
      }
    };

    const drop = (X: number, Y: number, r: number, a = 1) => {
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(205,220,245,0.14)";
      ctx.beginPath(); ctx.arc(X, Y, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.28)"; ctx.lineWidth = Math.max(0.6, r * 0.35);
      ctx.beginPath(); ctx.arc(X, Y, r * 0.85, 0.3, 2.8); ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = Math.max(0.5, r * 0.25);
      ctx.beginPath(); ctx.arc(X, Y, r * 0.6, 3.6, 4.9); ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      resize();
      ctx.clearRect(0, 0, W, H);
      const ar = areaRef.current;
      const ax = ar.x * W, ay = ar.y * H, aw = ar.w * W, ah = ar.h * H;
      const px = (x: number) => ax + x * aw, py = (y: number) => ay + y * ah;
      const s = Math.min(W, H) / 900; // size scale
      ctx.save();
      ctx.beginPath(); ctx.rect(ax, ay, aw, ah); ctx.clip();
      switch (kind) {
        case "rain": {
          ctx.lineCap = "round";
          for (const p of ps) {
            ctx.strokeStyle = `rgba(185,202,232,${p.a})`; ctx.lineWidth = p.a > 0.3 ? 1.3 : 0.9;
            const X = px(p.x), Y = py(p.y), L = p.r * ah;
            ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X - 0.16 * L, Y - L); ctx.stroke();
          }
          if (groundRef.current !== undefined) {
            const gy = groundRef.current * H;
            for (const sp of splashes) {
              const k = sp.t / 0.28; ctx.strokeStyle = `rgba(200,215,240,${0.45 * (1 - k)})`; ctx.lineWidth = 1;
              ctx.beginPath(); ctx.ellipse(px(sp.x), gy, (2 + 9 * k) * s * 1.6, (1 + 2.5 * k) * s * 1.6, 0, Math.PI, 0); ctx.stroke();
            }
          }
          break;
        }
        case "glass": {
          ctx.strokeStyle = "rgba(190,205,235,1)"; ctx.lineWidth = 0.8;
          for (const st of streaks) { ctx.globalAlpha = st.a; ctx.beginPath(); ctx.moveTo(px(st.x), py(st.y)); ctx.lineTo(px(st.x) - 4, py(st.y) - st.r * ah); ctx.stroke(); }
          ctx.globalAlpha = 1;
          for (const t of trails) drop(px(t.x), py(t.y), t.r * s * 1.4, Math.min(1, t.life / 1.5));
          for (const p of ps) drop(px(p.x), py(p.y), p.r * s * 1.4, Math.min(1, p.life / 2, 1));
          for (const sl of sliders) drop(px(sl.x), py(sl.y), sl.r * s * 1.5);
          break;
        }
        case "snow":
          for (const p of ps) {
            const X = px(p.x), Y = py(p.y), r = p.r * s * 1.3;
            ctx.fillStyle = `rgba(255,255,255,${p.a * 0.25})`; ctx.beginPath(); ctx.arc(X, Y, r * 2.2, 0, 6.283); ctx.fill();
            ctx.fillStyle = `rgba(255,255,255,${p.a})`; ctx.beginPath(); ctx.arc(X, Y, r, 0, 6.283); ctx.fill();
          }
          break;
        case "dust":
          for (const p of ps) {
            const a = 0.15 + 0.55 * (0.5 + 0.5 * Math.sin(time * p.v + p.ph));
            const X = px(p.x), Y = py(p.y), r = p.r * s * 1.4;
            ctx.fillStyle = `rgba(255,236,200,${a * 0.25})`; ctx.beginPath(); ctx.arc(X, Y, r * 3, 0, 6.283); ctx.fill();
            ctx.fillStyle = `rgba(255,240,210,${a})`; ctx.beginPath(); ctx.arc(X, Y, r, 0, 6.283); ctx.fill();
          }
          break;
        case "fireflies":
          for (const p of ps) {
            const k = Math.pow(Math.max(0, Math.sin(time * p.v + p.ph)), 2);
            const X = px(p.x), Y = py(p.y);
            const g = ctx.createRadialGradient(X, Y, 0, X, Y, 14 * s * 1.5);
            g.addColorStop(0, `rgba(222,255,140,${0.55 * k})`); g.addColorStop(1, "rgba(222,255,140,0)");
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, Y, 14 * s * 1.5, 0, 6.283); ctx.fill();
            ctx.fillStyle = `rgba(245,255,200,${0.15 + 0.85 * k})`; ctx.beginPath(); ctx.arc(X, Y, 1.8 * s * 1.3, 0, 6.283); ctx.fill();
          }
          break;
        case "embers":
          for (const p of ps) {
            const fl = 0.55 + 0.45 * Math.sin(time * p.v + p.ph);
            const fade = Math.min(1, (p.y - 0.15) * 3);
            const X = px(p.x), Y = py(p.y), r = p.r * s * 1.3;
            ctx.fillStyle = `rgba(255,140,50,${0.22 * fl * fade})`; ctx.beginPath(); ctx.arc(X, Y, r * 3.5, 0, 6.283); ctx.fill();
            ctx.fillStyle = `rgba(255,${170 + Math.round(60 * fl)},90,${fl * fade})`; ctx.beginPath(); ctx.arc(X, Y, r, 0, 6.283); ctx.fill();
          }
          break;
        case "stars":
          for (const p of ps) {
            const a = 0.15 + 0.85 * Math.pow(0.5 + 0.5 * Math.sin(time * p.v + p.ph), 3);
            ctx.fillStyle = `rgba(235,240,255,${a})`; ctx.beginPath(); ctx.arc(px(p.x), py(p.y), p.r * s * 1.4, 0, 6.283); ctx.fill();
          }
          if (shoot.t >= 0) {
            const k = shoot.t / 1.1, X = px(shoot.x - k * 0.25), Y = py(shoot.y + k * 0.14);
            const g = ctx.createLinearGradient(X, Y, X + 0.08 * aw, Y - 0.045 * ah);
            g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - k)})`); g.addColorStop(1, "rgba(255,255,255,0)");
            ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + 0.08 * aw, Y - 0.045 * ah); ctx.stroke();
          }
          break;
      }
      ctx.restore();
    };

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw();
      const onResize = () => draw();
      window.addEventListener("resize", onResize);
      return () => window.removeEventListener("resize", onResize);
    }
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (document.hidden || now - last < 33) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [kind, amount]);

  return <canvas ref={ref} aria-hidden className={className} />;
}
