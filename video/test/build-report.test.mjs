// Tests for the clip build (video/build.mjs): draft runs, stopping on a voice error, the build
// report and the kept audio cache. Every test runs the real build as a child process.
//
// No test reaches the real voice service or spends credits: the child process gets a fake key
// (variables that are already set win over video/.env), PAXA_API_URL points at a local stub
// server, and fixtures/build/local-fetch-only.mjs blocks any fetch that is not to 127.0.0.1.
// Nothing is written into the real site/media: builds that publish get SITE_MEDIA_DIR.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ffmpegPath from 'ffmpeg-static';

const VIDEO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_MEDIA = path.join(VIDEO, '..', 'site', 'media');
const CACHE = path.join(VIDEO, 'audio-cache');
const GUARD = path.join(VIDEO, 'test', 'fixtures', 'build', 'local-fetch-only.mjs');
const FAKE_KEY = 'test-key-not-real';
const FAKE_VOICE = 'test-voice';

// Runs `node build.mjs ...args` in video/ and resolves with its exit code and output.
// It is asynchronous on purpose: the stub server lives in this process and must keep answering.
function runBuild(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['build.mjs', ...args], {
      cwd: VIDEO,
      env: {
        ...process.env,
        PAXA_API_KEY: FAKE_KEY,
        PAXA_VOICE: FAKE_VOICE,
        PAXA_RPM: '600',
        NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --import=${pathToFileURL(GUARD).href}`.trim(),
        ...env,
      },
    });
    let stdout = '', stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stdout, stderr, output: stdout + stderr }));
  });
}

// A stand-in for the Paxa endpoint. `reply(request)` picks the answer; every request is recorded.
async function startStub(reply) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const request = { authorization: req.headers.authorization, body: Buffer.concat(chunks).toString('utf8') };
      requests.push(request);
      const { status, headers = {}, body } = reply(request);
      res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return {
    requests,
    url: `http://127.0.0.1:${server.address().port}/v1/tts`,
    close: () => new Promise((done) => { server.closeAllConnections(); server.close(done); }),
  };
}

// One scene whose only element is 1900px wide: 100px past the safe area, so every build of
// this page has exactly one warning to print and to report.
const TINY_PAGE = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><title>build test</title></head>
<body>
<div class="stage" id="stage">
  <section class="scene" id="only"><p data-step="0" style="position:absolute;left:0;top:0;margin:0;width:1900px;height:40px">test</p></section>
</div>
<script src="timeline.js"></script>
<script src="../engine.js"></script>
</body></html>
`;
const TINY_WARNING = 'only: content reaches x=1900, safe area ends at 1800';

// A throwaway lesson folder inside video/ (the build takes a folder name there), removed by remove().
function makeLesson(name, steps) {
  const dir = path.join(VIDEO, name);
  const out = path.join(VIDEO, 'out', name);
  const remove = () => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  };
  remove();
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'script.json'), JSON.stringify({ id: name, title: 'build test', scenes: [{ id: 'only', steps }] }));
  fs.writeFileSync(path.join(dir, 'index.html'), TINY_PAGE);
  return {
    name, dir, out, remove,
    media: path.join(out, 'site-media'), // passed as SITE_MEDIA_DIR; the build creates it when it publishes
    report: () => JSON.parse(fs.readFileSync(path.join(out, 'report.json'), 'utf8')),
  };
}

const listing = (dir) => fs.readdirSync(dir).sort().map((name) => {
  const s = fs.statSync(path.join(dir, name));
  return `${name} ${s.size} ${s.mtimeMs}`;
});

const sourceHashOf = (lessonDir) => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(lessonDir, 'script.json')))
  .update(fs.readFileSync(path.join(lessonDir, 'index.html')))
  .digest('hex');

// The hash of the two files every clip is drawn with: a change there makes every clip stale.
const sharedHashOf = () => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(VIDEO, 'video.css')))
  .update(fs.readFileSync(path.join(VIDEO, 'engine.js')))
  .digest('hex');

// The cache key the build has always used for a Paxa sentence. Paid narration is found again
// by this key, so the derivation must not change.
const paxaCacheKey = (text) => crypto.createHash('sha1')
  .update(`paxa|${FAKE_VOICE}|paxa-tts-flash-v2|1|${text}`).digest('hex').slice(0, 14);
const cachedFiles = (key) => ['.mp3', '.json', '.pcm']
  .flatMap((ext) => [path.join(CACHE, key + ext), path.join(VIDEO, 'out', 'audio-cache', key + ext)]);

const warningsPrinted = (stdout) => stdout.split(/\r?\n/).filter((l) => l.startsWith('WARNING ')).map((l) => l.slice('WARNING '.length));

describe('draft build of lesson-01 without video', () => {
  // Lesson 1's sentences are already cached for the edge voice (video/audio-cache), so this
  // build needs no network at all.
  const lessonDir = path.join(VIDEO, 'lesson-01');
  const timelinePath = path.join(lessonDir, 'timeline.js');
  const reportPath = path.join(VIDEO, 'out', 'lesson-01', 'report.json');
  let stub, run, report, mediaBefore, timelineBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    timelineBefore = fs.readFileSync(timelinePath); // the draft rewrites it with the draft voice's timings
    fs.rmSync(reportPath, { force: true });
    stub = await startStub(() => ({ status: 500, body: { error: 'the draft build must not call the voice service' } }));
    run = await runBuild(['lesson-01', '--draft', '--no-video'], { PAXA_API_URL: stub.url });
    report = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : null;
  }, { timeout: 180000 });

  after(async () => {
    fs.writeFileSync(timelinePath, timelineBefore);
    await stub.close();
  });

  test('exits 0 and prints that the Thai voice is the free one, as a draft', () => {
    assert.equal(run.code, 0, run.output);
    assert.match(run.stdout, /Thai voice: edge th-TH-NiwatNeural/);
    assert.match(run.stdout, /draft/i);
  });

  test('makes no Paxa request although a key is set', () => {
    assert.equal(stub.requests.length, 0);
  });

  test('writes a draft-marked report: edge voice, scenes in order, clip length, source hash', () => {
    assert.ok(report, 'video/out/lesson-01/report.json was not written');
    const script = JSON.parse(fs.readFileSync(path.join(lessonDir, 'script.json'), 'utf8'));
    assert.equal(report.lesson, 'lesson-01');
    assert.equal(report.draft, true);
    assert.deepEqual(report.voices.th, { provider: 'edge', name: 'th-TH-NiwatNeural' });
    assert.deepEqual(report.voices.en, { provider: 'edge', name: 'en-GB-SoniaNeural' });
    assert.equal(report.scenes.length, 11);
    assert.deepEqual(report.scenes, script.scenes.map((sc) => sc.id));
    assert.ok(report.duration > 0);
    assert.equal(report.sourceHash, sourceHashOf(lessonDir));
    assert.equal(report.sharedHash, sharedHashOf());
    assert.equal(new Date(report.builtAt).toISOString(), report.builtAt);
  });

  test('report lists the printed warnings and counts new sentences and credits as numbers', () => {
    assert.ok(report, 'video/out/lesson-01/report.json was not written');
    assert.ok(Array.isArray(report.warnings));
    assert.deepEqual(report.warnings, warningsPrinted(run.stdout));
    assert.equal(typeof report.newSentences, 'number');
    assert.equal(report.creditsCharged, 0);
  });

  test('changes nothing in site/media', () => {
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
  });
});

describe('Paxa answers 402 during a paid build', () => {
  const text = `ประโยคทดสอบ เสียงล้มเหลว ${Date.now()}`;
  let lesson, stub, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    lesson = makeLesson('zz-buildtest-402', [{ say: text }]);
    stub = await startStub(() => ({ status: 402, body: { error: { code: 'insufficient_credits', message: 'Not enough credits' } } }));
    run = await runBuild([lesson.name, '--final', '--no-video'], { PAXA_API_URL: stub.url });
  }, { timeout: 60000 });

  after(async () => {
    lesson.remove();
    await stub.close();
  });

  test('the request went to the stub, with the fake key', () => {
    assert.equal(stub.requests.length, 1, run.output);
    assert.equal(stub.requests[0].authorization, `Bearer ${FAKE_KEY}`);
    assert.equal(JSON.parse(stub.requests[0].body).text, text);
  });

  test('stops with exit code 1 and one message: the status, nothing published, voice not switched', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /402/);
    assert.match(run.output, /no clip was published/i);
    assert.match(run.output, /voice was not switched/i);
    assert.doesNotMatch(run.output, /^\s+at .+:\d+:\d+\)?\s*$/m, 'a stack trace is not a clear message');
  });

  test('changes nothing in site/media and caches no audio', () => {
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
    for (const file of cachedFiles(paxaCacheKey(text))) assert.ok(!fs.existsSync(file), `${file} should not exist`);
  });
});

describe('paid full build of a tiny lesson, with Paxa stubbed', () => {
  const text = `ประโยคทดสอบ สร้างคลิป ${Date.now()}`;
  const key = paxaCacheKey(text);
  let lesson, stub, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    lesson = makeLesson('zz-buildtest-paid', [{ say: text }]);
    const tone = spawnSync(ffmpegPath, ['-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.6',
      '-ac', '1', '-ar', '24000', '-b:a', '48k', '-f', 'mp3', 'pipe:1'], { maxBuffer: 1e7 });
    assert.equal(tone.status, 0, String(tone.stderr));
    stub = await startStub(() => ({
      status: 200,
      headers: { 'x-credits-charged': '2.5' },
      body: { audio: tone.stdout.toString('base64'), timing: { spans: [{ text: 'ประโยค', start: 0.05, end: 0.3 }] } },
    }));
    run = await runBuild([lesson.name, '--final'], { PAXA_API_URL: stub.url, SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(async () => {
    lesson.remove();
    for (const file of cachedFiles(key)) fs.rmSync(file, { force: true });
    await stub.close();
  });

  test('exits 0 after one request to the stub, with the fake key', () => {
    assert.equal(run.code, 0, run.output);
    assert.equal(stub.requests.length, 1);
    assert.equal(stub.requests[0].authorization, `Bearer ${FAKE_KEY}`);
  });

  test('keeps the new audio in video/audio-cache under the unchanged cache key', () => {
    assert.ok(fs.existsSync(path.join(CACHE, key + '.mp3')), `no ${key}.mp3 in video/audio-cache`);
    assert.ok(fs.existsSync(path.join(CACHE, key + '.json')), `no ${key}.json in video/audio-cache`);
  });

  test('publishes mp4, jpg and cues, then the report as the last file', () => {
    const published = ['.mp4', '.jpg', '.cues.js', '.report.json'].map((ext) => lesson.name + ext);
    assert.ok(fs.existsSync(lesson.media), 'nothing was published');
    assert.deepEqual(fs.readdirSync(lesson.media).sort(), [...published].sort());
    const time = (file) => fs.statSync(path.join(lesson.media, file)).mtimeMs;
    for (const file of published.slice(0, 3)) {
      assert.ok(time(lesson.name + '.report.json') >= time(file), `the report was written before ${file}`);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(lesson.media, lesson.name + '.report.json'), 'utf8')), lesson.report());
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore, 'the real site/media must not be touched by this test');
  });

  test('report: not a draft, Paxa voice, one new sentence, its credits, the printed warning', () => {
    const report = lesson.report();
    assert.equal(report.lesson, lesson.name);
    assert.equal(report.draft, false);
    assert.deepEqual(report.voices.th, { provider: 'paxa', name: FAKE_VOICE });
    assert.equal(report.newSentences, 1);
    assert.equal(report.creditsCharged, 2.5);
    assert.deepEqual(report.scenes, ['only']);
    assert.ok(report.duration > 0);
    assert.equal(report.sourceHash, sourceHashOf(lesson.dir));
    assert.equal(report.sharedHash, sharedHashOf());
    assert.deepEqual(report.warnings, [TINY_WARNING]);
    assert.deepEqual(warningsPrinted(run.stdout), [TINY_WARNING]);
  });
});

describe('draft render of a tiny lesson', () => {
  let lesson, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    // A think beat only: nothing is spoken, so no voice service is needed.
    lesson = makeLesson('zz-buildtest-draft', [{ think: 0.3 }]);
    run = await runBuild([lesson.name, '--draft'], { SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(() => lesson.remove());

  test('keeps the mp4 under video/out, marked as a draft, and publishes nothing', () => {
    assert.equal(run.code, 0, run.output);
    assert.ok(fs.existsSync(path.join(lesson.out, lesson.name + '.draft.mp4')), 'no draft mp4 under video/out');
    assert.ok(!fs.existsSync(lesson.media), 'a draft must not publish');
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
    assert.equal(lesson.report().draft, true);
  });
});

// --preview is a draft that is put into the site, so the page of a lesson that is still being
// written can be tried with its clip before any credits are spent.
describe('preview render of a tiny lesson', () => {
  let lesson, stub, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    // The first Thai sentence of lesson 1: already cached for the free voice, so no network is needed.
    const first = JSON.parse(fs.readFileSync(path.join(VIDEO, 'lesson-01', 'script.json'), 'utf8'))
      .scenes.flatMap((sc) => sc.steps).find((step) => step.say && !step.voice);
    lesson = makeLesson('zz-buildtest-preview', [{ say: first.say }]);
    stub = await startStub(() => ({ status: 500, body: { error: 'a preview must not call the voice service' } }));
    run = await runBuild([lesson.name, '--preview'], { PAXA_API_URL: stub.url, SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(async () => {
    lesson.remove();
    await stub.close();
  });

  test('is a draft: the free voice, no Paxa request although a key is set', () => {
    assert.equal(run.code, 0, run.output);
    assert.match(run.stdout, /Thai voice: edge th-TH-NiwatNeural/);
    assert.equal(stub.requests.length, 0);
  });

  test('publishes mp4, jpg and cues, then a report marked as a draft', () => {
    const published = ['.mp4', '.jpg', '.cues.js', '.report.json'].map((ext) => lesson.name + ext);
    assert.ok(fs.existsSync(lesson.media), 'nothing was published');
    assert.deepEqual(fs.readdirSync(lesson.media).sort(), [...published].sort());
    const report = JSON.parse(fs.readFileSync(path.join(lesson.media, lesson.name + '.report.json'), 'utf8'));
    assert.equal(report.draft, true);
    assert.deepEqual(report.voices.th, { provider: 'edge', name: 'th-TH-NiwatNeural' });
    assert.equal(report.creditsCharged, 0);
    assert.deepEqual(report, lesson.report());
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore, 'the real site/media must not be touched by this test');
  });

  test('a preview that is already in the site does not block the next one', async () => {
    const again = await runBuild([lesson.name, '--preview', '--no-video'], { PAXA_API_URL: stub.url, SITE_MEDIA_DIR: lesson.media });
    assert.equal(again.code, 0, again.output);
  });
});

describe('preview of a lesson whose finished clip is in the site', () => {
  const FINISHED = 'the finished clip';
  let lesson, run, before_;

  before(async () => {
    lesson = makeLesson('zz-buildtest-preview-kept', [{ think: 0.3 }]);
    fs.mkdirSync(lesson.media, { recursive: true });
    fs.writeFileSync(path.join(lesson.media, lesson.name + '.mp4'), FINISHED);
    fs.writeFileSync(path.join(lesson.media, lesson.name + '.report.json'), JSON.stringify({ lesson: lesson.name, draft: false }));
    before_ = listing(lesson.media);
    run = await runBuild([lesson.name, '--preview'], { SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(() => lesson.remove());

  test('stops with exit code 1 and says that the finished clip was kept', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /finished clip/i);
    assert.doesNotMatch(run.output, /^\s+at .+:\d+:\d+\)?\s*$/m, 'a stack trace is not a clear message');
  });

  test('renders nothing and leaves the published files as they were', () => {
    assert.ok(!fs.existsSync(path.join(lesson.out, lesson.name + '.draft.mp4')), 'a clip was rendered');
    assert.deepEqual(listing(lesson.media), before_);
    assert.equal(fs.readFileSync(path.join(lesson.media, lesson.name + '.mp4'), 'utf8'), FINISHED);
  });
});

describe('preview of a lesson whose published clip has no report', () => {
  let lesson, run;

  before(async () => {
    lesson = makeLesson('zz-buildtest-preview-unknown', [{ think: 0.3 }]);
    fs.mkdirSync(lesson.media, { recursive: true });
    fs.writeFileSync(path.join(lesson.media, lesson.name + '.mp4'), 'a clip from before reports existed');
    run = await runBuild([lesson.name, '--preview'], { SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(() => lesson.remove());

  test('stops too: a clip of unknown origin is not replaced by a draft', () => {
    assert.equal(run.code, 1, run.output);
    assert.equal(fs.readFileSync(path.join(lesson.media, lesson.name + '.mp4'), 'utf8'), 'a clip from before reports existed');
  });
});

// The state of a fresh copy of the project: clips are not kept in git, their reports are.
describe('preview of a lesson whose finished report is in the site without its clip', () => {
  let lesson, run, reportBefore;

  before(async () => {
    lesson = makeLesson('zz-buildtest-preview-noclip', [{ think: 0.3 }]);
    fs.mkdirSync(lesson.media, { recursive: true });
    reportBefore = JSON.stringify({ lesson: lesson.name, draft: false });
    fs.writeFileSync(path.join(lesson.media, lesson.name + '.report.json'), reportBefore);
    run = await runBuild([lesson.name, '--preview'], { SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(() => lesson.remove());

  test('stops: the finished report is not replaced by a draft one', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /finished clip/i);
    assert.deepEqual(fs.readdirSync(lesson.media), [lesson.name + '.report.json']);
    assert.equal(fs.readFileSync(path.join(lesson.media, lesson.name + '.report.json'), 'utf8'), reportBefore);
  });
});

describe('a finished build without a Paxa key', () => {
  let lesson, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    lesson = makeLesson('zz-buildtest-nokey', [{ think: 0.3 }]);
    // An empty variable counts as set, so the key in video/.env is not used.
    run = await runBuild([lesson.name, '--final'], { PAXA_API_KEY: '', SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 180000 });

  after(() => lesson.remove());

  test('stops before building: the free voice is never published as a finished clip', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /PAXA_API_KEY/);
    assert.match(run.output, /--preview/);
    assert.ok(!fs.existsSync(lesson.media), 'something was published');
    assert.ok(!fs.existsSync(path.join(lesson.out, lesson.name + '.mp4')), 'a clip was rendered');
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
  });
});

describe('the lesson to build must be named', () => {
  test('no argument: a usage message, and lesson 1 is not built by default', async () => {
    const mediaBefore = listing(SITE_MEDIA);
    const run = await runBuild([], { PAXA_API_KEY: '' });
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /usage: node build\.mjs/i);
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
  });

  test('a flag where the lesson name belongs, or a folder that is not a lesson, is refused the same way', async () => {
    for (const args of [['--preview', 'lesson-01'], ['lesson-99']]) {
      const run = await runBuild(args, { PAXA_API_KEY: '' });
      assert.equal(run.code, 1, args.join(' ') + '\n' + run.output);
      assert.match(run.output, /usage: node build\.mjs/i, args.join(' '));
      assert.doesNotMatch(run.output, /^\s+at .+:\d+:\d+\)?\s*$/m, 'a stack trace is not a clear message');
    }
  });
});

describe('the voice service cannot be reached during a paid build', () => {
  const text = `ประโยคทดสอบ ต่อเครือข่ายไม่ได้ ${Date.now()}`;
  let lesson, run;

  before(async () => {
    lesson = makeLesson('zz-buildtest-offline', [{ say: text }]);
    // Nothing listens on port 1 of this machine, so the request fails at once.
    run = await runBuild([lesson.name, '--final', '--no-video'], { PAXA_API_URL: 'http://127.0.0.1:1/v1/tts' });
  }, { timeout: 60000 });

  after(() => lesson.remove());

  test('stops with exit code 1 and the same clear message as a refused request', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /BUILD STOPPED/);
    assert.match(run.output, /no clip was published/i);
    assert.doesNotMatch(run.output, /^\s+at .+:\d+:\d+\)?\s*$/m, 'a stack trace is not a clear message');
    for (const file of cachedFiles(paxaCacheKey(text))) assert.ok(!fs.existsSync(file), `${file} should not exist`);
  });
});

// A finished build spends credits and publishes, so it is never the default.
describe('a build that does not say what kind it is', () => {
  let lesson, stub, run, mediaBefore;

  before(async () => {
    mediaBefore = listing(SITE_MEDIA);
    lesson = makeLesson('zz-buildtest-nomode', [{ say: 'ประโยคทดสอบ ไม่ได้บอกชนิดของการสร้าง' }]);
    stub = await startStub(() => ({ status: 500, body: { error: 'a build with no mode must not call the voice service' } }));
    run = await runBuild([lesson.name], { PAXA_API_URL: stub.url, SITE_MEDIA_DIR: lesson.media });
  }, { timeout: 60000 });

  after(async () => {
    lesson.remove();
    await stub.close();
  });

  test('is refused with the usage line that names --draft, --preview and --final', () => {
    assert.equal(run.code, 1, run.output);
    assert.match(run.output, /usage: node build\.mjs/i);
    for (const mode of ['--draft', '--preview', '--final']) assert.ok(run.output.includes(mode), mode + ' is not named');
  });

  test('asks the voice service for nothing and writes nothing', () => {
    assert.equal(stub.requests.length, 0);
    assert.ok(!fs.existsSync(path.join(lesson.out, 'report.json')), 'a report was written');
    assert.ok(!fs.existsSync(lesson.media), 'something was published');
    assert.deepEqual(listing(SITE_MEDIA), mediaBefore);
  });

  test('--final together with --draft is refused too', async () => {
    const both = await runBuild([lesson.name, '--final', '--draft'], { PAXA_API_URL: stub.url, SITE_MEDIA_DIR: lesson.media });
    assert.equal(both.code, 1, both.output);
    assert.match(both.output, /usage: node build\.mjs/i);
    assert.equal(stub.requests.length, 0);
  });
});

// ---------- S3: --stills=auto ----------
// Two scenes of think beats only: nothing is spoken, so no voice service and no network.
const TWO_SCENES = `<!doctype html>
<html lang="th"><head><meta charset="utf-8"><title>build test</title></head>
<body>
<div class="stage" id="stage">
  <section class="scene" id="one"><p data-step="0" style="position:absolute;left:0;top:0;margin:0;width:400px;height:40px">one</p></section>
  <section class="scene" id="two"><p data-step="0" style="position:absolute;left:0;top:0;margin:0;width:400px;height:40px">two</p></section>
</div>
<script src="timeline.js"></script>
<script src="../engine.js"></script>
</body></html>
`;

describe('stills chosen by the build', () => {
  let lesson, run, stills;

  before(async () => {
    lesson = makeLesson('zz-buildtest-stills', [{ think: 0.4 }]);
    fs.writeFileSync(path.join(lesson.dir, 'script.json'), JSON.stringify({ id: lesson.name, title: 'build test', scenes: [
      { id: 'one', steps: [{ think: 0.4 }] },
      { id: 'two', steps: [{ think: 0.3 }, { think: 0.5 }] },
    ] }));
    fs.writeFileSync(path.join(lesson.dir, 'index.html'), TWO_SCENES);
    run = await runBuild([lesson.name, '--draft', '--no-video', '--stills=auto'], { SITE_MEDIA_DIR: lesson.media });
    stills = path.join(lesson.out, 'stills');
  }, { timeout: 120000 });

  after(() => lesson.remove());

  test('--stills=auto takes one still at the end of every scene and one in every think beat', () => {
    assert.equal(run.code, 0, run.output);
    const files = fs.readdirSync(stills).filter((f) => /^t[\d.]+\.jpg$/.test(f));
    assert.equal(files.length, 5, files.join(', ')); // 2 scene ends + 3 think beats
    const printed = run.stdout.split(/\r?\n/).filter((l) => l.startsWith('still '));
    assert.equal(printed.length, 5, run.stdout);
    // LEAD 0.7, THINK_GAP 0.35, TAIL 0.6: the beat of scene one runs 0.7 to 1.1 and the scene ends at 2.05;
    // the beats of scene two run 2.75 to 3.05 and 3.4 to 3.9, and it ends at 4.85.
    const expected = [0.9, 1.35, 2.9, 3.65, 4.15]; // middle of each beat, and 0.7 s before each scene ends
    const times = printed.map((l) => +/[\\/]t([\d.]+)\.jpg/.exec(l)[1]);
    times.forEach((t, i) => assert.ok(Math.abs(t - expected[i]) <= 0.06, `still ${i + 1} was taken at ${t} s, expected about ${expected[i]} s`));
    assert.equal(printed.filter((l) => / think$/.test(l)).length, 3, 'each think beat is named: ' + printed.join(' | '));
    assert.ok(printed.some((l) => / one end$/.test(l)) && printed.some((l) => / two end$/.test(l)), 'each scene end is named: ' + printed.join(' | '));
  });

  test('and puts them on one contact sheet', () => {
    const sheets = fs.readdirSync(stills).filter((f) => /^sheet-\d+\.jpg$/.test(f));
    assert.deepEqual(sheets, ['sheet-1.jpg']);
    assert.ok(fs.statSync(path.join(stills, 'sheet-1.jpg')).size > 5000, 'the sheet is an image');
    assert.match(run.stdout, /^sheet .*sheet-1\.jpg/m);
  });

  test('a list of times still works, without a sheet, and replaces the stills of the run before', async () => {
    // the stills and the sheet of the run before are still in the folder: a new run must clear them
    assert.ok(fs.existsSync(path.join(stills, 'sheet-1.jpg')));
    const listed = await runBuild([lesson.name, '--draft', '--no-video', '--stills=0.5,2'], { SITE_MEDIA_DIR: lesson.media });
    assert.equal(listed.code, 0, listed.output);
    assert.deepEqual(fs.readdirSync(stills).sort(), ['t0000.5.jpg', 't0002.0.jpg'], 'only the stills asked for, named so that they sort by time');
  });
});
