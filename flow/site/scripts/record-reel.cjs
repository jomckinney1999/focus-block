/* eslint-disable @typescript-eslint/no-require-imports -- a plain Node script */
// Re-records the landing page reel from the live /reel page: video frames via the Chrome
// DevTools screencast, and the soundtrack straight from the synth's output.
//
//   npm run build && npx next start -p 3200        # in one terminal
//   node scripts/record-reel.cjs /tmp/reel          # needs Playwright + Chromium
//   then run the ffmpeg lines this script prints (they mix, normalize and mux to reel.mp4)
const { chromium } = require('playwright');
const fs = require('fs');
const dir = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:3200/reel?record&audio', { waitUntil: 'networkidle' });
  await p.evaluate(async () => {
    await Promise.all(['/scenes/dusk.jpg', '/scenes/office.jpg'].map((s) => new Promise((r) => { const i = new Image(); i.onload = r; i.onerror = r; i.src = s; })));
    await document.fonts.ready;
  });
  const cdp = await p.context().newCDPSession(p);
  const frames = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1280, maxHeight: 720, everyNthFrame: 1 });
  await p.waitForTimeout(400);
  await p.evaluate(() => window.__startReel());
  await p.waitForFunction(() => window.__reelDone === true, null, { timeout: 90000, polling: 100 });
  await p.waitForTimeout(150);
  await cdp.send('Page.stopScreencast');
  const { beat0, audioAt } = await p.evaluate(() => ({ beat0: window.__beat0At, audioAt: window.__audioAt }));
  const audio = await p.evaluate(() => (window.__stopAudio ? window.__stopAudio() : null));

  const keep = frames.filter((f) => f.t >= beat0 - 0.02);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(`${dir}/frames`, { recursive: true });
  let list = '';
  keep.forEach((f, i) => {
    const name = `f${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(`${dir}/frames/${name}`, Buffer.from(f.data, 'base64'));
    const dur = i + 1 < keep.length ? keep[i + 1].t - f.t : 1 / 30;
    list += `file '${name}'\nduration ${dur.toFixed(4)}\n`;
  });
  list += `file 'f${String(keep.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${dir}/frames/list.txt`, list);
  const span = keep[keep.length - 1].t - keep[0].t;
  console.log(`frames ${keep.length}, span ${span.toFixed(1)}s, avg fps ${(keep.length / span).toFixed(1)}`);
  if (audio) {
    fs.writeFileSync(`${dir}/audio.webm`, Buffer.from(audio, 'base64'));
    const offset = Math.max(0, beat0 - audioAt).toFixed(3);
    console.log(`audio starts ${offset}s before the first frame`);
    console.log(`\ncd ${dir}/frames && ffmpeg -y -f concat -safe 0 -i list.txt -ss ${offset} -i ../audio.webm \\
  -vf "fps=30,format=yuv420p" -c:v libx264 -preset slow -crf 22 \\
  -af "loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=in:d=0.3" -c:a aac -b:a 192k -ar 48000 \\
  -shortest -movflags +faststart ../reel.mp4`);
  }
  await b.close();
})();
