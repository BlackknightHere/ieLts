// Lints for lesson pages. `node check.mjs` runs them before the page tests.
//
// A lint reads one lesson page as it was written, with the clip published for it, and reports
// what would mislead a learner or shows that the clip is not the one its sources describe.
// The rules below work on plain data, so they can be tested without a browser; gatherLesson()
// collects that data from a page, opened by file:// URL the way the learner opens the site.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The Thai voice a published lesson must use. Change it here if the owner switches voice.
export const RELEASE_THAI_PROVIDER = 'paxa';

// A teach clip runs 4 to 6.5 minutes.
const CLIP_MIN_SECONDS = 240;
const CLIP_MAX_SECONDS = 390;
// How far two statements of the clip length may differ, in seconds: the report against
// CLIP_DURATION (both written by the build), and the report against the video file itself.
// The paid voice speaks more slowly than the free one: lesson 1 ran 1.35 times longer with it.
const PAID_PACE = 1.35;
const CUES_TOLERANCE = 0.2;
const VIDEO_TOLERANCE = 0.5;

// Text as it is compared: capitals and the amount of white space do not count.
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
// True when `word` (a word or a phrase) stands in `text` as whole words: "pedals" is in
// "Pedals were added", "pedal" is not.
const hasWord = (text, word) => {
  const w = squash(word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return !!w && new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, 'u').test(squash(text));
};

const watchScreens = (d) => d.screens.filter((s) => s.type === 'watch');
// A teach lesson has a clip and watch screens; a practice lesson has neither.
const isTeach = (d) => d.hasClip || watchScreens(d).length > 0;
// A lesson the course list has not released is still being written: its clip may be a draft
// (the free voice, any length). A lesson that does not say is held to the rules of a released one.
const isReleased = (d) => d.released !== false;
const questionName = (q, i) => (q.id ? `question "${q.id}"` : `question ${i + 1}`);
const quoted = (list) => list.map((s) => `"${s}"`).join(', ');

// Every rule takes the lesson data (see gatherLesson for its fields) and returns its messages.
export const RULES = {
  // The page could be read and its scripts ran.
  page(d) {
    return d.pageErrors.map((e) => `a script failed while the page loaded: ${e}`);
  },

  // Progress is stored by data-screen, and the finish screen closes the lesson.
  screens(d) {
    const out = [];
    const seen = new Set(), repeated = new Set();
    d.screens.forEach((s, i) => {
      if (!s.id) out.push(`screen ${i + 1} has no data-screen`);
      else if (seen.has(s.id)) repeated.add(s.id);
      seen.add(s.id);
    });
    repeated.forEach((id) => out.push(`data-screen "${id}" is used by more than one screen`));
    const done = d.screens.filter((s) => s.type === 'done').length;
    if (done !== 1) out.push(`a lesson has exactly one done screen, this page has ${done}`);
    else if (d.screens.at(-1).type !== 'done') out.push('the done screen must be the last screen');
    return out;
  },

  // The watch screens, in page order, show every scene of the clip once, in the order of the clip.
  scenes(d) {
    const watch = watchScreens(d);
    if (!d.clipScenes) return watch.length ? ['the page has watch screens but no scene times (window.CLIP_SCENES): is the cues file loaded?'] : [];
    const out = [];
    const timeline = Object.keys(d.clipScenes).sort((a, b) => d.clipScenes[a][0] - d.clipScenes[b][0]);
    const shown = [];
    for (const s of watch) {
      if (!s.scenes.length) out.push(`watch screen "${s.id}" names no scene (data-scenes)`);
      for (const id of s.scenes) {
        if (timeline.includes(id)) shown.push(id);
        else out.push(`watch screen "${s.id}" names scene "${id}", which the clip does not have`);
      }
    }
    const once = [...new Set(shown)];
    for (const id of once) {
      const times = shown.filter((x) => x === id).length;
      if (times > 1) out.push(`scene "${id}" is shown ${times} times`);
    }
    for (const id of timeline) if (!once.includes(id)) out.push(`scene "${id}" of the clip is on no watch screen`);
    const expected = timeline.filter((id) => once.includes(id));
    if (once.join(' ') !== expected.join(' ')) out.push(`the watch screens are out of timeline order: the page shows ${once.join(', ')}; the clip runs ${expected.join(', ')}`);
    return out;
  },

  // Answers are stored by data-id; app.js needs the explanation and the finish controls.
  'question-ids'(d) {
    const out = [];
    const seen = new Set(), repeated = new Set();
    d.questions.forEach((q, i) => {
      if (!q.id) out.push(`question ${i + 1} has no data-id`);
      else if (seen.has(q.id)) repeated.add(q.id);
      seen.add(q.id);
      if (!q.hasWhy) out.push(`${questionName(q, i)} has no .why explanation`);
    });
    repeated.forEach((id) => out.push(`data-id "${id}" is used by more than one question`));
    if (!d.hasScoreNum) out.push('the page has no .score .num');
    if (!d.hasMarkDone) out.push('the page has no .mark-done button');
    if (!d.hasReset) out.push('the page has no .reset button');
    return out;
  },

  // A choice question can be answered right: its key is the data-v of one of its buttons.
  'choice-key'(d) {
    const out = [];
    d.questions.forEach((q, i) => {
      if (q.kind !== 'choice') return;
      if (!q.answer) out.push(`${questionName(q, i)} has no data-answer`);
      else if (!q.options.includes(q.answer)) out.push(`${questionName(q, i)}: data-answer "${q.answer}" is not one of its buttons (${quoted(q.options) || 'it has none'})`);
    });
    return out;
  },

  // A gap is filled with a word copied from the passage, so the key (or a form listed in
  // data-accept) must stand there as a whole word, and in the evidence data-ref points at.
  'gap-key'(d) {
    const out = [];
    d.questions.forEach((q, i) => {
      if (q.kind !== 'gap') return;
      const name = questionName(q, i);
      if (!q.answer) { out.push(`${name} has no data-answer`); return; }
      const forms = [q.answer, ...q.accept].filter((f) => squash(f));
      const within = (text) => forms.some((f) => hasWord(text, f));
      if (!d.passages.length) out.push(`${name}: the page has no passage to find ${quoted(forms)} in`);
      else if (!d.passages.some(within)) out.push(`${name}: ${quoted(forms)} is not a whole word of the passage`);
      if (!q.ref || q.ref.text == null) return; // a data-ref that is not in the passage is the evidence rule's problem
      if (!within(q.ref.text)) out.push(`${name}: the data-ref element "${q.ref.id}" does not hold ${quoted(forms)}`);
    });
    return out;
  },

  // Evidence is the part of the passage that is underlined once a question is answered. A data-ref,
  // on a choice question as much as on a gap, names an element inside the passage; app.js skips an
  // id it cannot find, so a mistyped one would simply never show.
  evidence(d) {
    const out = [];
    d.questions.forEach((q, i) => {
      if (!q.ref) return;
      if (q.ref.text == null) out.push(`${questionName(q, i)}: data-ref "${q.ref.id}" is not an element inside a passage`);
      else if (q.usesPassage === false) out.push(`${questionName(q, i)}: has evidence (data-ref "${q.ref.id}") but its screen does not show the passage (no data-use="passage")`);
    });
    return out;
  },

  // An explanation cites the passage in a <q> element; what it cites must be there.
  quotes(d) {
    const passages = d.passages.map(squash);
    const out = [];
    d.questions.forEach((q, i) => {
      for (const quote of q.quotes) {
        const text = squash(quote);
        if (!text || !passages.some((p) => p.includes(text))) out.push(`${questionName(q, i)}: the explanation quotes "${quote}", which is not in a passage`);
      }
    });
    return out;
  },

  // Teach lessons have a clip, of 4 to 6.5 minutes once released; practice lessons have none.
  shape(d) {
    const watch = watchScreens(d).length;
    if (!isTeach(d)) return [];
    const out = [];
    if (!d.hasClip) out.push(`the page has ${watch} watch screen(s) but no clip ([data-shared="clip"])`);
    if (!watch) out.push('the page has a clip but no watch screen');
    const length = d.report ? d.report.duration : null;
    if (isReleased(d) && typeof length === 'number' && (length < CLIP_MIN_SECONDS || length > CLIP_MAX_SECONDS)) {
      out.push(`the clip is ${length} seconds long; a teach clip runs ${CLIP_MIN_SECONDS} to ${CLIP_MAX_SECONDS} seconds (4 to 6.5 minutes)`);
    }
    return out;
  },

  // The published clip is a build of the sources as they are now: a finished one for a released
  // lesson, a finished one or a draft for a lesson that is not released yet.
  report(d) {
    if (!isTeach(d)) return [];
    const r = d.report;
    const sources = `video/lesson-${d.lesson}/script.json and index.html`;
    if (!r) return [`no build report: site/media/lesson-${d.lesson}.report.json is missing or cannot be read`];
    const out = [];
    if (isReleased(d) && r.draft !== false) out.push('the report is from a draft build');
    if (!Array.isArray(r.warnings)) out.push('the report has no list of warnings');
    else if (r.warnings.length) out.push(`the build left ${r.warnings.length} warning(s): ${r.warnings.join('; ')}`);
    if (!d.sourceHash) out.push(`the sources of the clip (${sources}) are missing`);
    else if (r.sourceHash !== d.sourceHash) out.push(`the clip was built from other sources: ${sources} changed since (sourceHash differs)`);
    const shared = 'the files every clip is drawn with (video/video.css and video/engine.js)';
    if (!d.sharedHash) out.push(`${shared} are missing`);
    else if (r.sharedHash !== d.sharedHash) out.push(`${shared} changed since the clip was built, or the clip is from before they were checked: build the clip again (the narration comes from the cache, so it costs no credits)`);
    if (typeof r.duration !== 'number') { out.push('the report has no duration'); return out; }
    if (typeof d.clipDuration !== 'number') out.push('the page has no CLIP_DURATION: is the cues file loaded?');
    else if (Math.abs(r.duration - d.clipDuration) > CUES_TOLERANCE) out.push(`CLIP_DURATION is ${d.clipDuration} but the report says ${r.duration}`);
    if (typeof d.videoDuration !== 'number') out.push('the video did not load, so its length could not be read');
    else if (Math.abs(r.duration - d.videoDuration) > VIDEO_TOLERANCE) out.push(`the video is ${d.videoDuration} seconds long but the report says ${r.duration}`);
    return out;
  },

  // A published lesson is narrated by the chosen Thai voice.
  voice(d) {
    if (!isTeach(d) || !isReleased(d) || !d.report) return []; // a missing report is the report rule's problem
    const provider = d.report.voices && d.report.voices.th && d.report.voices.th.provider;
    if (!provider) return ['the report names no Thai voice (voices.th.provider)'];
    return provider === RELEASE_THAI_PROVIDER ? [] : [`the Thai voice is "${provider}"; a published lesson uses "${RELEASE_THAI_PROVIDER}"`];
  },
};

// Every problem of one lesson, as { rule, message }.
export function lintLesson(data) {
  if (!data.lesson) return [{ rule: 'page', message: 'no .flow[data-lesson] on the page: it is not a lesson page' }];
  return Object.entries(RULES).flatMap(([rule, check]) => check(data).map((message) => ({ rule, message })));
}

// ---- reading a lesson page ----

// Runs in the browser, on the loaded page. `raw` is the text of the page file: it is parsed
// again here into a document no script has touched, so screens and questions are read as they
// were written (flow.js names a screen that has no data-screen, and both scripts move things).
// The loaded page gives what only exists once the scripts ran: the buttons app.js adds to an
// empty .choices, the scene times of the cues file and the length of the video.
const READ_PAGE = (raw) => {
  const written = new DOMParser().parseFromString(raw, 'text/html');
  const flow = written.querySelector('.flow[data-lesson]');
  if (!flow) return { lesson: null };
  const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
  const loadedQuestions = [...document.querySelectorAll('.flow .q')];
  const video = document.querySelector('.player video');
  return {
    lesson: flow.dataset.lesson,
    hasClip: !!flow.querySelector('[data-shared="clip"]'),
    screens: [...flow.querySelectorAll('.screen')].map((s) => ({
      id: s.dataset.screen || '',
      type: s.dataset.type || '',
      scenes: (s.dataset.scenes || '').split(/\s+/).filter(Boolean),
    })),
    questions: [...flow.querySelectorAll('.q')].map((q, i) => {
      const why = q.querySelector('.why');
      const refId = q.dataset.ref;
      const evidence = refId ? written.getElementById(refId) : null;
      return {
        id: q.dataset.id || '',
        kind: q.querySelector('.choices') ? 'choice' : 'gap', // the test app.js uses
        answer: q.dataset.answer || '',
        accept: (q.dataset.accept || '').split('|').map((s) => s.trim()).filter(Boolean),
        options: loadedQuestions[i] ? [...loadedQuestions[i].querySelectorAll('.choices button')].map((b) => b.dataset.v || '') : [],
        ref: refId ? { id: refId, text: evidence && evidence.closest('[data-shared="passage"]') ? text(evidence) : null } : null,
        hasWhy: !!why,
        quotes: why ? [...why.querySelectorAll('q')].map(text) : [],
        usesPassage: !!(q.closest('.screen') && q.closest('.screen').querySelector('[data-use="passage"]')),
      };
    }),
    passages: [...flow.querySelectorAll('[data-shared="passage"]')].map(text),
    hasScoreNum: !!flow.querySelector('.score .num'),
    hasMarkDone: !!flow.querySelector('.mark-done'),
    hasReset: !!flow.querySelector('.reset'),
    clipScenes: window.CLIP_SCENES || null,
    clipDuration: typeof window.CLIP_DURATION === 'number' ? window.CLIP_DURATION : null,
    videoDuration: video && Number.isFinite(video.duration) ? video.duration : null,
  };
};

// Runs in the browser: resolves once the length of the clip is known, or cannot be.
const VIDEO_SETTLED = () => new Promise((resolve) => {
  const video = document.querySelector('.player video');
  if (!video || video.readyState >= 1 || video.error) { resolve(); return; }
  video.addEventListener('loadedmetadata', resolve, { once: true });
  video.addEventListener('error', resolve, { once: true });
  setTimeout(resolve, 20000);
});

const readJson = (file) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return null; } };
// The hash build.mjs puts in the report: the bytes of script.json, then those of index.html.
const hashSources = (lessonDir) => {
  try {
    return crypto.createHash('sha256')
      .update(fs.readFileSync(path.join(lessonDir, 'script.json')))
      .update(fs.readFileSync(path.join(lessonDir, 'index.html')))
      .digest('hex');
  } catch (e) { return null; }
};

// The hash build.mjs puts in the report as sharedHash: video.css, then engine.js.
const hashShared = (root) => {
  try {
    return crypto.createHash('sha256')
      .update(fs.readFileSync(path.join(root, 'video', 'video.css')))
      .update(fs.readFileSync(path.join(root, 'video', 'engine.js')))
      .digest('hex');
  } catch (e) { return null; }
};

// The lessons of <root>/site/assets/course.js, as a Map of lesson id to whether it is released
// for good: listed with its page, and not marked as a draft. The file is the plain script the
// home page loads, so it is run here with a stand-in window. null when the project has no course list.
export function courseLessons(root = ROOT) {
  const file = path.join(root, 'site', 'assets', 'course.js');
  if (!fs.existsSync(file)) return null;
  const window = {};
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { window }, { filename: file });
  const weeks = window.COURSE && window.COURSE.weeks;
  if (!Array.isArray(weeks)) throw new Error(`${file} sets no window.COURSE.weeks`);
  return new Map(weeks.flatMap((week) => week.items).filter((item) => item.type === 'lesson').map((item) => [item.id, item.released === true && item.draft !== true]));
}

// Everything the rules need to know about one lesson page. `root` is the project folder: the
// report is read from <root>/site/media/lesson-NN.report.json, the sources of the clip from
// <root>/video/lesson-NN and whether the lesson is released from <root>/site/assets/course.js,
// where NN is the page's .flow[data-lesson]. A lesson the list does not name counts as released.
export async function gatherLesson(file, { browser, root = ROOT } = {}) {
  const raw = fs.readFileSync(file, 'utf8');
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (e) => pageErrors.push(e.message));
    await page.goto(pathToFileURL(file).href);
    await page.evaluate(VIDEO_SETTLED);
    const data = await page.evaluate(READ_PAGE, raw);
    const listed = courseLessons(root);
    return {
      ...data,
      pageErrors,
      released: listed && listed.has(data.lesson) ? listed.get(data.lesson) : true,
      report: data.lesson ? readJson(path.join(root, 'site', 'media', `lesson-${data.lesson}.report.json`)) : null,
      sourceHash: data.lesson ? hashSources(path.join(root, 'video', `lesson-${data.lesson}`)) : null,
      sharedHash: data.lesson ? hashShared(root) : null,
    };
  } finally {
    await context.close();
  }
}

// Lesson pages are NN-name.html. A file ending in -full.html is the one-page version of a
// lesson: it has no screens and repeats the same questions, so it is not linted.
export function findLessonPages(lessonsDir) {
  if (!fs.existsSync(lessonsDir)) return [];
  return fs.readdirSync(lessonsDir)
    .filter((name) => /^\d\d-.+\.html$/.test(name) && !name.endsWith('-full.html'))
    .sort()
    .map((name) => path.join(lessonsDir, name));
}

// Every lesson that is released for good is narrated by one Thai voice. Given the pages lintSite
// returns, this is null, or one message that names each voice and the pages that use it.
export function voiceProblem(results) {
  const voices = new Map();
  for (const r of results) {
    if (r.released === false || !r.clip || r.clip.draft) continue;
    const voice = `${r.clip.voice} ${r.clip.name}`;
    voices.set(voice, [...(voices.get(voice) || []), r.page]);
  }
  if (voices.size <= 1) return null;
  return 'the released lessons do not share one Thai voice: ' + [...voices].map(([voice, pages]) => `${voice} (${pages.join(', ')})`).join('; ');
}

// What check.mjs prints for a lesson that is not released for good, so that a check without
// problems does not read as "every lesson is finished". null for a released lesson.
export function draftLine({ page, released, clip }) {
  if (released !== false) return null;
  if (!clip) return `DRAFT ${page}: no clip is published for it yet`;
  const known = typeof clip.seconds === 'number';
  const paid = clip.draft && known ? `, about ${Math.round(clip.seconds * PAID_PACE)} s at the pace of the paid voice (a finished clip may run ${CLIP_MAX_SECONDS} s)` : '';
  return `DRAFT ${page}: not released for good. Its clip is a ${clip.draft ? 'preview' : 'finished'} build, voice ${clip.voice || 'unknown'}, ${known ? Math.round(clip.seconds) + ' s' : 'length unknown'}${paid}. Not checked until release: the final voice and the clip length.`;
}

// Lints every lesson page under <root>/site/lessons. One entry per page: its file name
// without .html, its lesson id, its problems, whether it is released for good, and what
// its published clip is (null when it has none).
export async function lintSite({ root = ROOT, browser } = {}) {
  const own = browser ? null : await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const results = [];
    for (const file of findLessonPages(path.join(root, 'site', 'lessons'))) {
      const data = await gatherLesson(file, { root, browser: browser || own });
      const r = data.report;
      const th = (r && r.voices && r.voices.th) || {};
      results.push({
        page: path.basename(file, '.html'),
        lesson: data.lesson,
        problems: lintLesson(data),
        released: data.released,
        clip: r ? {
          draft: r.draft === true,
          voice: th.provider || null,
          name: th.name || null,
          seconds: typeof r.duration === 'number' ? r.duration : null,
        } : null,
      });
    }
    return results;
  } finally {
    if (own) await own.close();
  }
}
