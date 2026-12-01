// Builds one lesson clip:  node build.mjs lesson-01 --draft | --preview | --final [--stills=auto | --stills=3,20,45] [--no-video]
//   1. narration: one audio file per step with per-word timings, cached by text in video/audio-cache
//   2. timeline:  step and word times come from the real audio, so visuals can follow single words
//   3. frames:    the lesson page is drawn frame by frame in headless Edge
//   4. encode:    frames + narration -> MP4, copied into the site with cues, a poster and a build report
//
// Every build says what kind it is; with none of the three the build stops and prints the usage line.
//
// --final   The finished clip: the paid voice, published into site/media. The only kind that spends credits.
// --draft   Thai narration uses the free edge-tts voice even when a Paxa key is set, so no credits
//           are spent. A draft is for checking pictures and timing: it never writes into site/media.
// --preview A draft that is put into site/media, with a report that says it is a draft, so the page
//           of a lesson that is not released yet can be tried with its clip. It never replaces a
//           finished clip: the build stops if site/media already holds one for the lesson.
//
// --stills=auto  Stills for checking a clip without picking times by hand: one just before the end of every
//           scene and one in the middle of every think beat, plus contact sheets (out/<lesson>/stills/sheet-N.jpg).
//
// Every run writes out/<lesson>/report.json: what was built, from which sources, with which voice.
// A build that publishes its clip also publishes it as site/media/<lesson>.report.json.
//
// script.json steps:  { "say": "...", "voice": "en"?, "pause": seconds? }   spoken step
//                     { "think": seconds }                                   silent beat for the learner
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ffmpegPath from 'ffmpeg-static';
import { chromium } from 'playwright-core';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
// SITE_MEDIA_DIR lets the build tests publish into a throwaway folder instead of the real site.
const SITE_MEDIA = process.env.SITE_MEDIA_DIR || path.join(ROOT, '..', 'site', 'media');
const PYTHON = path.join(ROOT, '.venv', 'Scripts', 'python.exe');

const FPS = 30;
const SAMPLE_RATE = 48000;

// Optional settings live in video/.env (KEY=value lines). The file is read here and never printed.
//   PAXA_API_KEY   turns the Thai narration over to Paxa Labs (paxalabs.com); without it Thai uses edge-tts
//   PAXA_VOICE     Paxa voice id, default "thongek"
//   PAXA_RPM       requests per minute allowed on your Paxa plan, default 10 (the free tier)
//   PAXA_API_URL   Paxa endpoint, default https://api.paxalabs.com/v1/tts (the build tests use a local server)
const envPath = path.join(ROOT, '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && m[2] && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const PAXA_KEY = process.env.PAXA_API_KEY || '';
const PAXA_URL = process.env.PAXA_API_URL || 'https://api.paxalabs.com/v1/tts';
const PAXA_MIN_INTERVAL_MS = Math.ceil(60000 / (+process.env.PAXA_RPM || 10)) + 500;

const USAGE = 'usage: node build.mjs <lesson folder, such as lesson-02> --draft | --preview | --final [--stills=auto | --stills=3,20,45] [--no-video]';
function stopWithUsage(why) {
  console.error(`${USAGE}\n${why}`);
  process.exit(1);
}
// The lesson is always named: a bare "node build.mjs" must not rebuild a finished lesson by default.
const lesson = process.argv[2];
const flags = process.argv.slice(3);
if (!lesson || lesson.startsWith('-') || !fs.existsSync(path.join(ROOT, lesson, 'script.json'))) {
  const why = !lesson ? 'No lesson was named.'
    : lesson.startsWith('-') ? `The lesson name comes first; "${lesson}" is an option.`
      : `video/${lesson}/script.json does not exist.`;
  stopWithUsage(why);
}
// The kind of build is always named too. --final spends credits and publishes a finished clip,
// so it is never what happens when a flag is forgotten.
const kinds = ['--draft', '--preview', '--final'].filter((f) => flags.includes(f));
if (!kinds.length || (kinds.includes('--final') && kinds.length > 1)) {
  const why = kinds.length ? '--final cannot be combined with --draft or --preview.'
    : 'Say what kind of build: --draft (pictures and timing, free voice, nothing published), --preview (a draft put into the site) or --final (the finished clip, paid voice).';
  stopWithUsage(why);
}
const stillsFlag = flags.find((f) => f.startsWith('--stills='));
const noVideo = flags.includes('--no-video');
const preview = flags.includes('--preview');
const draft = preview || flags.includes('--draft');

// A preview may only replace another draft. A clip with a finished report, or with no report
// at all (its origin is unknown), stays. Checked first, before any time is spent on rendering.
if (preview) {
  let inSite = null;
  try { inSite = JSON.parse(fs.readFileSync(path.join(SITE_MEDIA, `${lesson}.report.json`), 'utf8')); } catch (e) { /* no report */ }
  // A fresh copy of the project has the reports but not the clips (they are not kept in git),
  // so the report alone decides; a clip with no report is of unknown origin and stays too.
  const clipThere = fs.existsSync(path.join(SITE_MEDIA, `${lesson}.mp4`));
  if (inSite ? inSite.draft !== true : clipThere) {
    console.error(`BUILD STOPPED: site/media already holds a finished clip for ${lesson}, and a preview never replaces a finished clip. `
      + 'Nothing was built. Use --draft to check pictures and timing without publishing.');
    process.exit(1);
  }
}

// A finished clip is narrated by the paid voice. Without a key the build would fall back to the
// free voice and publish that as finished, over the clip that is in the site.
if (!draft && !PAXA_KEY) {
  console.error('BUILD STOPPED: no PAXA_API_KEY in video/.env, and a finished build is narrated by the paid voice. Nothing was built. '
    + 'Use --preview for a draft with the free voice in the site, or --draft to check pictures and timing.');
  process.exit(1);
}

// The Thai voice is picked once, here, and never changes during a build.
const VOICES = {
  th: PAXA_KEY && !draft
    ? { provider: 'paxa', name: process.env.PAXA_VOICE || 'thongek', model: 'paxa-tts-flash-v2', speed: 1 }
    : { provider: 'edge', name: 'th-TH-NiwatNeural', rate: '+0%' },
  en: { provider: 'edge', name: 'en-GB-SoniaNeural', rate: '-12%' },
};
const voiceNote = preview ? ' (draft: free voice, published as a preview)'
  : draft ? ' (draft: free voice, nothing will be published)' : PAXA_KEY ? '' : ' (no PAXA_API_KEY in video/.env)';
console.log(`Thai voice: ${VOICES.th.provider} ${VOICES.th.name}${voiceNote}`);
const LEAD = 0.7;        // silence at the start of a scene
const GAP = 0.55;        // silence after a spoken step, unless the step sets "pause"
const THINK_GAP = 0.35;  // silence after a think beat
const TAIL = 0.6;        // extra hold at the end of a scene

const lessonDir = path.join(ROOT, lesson);
// Kept outside out/ on purpose: out/ can be deleted at any time, paid narration must survive that.
const cacheDir = path.join(ROOT, 'audio-cache');
const outDir = path.join(ROOT, 'out', lesson);
fs.mkdirSync(cacheDir, { recursive: true });
fs.mkdirSync(outDir, { recursive: true });

function run(cmd, args) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} failed (${r.status}): ${(r.stderr || '').slice(-600)}`);
  return r;
}

// ---- 1. narration -------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const paxa = { calls: 0, credits: 0, last: 0 };
let newSentences = 0; // sentences generated in this run, by either voice service

// Stops the build on a problem with the paid voice. Carrying on with the free voice would put two voices in one lesson.
const stopOnVoice = (what) => {
  console.error(`BUILD STOPPED: ${what}. `
    + 'No clip was published and the voice was not switched to edge-tts. '
    + 'Sentences generated before this one stay in video/audio-cache, so the next run only pays for the rest.');
  process.exit(1);
};

// One sentence through Paxa Labs. Asks for word timings, so the reply is JSON holding
// the audio file as base64 plus {text, start, end} spans. Paced to stay under the plan's rate limit.
async function paxaSpeak(text, voice, mp3, json) {
  for (let attempt = 1; ; attempt++) {
    const wait = paxa.last + PAXA_MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await sleep(wait);
    paxa.last = Date.now();
    let res;
    try {
      res = await fetch(PAXA_URL, {
        method: 'POST',
        headers: { Authorization: `Bearer ${PAXA_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voice: voice.name, model: voice.model, format: 'mp3', timestamps: 'word', speed: voice.speed }),
      });
    } catch (e) {
      stopOnVoice(`Paxa Labs could not be reached (${e.message})`);
    }
    if (res.status === 429 && attempt <= 5) { await sleep((+res.headers.get('retry-after') || 10) * 1000); continue; }
    if (!res.ok) {
      const detail = (await res.text()).replace(/\s+/g, ' ').slice(0, 300);
      stopOnVoice(`Paxa Labs answered HTTP ${res.status} (${detail})`);
    }
    const body = await res.json();
    if (!body.audio || !body.timing || !Array.isArray(body.timing.spans)) throw new Error('Paxa TTS reply has no audio or no word timing');
    fs.writeFileSync(mp3, Buffer.from(body.audio, 'base64'));
    fs.writeFileSync(json, JSON.stringify(body.timing.spans.map((s) => ({ t: s.start, d: s.end - s.start, w: s.text }))));
    paxa.calls++;
    paxa.credits += +res.headers.get('x-credits-charged') || 0;
    return;
  }
}

async function speak(text, voiceKey) {
  const voice = VOICES[voiceKey];
  if (!voice) throw new Error(`unknown voice "${voiceKey}"`);
  const identity = voice.provider === 'paxa'
    ? `paxa|${voice.name}|${voice.model}|${voice.speed}|${text}`
    : `words|${voice.name}|${voice.rate}|${text}`;
  const key = crypto.createHash('sha1').update(identity).digest('hex').slice(0, 14);
  const mp3 = path.join(cacheDir, key + '.mp3');
  const json = path.join(cacheDir, key + '.json');
  const pcm = path.join(cacheDir, key + '.pcm');
  if (!fs.existsSync(mp3) || fs.statSync(mp3).size < 1000 || !fs.existsSync(json)) {
    if (voice.provider === 'paxa') {
      await paxaSpeak(text, voice, mp3, json);
    } else {
      const txt = path.join(cacheDir, key + '.txt');
      fs.writeFileSync(txt, text, 'utf8');
      let lastError;
      for (let attempt = 1; attempt <= 3; attempt++) {
        try { run(PYTHON, [path.join(ROOT, 'tts.py'), txt, voice.name, voice.rate, mp3, json]); lastError = null; break; }
        catch (e) { lastError = e; }
      }
      if (lastError) throw lastError;
    }
    newSentences++;
    if (fs.existsSync(pcm)) fs.unlinkSync(pcm);
  }
  if (!fs.existsSync(pcm)) {
    run(ffmpegPath, ['-y', '-loglevel', 'error', '-i', mp3, '-f', 's16le', '-ac', '1', '-ar', String(SAMPLE_RATE), pcm]);
  }
  // The voice service pads every clip with about a second of silence. Trim it so the
  // pauses between sentences are the ones set by GAP, LEAD, TAIL and "pause".
  const raw = fs.readFileSync(pcm);
  const total = raw.length / 2;
  const QUIET = 200;
  let first = 0;
  while (first < total && Math.abs(raw.readInt16LE(first * 2)) < QUIET) first++;
  let last = total - 1;
  while (last > first && Math.abs(raw.readInt16LE(last * 2)) < QUIET) last--;
  const from = Math.max(0, first - Math.round(0.04 * SAMPLE_RATE));
  const to = Math.min(total, last + Math.round(0.12 * SAMPLE_RATE));
  const shift = from / SAMPLE_RATE;
  const words = JSON.parse(fs.readFileSync(json, 'utf8')).map((w) => ({ t: Math.max(0, w.t - shift), w: w.w }));
  return { data: raw.subarray(from * 2, to * 2), seconds: (to - from) / SAMPLE_RATE, words };
}

// Split a sentence into the pieces the caption lights up one by one: each piece starts
// where a spoken word starts and runs to the next one, so spaces and punctuation are kept.
function captionParts(text, words, fallbackTime) {
  const lower = text.toLowerCase();
  const marks = [];
  let cursor = 0;
  for (const w of words) {
    const i = lower.indexOf(w.w.toLowerCase(), cursor);
    if (i < 0) continue; // the voice service rewrote this token; it stays inside the previous piece
    marks.push({ t: w.t, from: marks.length ? i : 0 });
    cursor = i + w.w.length;
  }
  if (!marks.length) return [[fallbackTime, text]];
  return marks.map((m, k) => [+m.t.toFixed(2), text.slice(m.from, k + 1 < marks.length ? marks[k + 1].from : text.length)]);
}

// The report's sourceHash covers the exact bytes of the two files a clip is made from.
const scriptBytes = fs.readFileSync(path.join(lessonDir, 'script.json'));
const sourceHash = crypto.createHash('sha256').update(scriptBytes).update(fs.readFileSync(path.join(lessonDir, 'index.html'))).digest('hex');
// Every clip is also drawn with video.css and engine.js: a change there makes every published clip stale.
const sharedHash = crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'video.css'))).update(fs.readFileSync(path.join(ROOT, 'engine.js'))).digest('hex');
const script = JSON.parse(scriptBytes.toString('utf8'));
const timeline = { id: script.id, title: script.title, fps: FPS, scenes: [] };
const cues = [];
const placements = [];
let clock = 0;
let spoken = 0, thinking = 0;

for (const scene of script.scenes) {
  const sc = { id: scene.id, start: +clock.toFixed(3), steps: [] };
  clock += LEAD;
  for (const step of scene.steps) {
    if (step.think) {
      sc.steps.push({ start: +clock.toFixed(3), end: +(clock + step.think).toFixed(3), words: [] });
      clock += step.think + (step.pause ?? THINK_GAP);
      thinking += step.think;
      continue;
    }
    const voiceKey = step.voice || 'th';
    const audio = await speak(step.say, voiceKey);
    const start = clock;
    const end = start + audio.seconds;
    const words = audio.words.map((w) => ({ t: +(start + w.t).toFixed(3), w: w.w }));
    sc.steps.push({ start: +start.toFixed(3), end: +end.toFixed(3), words });
    cues.push({ start: +start.toFixed(2), end: +end.toFixed(2), text: step.say, lang: voiceKey, parts: captionParts(step.say, words, +start.toFixed(2)) });
    placements.push({ data: audio.data, at: Math.round(start * SAMPLE_RATE) });
    clock = end + (step.pause ?? GAP);
    spoken++;
  }
  clock += TAIL;
  sc.end = +clock.toFixed(3);
  timeline.scenes.push(sc);
}
timeline.duration = +clock.toFixed(3);
console.log(`narration: ${spoken} spoken steps, ${thinking}s of think beats, clip length ${timeline.duration.toFixed(1)}s`);
if (paxa.calls) console.log(`Paxa Labs: ${paxa.calls} new sentences generated, ${paxa.credits.toFixed(2)} credits charged`);

// ---- 2. timeline + narration track --------------------------------------
fs.writeFileSync(path.join(lessonDir, 'timeline.js'), 'window.TIMELINE = ' + JSON.stringify(timeline) + ';\n');

const totalSamples = Math.ceil(timeline.duration * SAMPLE_RATE);
const track = Buffer.alloc(totalSamples * 2);
for (const p of placements) p.data.copy(track, p.at * 2);
const wavPath = path.join(outDir, 'narration.wav');
const header = Buffer.alloc(44);
header.write('RIFF', 0); header.writeUInt32LE(36 + track.length, 4); header.write('WAVE', 8);
header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
header.writeUInt32LE(SAMPLE_RATE, 24); header.writeUInt32LE(SAMPLE_RATE * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
header.write('data', 36); header.writeUInt32LE(track.length, 40);
fs.writeFileSync(wavPath, Buffer.concat([header, track]));

// ---- 3. frames ----------------------------------------------------------
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
await page.goto(pathToFileURL(path.join(lessonDir, 'index.html')).href + '?render=1');
await page.evaluate(async () => { await Promise.all([...document.fonts].map((f) => f.load())); await document.fonts.ready; });
if (pageErrors.length) { await browser.close(); throw new Error('lesson page error: ' + pageErrors.join(' | ')); }

// Content that runs past the scene's safe area is a layout bug: report it instead of shipping it.
const SAFE_RIGHT = 1920 - 120, SAFE_BOTTOM = 1080 - 40;
const overflow = await page.evaluate(([safeRight, safeBottom]) => [...document.querySelectorAll('.scene')].flatMap((sc) => {
  let right = 0, bottom = 0;
  for (const el of sc.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    right = Math.max(right, r.right); bottom = Math.max(bottom, r.bottom);
  }
  const out = [];
  if (right > safeRight) out.push(`${sc.id}: content reaches x=${Math.round(right)}, safe area ends at ${safeRight}`);
  if (bottom > safeBottom) out.push(`${sc.id}: content reaches y=${Math.round(bottom)}, safe area ends at ${safeBottom}`);
  return out;
}), [SAFE_RIGHT, SAFE_BOTTOM]);
overflow.forEach((line) => console.log('WARNING', line));

// The times to take stills at, with a label each. "auto": just before the tail of every scene,
// when all of it is on screen, and the middle of every think beat, when the answer must not be
// showing yet. Think beats are the script's { think } steps; the timeline holds the same steps
// in the same order.
function pickStills(asked) {
  if (asked !== 'auto') return asked.split(',').map((t) => ({ t: Number(t), label: '' }));
  return timeline.scenes.flatMap((sc, i) => [
    ...script.scenes[i].steps.flatMap((step, j) => (step.think ? [{ t: (sc.steps[j].start + sc.steps[j].end) / 2, label: `${sc.id} think` }] : [])),
    { t: sc.end - TAIL - 0.1, label: `${sc.id} end` },
  ]).map((p) => ({ ...p, t: +p.t.toFixed(1) }));
}

// Contact sheets: nine stills to an image, each with its time and what it shows, so a whole
// clip can be looked over in two or three pictures. The full-size stills stay beside them.
async function writeSheets(shots, dir) {
  const sheet = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  for (let n = 0; n * 9 < shots.length; n++) {
    const tiles = shots.slice(n * 9, n * 9 + 9)
      .map((s) => `<figure><img src="data:image/jpeg;base64,${s.image.toString('base64')}"><figcaption>${s.t} s &nbsp; ${s.label}</figcaption></figure>`).join('');
    await sheet.setContent(`<style>body{margin:0;background:#14213D;color:#fff;font:600 22px sans-serif;display:grid;grid-template-columns:repeat(3,640px)}figure{margin:0}img{display:block;width:640px;height:360px}figcaption{padding:4px 10px 8px}</style>${tiles}`);
    const file = path.join(dir, `sheet-${n + 1}.jpg`);
    await sheet.screenshot({ path: file, type: 'jpeg', quality: 82, fullPage: true });
    console.log('sheet', file);
  }
  await sheet.close();
}

if (stillsFlag) {
  const dir = path.join(outDir, 'stills');
  // Start empty: stills and sheets of an earlier run would pass for the current ones.
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const asked = stillsFlag.split('=')[1];
  const shots = [];
  for (const pick of pickStills(asked)) {
    if (shots.some((s) => s.t === pick.t)) continue;
    await page.evaluate((ms) => window.renderAt(ms), pick.t * 1000);
    const file = path.join(dir, `t${pick.t.toFixed(1).padStart(6, '0')}.jpg`); // t0012.0.jpg: a listing sorts by time
    const image = await page.screenshot({ path: file, type: 'jpeg', quality: 80 });
    shots.push({ ...pick, image });
    console.log(('still ' + file + ' ' + pick.label).trim());
  }
  if (asked === 'auto') await writeSheets(shots, dir);
}

let published = false;
if (!noVideo) {
  // A draft render keeps its own name, so it never replaces the last real render in out/.
  const mp4 = path.join(outDir, draft ? `${lesson}.draft.mp4` : `${lesson}.mp4`);
  const ff = spawn(ffmpegPath, [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-i', wavPath,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', mp4,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffErr = '';
  ff.stderr.on('data', (d) => { ffErr += d; });

  const totalFrames = Math.ceil(timeline.duration * FPS);
  let lastSig = null, lastShot = null, shots = 0;
  const started = Date.now();
  for (let f = 0; f < totalFrames; f++) {
    const sig = await page.evaluate((ms) => window.renderAt(ms), (f * 1000) / FPS);
    if (sig !== lastSig) { lastShot = await page.screenshot({ type: 'jpeg', quality: 93 }); lastSig = sig; shots++; }
    if (!ff.stdin.write(lastShot)) await once(ff.stdin, 'drain');
    if (f % 1500 === 0) console.log(`frame ${f}/${totalFrames}`);
  }
  ff.stdin.end();
  const [code] = await once(ff, 'close');
  if (code !== 0) { await browser.close(); throw new Error('ffmpeg encode failed: ' + ffErr.slice(-800)); }
  console.log(`encoded ${totalFrames} frames (${shots} distinct) in ${((Date.now() - started) / 1000).toFixed(0)}s`);

  // ---- 4. publish into the site (a draft only as a preview) ----
  if (draft && !preview) {
    console.log('draft clip', mp4, '(not published)');
  } else {
    fs.mkdirSync(SITE_MEDIA, { recursive: true });
    fs.copyFileSync(mp4, path.join(SITE_MEDIA, `${lesson}.mp4`));
    await page.evaluate((ms) => window.renderAt(ms), 4200);
    await page.screenshot({ path: path.join(SITE_MEDIA, `${lesson}.jpg`), type: 'jpeg', quality: 88 });
    fs.writeFileSync(path.join(SITE_MEDIA, `${lesson}.cues.js`),
      `window.CLIP_CUES = ${JSON.stringify(cues)};\nwindow.CLIP_DURATION = ${timeline.duration};\n` +
      // scene id -> [start, end] seconds, so the lesson page can play the clip one section at a time
      `window.CLIP_SCENES = ${JSON.stringify(Object.fromEntries(timeline.scenes.map((sc) => [sc.id, [sc.start, sc.end]])))};\n`);
    published = true;
    console.log(preview ? 'published as a preview' : 'published', path.join(SITE_MEDIA, `${lesson}.mp4`), (fs.statSync(mp4).size / 1e6).toFixed(1) + ' MB');
  }
}
await browser.close();

// ---- 5. report ----------------------------------------------------------
// In the site it is the last file written, so a published report always describes a clip
// whose mp4, poster and cues are already in place.
const reportJson = JSON.stringify({
  lesson,
  draft,
  sourceHash,
  sharedHash,
  voices: Object.fromEntries(Object.entries(VOICES).map(([key, v]) => [key, { provider: v.provider, name: v.name }])),
  duration: timeline.duration,
  scenes: timeline.scenes.map((sc) => sc.id),
  warnings: overflow,
  newSentences,
  creditsCharged: +paxa.credits.toFixed(2),
  builtAt: new Date().toISOString(),
}, null, 2) + '\n';
fs.writeFileSync(path.join(outDir, 'report.json'), reportJson);
console.log(`report ${path.join(outDir, 'report.json')}${draft ? ' (draft)' : ''}`);
if (published) {
  fs.writeFileSync(path.join(SITE_MEDIA, `${lesson}.report.json`), reportJson);
  console.log('published', path.join(SITE_MEDIA, `${lesson}.report.json`));
}
