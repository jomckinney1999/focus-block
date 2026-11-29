// Re-records the landing page reel (public/media/reel.mp4) from the live /reel page.
//
//   npm run build && npx next start -p 3200      # in one terminal
//   node scripts/record-reel.cjs /tmp/reel       # needs Playwright + Chromium
//   cd /tmp/reel && ffmpeg -f concat -safe 0 -i list.txt -vf "fps=30,format=yuv420p" \
//     -c:v libx264 -preset slow -crf 24 -movflags +faststart -an ../reel.mp4
//   ffmpeg -ss 4.2 -i /tmp/reel.mp4 -frames:v 1 -q:v 3 public/media/reel-poster.jpg
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:3200/reel?record', { waitUntil: 'networkidle' });
  // warm the image + video cache
  await p.evaluate(async () => {
    await Promise.all(['/scenes/dusk.jpg', '/scenes/office.jpg'].map((s) => new Promise((r) => { const i = new Image(); i.onload = r; i.onerror = r; i.src = s; })));
    await document.fonts.ready;
  });
  const cdp = await p.context().newCDPSession(p);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
  await p.waitForTimeout(400);
  const t0 = Date.now() / 1000;
  await p.evaluate(() => window.__startReel());
  await p.waitForFunction(() => window.__reelDone === true, null, { timeout: 60000, polling: 100 });
  await p.waitForTimeout(150);
  await cdp.send('Page.stopScreencast');
  const keep = frames.filter((f) => f.t >= t0 - 0.05);
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  let list = '';
  keep.forEach((f, i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(`${dir}/${name}`, Buffer.from(f.data, 'base64'));
    const dur = i + 1 < keep.length ? keep[i + 1].t - f.t : 1 / 30;
    list += `file '${name}'\nduration ${dur.toFixed(4)}\n`;
  });
  list += `file 'f${String(keep.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${dir}/list.txt`, list);
  const span = keep[keep.length - 1].t - keep[0].t;
  console.log(`frames ${keep.length}, span ${span.toFixed(1)}s, avg fps ${(keep.length / span).toFixed(1)}`);
  // worst gaps
  const gaps = keep.slice(1).map((f, i) => f.t - keep[i].t).sort((a, b) => b - a).slice(0, 5).map((g) => g.toFixed(3));
  console.log('largest gaps', gaps.join(' '));
  await b.close();
})();
