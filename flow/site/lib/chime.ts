/** A soft two-note bell for phase changes, in the tracks' key. */
export function chime(ctx: AudioContext | null, up: boolean) {
  if (!ctx || ctx.state !== "running") return;
  (up ? [74, 81] : [81, 74]).forEach((m, i) => {
    const t = ctx.currentTime + i * 0.22;
    for (const [mult, g] of [[1, 0.06], [2.76, 0.012]] as const) {
      const o = ctx.createOscillator();
      const gain = ctx.createGain();
      o.frequency.value = 440 * Math.pow(2, (m - 69) / 12) * mult;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(g, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(gain).connect(ctx.destination);
      o.start(t);
      o.stop(t + 2.5);
    }
  });
}
