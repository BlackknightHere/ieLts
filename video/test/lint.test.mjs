// Tests for the lesson lints (video/lint.mjs), which `node check.mjs` runs before the page tests.
// A lint reads a lesson page as it was written and reports what would mislead a learner:
// a clip section that is skipped, a key that is not an option, an answer that is not in the passage.
//
// First the rules on plain data: every rule gets at least one lesson that breaks it, and only it.
// Then the same rules on pages read in the browser: lesson 1 as published, which must pass every
// rule, and the test pages under fixtures/bad-lessons. Last, the command that runs them.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, FIXTURES, getBrowser, closeBrowser } from './helpers.mjs';
import { RULES, lintLesson, gatherLesson, findLessonPages, lintSite, courseLessons, draftLine, voiceProblem, RELEASE_THAI_PROVIDER } from '../lint.mjs';

after(closeBrowser);

// A teach lesson with nothing wrong: two clip sections, one choice question, one gap question.
const teach = () => ({
  lesson: '77',
  hasClip: true,
  screens: [
    { id: 'w-one', type: 'watch', scenes: ['intro', 'rule'] },
    { id: 'q-a1', type: 'ask', scenes: [] },
    { id: 'w-two', type: 'watch', scenes: ['recap'] },
    { id: 'q-g1', type: 'ask', scenes: [] },
    { id: 'done', type: 'done', scenes: [] },
  ],
  questions: [
    { id: 'a1', kind: 'choice', answer: 'verb', options: ['noun', 'verb', 'adjective', 'adverb'], hasWhy: true, quotes: [] },
    // The key is "pedals" and the passage says "Pedals", as in lesson 1; the quote differs in case and spacing.
    { id: 'g1', kind: 'gap', answer: 'pedals', accept: [], ref: { id: 'ev-g1', text: 'Pedals were added in the 1860s' }, hasWhy: true, quotes: ['pedals   were added'] },
  ],
  passages: ['Riders pushed it along the ground. Pedals were added in the 1860s, which made the machine faster.'],
  hasScoreNum: true,
  hasMarkDone: true,
  hasReset: true,
  clipScenes: { intro: [0, 60], rule: [60, 200], recap: [200, 300] },
  clipDuration: 300,
  videoDuration: 300.04,
  report: { draft: false, sourceHash: 'h1', sharedHash: 's1', voices: { th: { provider: RELEASE_THAI_PROVIDER, name: 'v' } }, duration: 300, warnings: [] },
  sourceHash: 'h1',
  sharedHash: 's1',
  pageErrors: [],
});

// The same lesson as practice: no clip, no clip sections, nothing published for it.
const practice = () => {
  const d = teach();
  d.hasClip = false;
  d.screens = d.screens.filter((s) => s.type !== 'watch');
  d.clipScenes = null;
  d.clipDuration = null;
  d.videoDuration = null;
  d.report = null;
  d.sourceHash = null;
  return d;
};

const failed = (problems) => [...new Set(problems.map((p) => p.rule))].sort();
const messages = (problems) => problems.map((p) => p.message).join('\n');
const setLength = (d, seconds) => { d.report.duration = seconds; d.clipDuration = seconds; d.videoDuration = seconds; };

test('a teach lesson with nothing wrong has no problems', () => {
  assert.deepEqual(lintLesson(teach()), []);
});

test('a practice lesson needs no clip, no cues and no report', () => {
  assert.deepEqual(lintLesson(practice()), []);
});

// [rule, what is wrong, how to break the good lesson, what the message must name]
const BREAKS = [
  ['screens', 'two screens share a data-screen', (d) => { d.screens[3].id = 'q-a1'; }, /q-a1/],
  ['screens', 'a screen has no data-screen', (d) => { d.screens[1].id = ''; }, /screen 2/],
  ['screens', 'there is no done screen', (d) => { d.screens.pop(); }, /done/],
  ['screens', 'the done screen is not the last one', (d) => { d.screens.splice(1, 0, d.screens.pop()); }, /last/],
  ['screens', 'there are two done screens', (d) => { d.screens.push({ id: 'done-2', type: 'done', scenes: [] }); }, /done/],

  ['scenes', 'a watch screen names a scene the clip does not have', (d) => { d.screens[0].scenes = ['intro', 'rule', 'nope']; }, /w-one.*nope/],
  ['scenes', 'a scene is shown twice', (d) => { d.screens[2].scenes = ['rule', 'recap']; }, /rule/],
  ['scenes', 'a scene of the clip is never shown', (d) => { d.screens[0].scenes = ['intro']; }, /rule/],
  ['scenes', 'the screens show the scenes out of timeline order', (d) => { d.screens[0].scenes = ['recap']; d.screens[2].scenes = ['intro', 'rule']; }, /order/],
  ['scenes', 'a watch screen names no scene', (d) => { d.screens[2].scenes = []; }, /w-two/],
  ['scenes', 'the page has clip sections but no scene times', (d) => { d.clipScenes = null; }, /CLIP_SCENES/],

  ['question-ids', 'two questions share a data-id', (d) => { d.questions[1].id = 'a1'; }, /a1/],
  ['question-ids', 'a question has no data-id', (d) => { d.questions[0].id = ''; }, /question 1/],
  ['question-ids', 'a question has no .why', (d) => { d.questions[1].hasWhy = false; }, /g1.*\.why/],
  ['question-ids', 'the page has no .score .num', (d) => { d.hasScoreNum = false; }, /\.score \.num/],
  ['question-ids', 'the page has no .mark-done', (d) => { d.hasMarkDone = false; }, /\.mark-done/],
  ['question-ids', 'the page has no .reset', (d) => { d.hasReset = false; }, /\.reset/],

  ['choice-key', 'the keyed answer is not one of the buttons', (d) => { d.questions[0].answer = 'pronoun'; }, /a1.*pronoun/],
  ['choice-key', 'the keyed answer differs from the button in case', (d) => { d.questions[0].answer = 'Verb'; }, /a1/],
  ['choice-key', 'a choice question has no data-answer', (d) => { d.questions[0].answer = ''; }, /a1/],

  ['gap-key', 'the keyed word is not in the passage', (d) => { d.questions[1].answer = 'chain'; }, /g1.*chain/],
  ['gap-key', 'the keyed word is only part of a longer word in the passage', (d) => { d.questions[1].answer = 'pedal'; }, /g1.*pedal/],
  ['gap-key', 'a gap question has no data-answer', (d) => { d.questions[1].answer = ''; }, /g1/],
  ['gap-key', 'the data-ref element does not hold the answer', (d) => { d.questions[1].ref.text = 'Riders pushed it along the ground'; }, /ev-g1/],

  ['quotes', 'an explanation quotes words the passage does not have', (d) => { d.questions[1].quotes = ['pedals were removed']; }, /g1.*pedals were removed/],

  ['evidence', 'a choice question points at evidence that is not in the passage', (d) => { d.questions[0].ref = { id: 'ev-nope', text: null }; }, /question "a1".*ev-nope/],
  ['evidence', 'a question has evidence, but its screen does not show the passage', (d) => { d.questions[1].usesPassage = false; }, /question "g1".*does not show the passage/],
  ['evidence', 'a gap question points at evidence that is not in the passage', (d) => { d.questions[1].ref = { id: 'ev-out', text: null }; }, /question "g1".*ev-out/],

  ['shape', 'the clip is shorter than 4 minutes', (d) => setLength(d, 239), /239/],
  ['shape', 'the clip is longer than 6.5 minutes', (d) => setLength(d, 391), /391/],

  ['report', 'no report was published', (d) => { d.report = null; }, /report/],
  ['report', 'the report is from a draft build', (d) => { d.report.draft = true; }, /draft/],
  ['report', 'the build left warnings', (d) => { d.report.warnings = ['hook: content reaches x=1900']; }, /hook: content reaches x=1900/],
  ['report', 'the sources changed after the clip was built', (d) => { d.sourceHash = 'h2'; }, /script\.json/],
  ['report', 'the sources of the clip are missing', (d) => { d.sourceHash = null; }, /script\.json/],
  ['report', 'the files every clip is drawn with changed after the clip was built', (d) => { d.sharedHash = 's2'; }, /video\.css/],
  ['report', 'the report is from before the shared files were checked', (d) => { delete d.report.sharedHash; }, /video\.css/],
  ['report', 'the shared files are missing', (d) => { d.sharedHash = null; }, /video\.css/],
  ['report', 'CLIP_DURATION is not the length in the report', (d) => { d.clipDuration = 300.3; }, /CLIP_DURATION/],
  ['report', 'the page has no CLIP_DURATION', (d) => { d.clipDuration = null; }, /CLIP_DURATION/],
  ['report', 'the video is not as long as the report says', (d) => { d.videoDuration = 300.6; }, /300\.6/],
  ['report', 'the video did not load', (d) => { d.videoDuration = null; }, /video/],

  ['voice', 'the Thai voice is not the release provider', (d) => { d.report.voices.th.provider = 'edge'; }, /edge/],
  ['voice', 'the report names no Thai voice', (d) => { delete d.report.voices; }, /voice/],

  ['page', 'a script of the page threw while loading', (d) => { d.pageErrors = ['why is null']; }, /why is null/],
];

describe('one thing wrong breaks exactly one rule', () => {
  for (const [rule, what, breakIt, named] of BREAKS) {
    test(`${rule}: ${what}`, () => {
      const lesson = teach();
      breakIt(lesson);
      const problems = lintLesson(lesson);
      assert.deepEqual(failed(problems), [rule], messages(problems));
      assert.match(messages(problems), named);
    });
  }
});

describe('what the rules must allow', () => {
  const allowed = [
    ['gap-key: the key in capitals', (d) => { d.questions[1].answer = 'PEDALS'; }],
    ['gap-key: only a data-accept form is in the passage', (d) => { d.questions[1].answer = 'pedal'; d.questions[1].accept = ['treadle', 'Pedals']; }],
    ['gap-key: a two-word answer', (d) => { d.questions[1].answer = 'the  ground'; d.questions[1].ref = null; }],
    ['gap-key: a question without data-ref', (d) => { d.questions[1].ref = null; }],
    ['evidence: a choice question whose evidence is in the passage', (d) => { d.questions[0].ref = { id: 'ev-a1', text: 'Riders pushed it along the ground' }; }],
    ['shape: a clip of exactly 4 minutes', (d) => setLength(d, 240)],
    ['shape: a clip of exactly 6.5 minutes', (d) => setLength(d, 390)],
    ['report: lengths that differ by less than the tolerance', (d) => { d.clipDuration = 300.15; d.videoDuration = 300.45; }],
    ['scenes: every scene on its own screen', (d) => { d.screens[0].scenes = ['intro']; d.screens.splice(1, 0, { id: 'w-rule', type: 'watch', scenes: ['rule'] }); }],
  ];
  for (const [what, change] of allowed) {
    test(what, () => {
      const lesson = teach();
      change(lesson);
      assert.deepEqual(lintLesson(lesson), []);
    });
  }
});

// Mistakes that more than one rule has something to say about, or that stop the other rules.
describe('mistakes outside the table above', () => {
  test('a clip with no watch screen is reported', () => {
    const lesson = teach();
    lesson.screens = lesson.screens.filter((s) => s.type !== 'watch');
    const problems = lintLesson(lesson);
    assert.ok(failed(problems).includes('shape'), messages(problems));
    assert.match(messages(problems), /watch screen/);
  });

  test('watch screens with no clip are reported', () => {
    const lesson = teach();
    lesson.hasClip = false;
    const problems = lintLesson(lesson);
    assert.ok(failed(problems).includes('shape'), messages(problems));
    assert.match(messages(problems), /no clip/);
  });

  test('a gap question on a page with no passage is reported', () => {
    const lesson = practice();
    lesson.passages = [];
    lesson.questions[1].ref = null;
    lesson.questions[1].quotes = [];
    const problems = lintLesson(lesson);
    assert.deepEqual(failed(problems), ['gap-key'], messages(problems));
  });

  test('a page that is not a lesson is reported once, under "page"', () => {
    const problems = lintLesson({ ...teach(), lesson: null });
    assert.deepEqual(failed(problems), ['page'], messages(problems));
    assert.equal(problems.length, 1);
  });
});

// ---- lessons the course list has not released ----
// A lesson that is still being written has a draft clip: the free voice, any length.
const unreleased = () => {
  const d = teach();
  d.released = false;
  d.report.draft = true;
  d.report.voices.th.provider = 'edge';
  setLength(d, 200);
  return d;
};

describe('a lesson the course list has not released', () => {
  test('may have a draft clip in the free voice, shorter than a finished clip', () => {
    assert.deepEqual(lintLesson(unreleased()), []);
  });

  test('the same clip on a released lesson breaks report, shape and voice', () => {
    const lesson = unreleased();
    lesson.released = true;
    assert.deepEqual(failed(lintLesson(lesson)), ['report', 'shape', 'voice']);
  });

  test('a lesson that does not say is held to the rules of a released one', () => {
    const lesson = unreleased();
    delete lesson.released;
    assert.deepEqual(failed(lintLesson(lesson)), ['report', 'shape', 'voice']);
  });

  const stillWrong = [
    ['report', 'the sources changed after the draft was built', (d) => { d.sourceHash = 'h2'; }],
    ['report', 'the draft build left a warning', (d) => { d.report.warnings = ['open: content reaches x=1900']; }],
    ['report', 'video.css changed after the draft was built', (d) => { d.sharedHash = 's2'; }],
    ['report', 'no clip has been built at all', (d) => { d.report = null; }],
    ['scenes', 'a watch screen names no scene', (d) => { d.screens[2].scenes = []; }],
    ['gap-key', 'a key is not in the passage', (d) => { d.questions[1].answer = 'chain'; }],
  ];
  for (const [rule, what, breakIt] of stillWrong) {
    test(`is still held to the other rules: ${what}`, () => {
      const lesson = unreleased();
      breakIt(lesson);
      const problems = lintLesson(lesson);
      assert.ok(failed(problems).includes(rule), messages(problems));
      assert.ok(!failed(problems).includes('voice'), messages(problems));
    });
  }
});

// ---- the same rules on pages read in the browser ----
// Each folder below is a project in small: site/lessons, site/media and video/lesson-NN.
const BROKEN = path.join(FIXTURES, 'bad-lessons', 'broken');
const CONTROL = path.join(FIXTURES, 'bad-lessons', 'control');
// A project that has only the course list (site/assets/course.js), and one whose list is broken.
const LISTED = path.join(FIXTURES, 'course-list', 'good');
const UNLISTED = path.join(FIXTURES, 'course-list', 'no-course');

describe('the course list of a project', () => {
  test('says which lessons are released for good: listed with a page, and not marked as a draft', () => {
    assert.deepEqual([...courseLessons(LISTED)], [['01', true], ['02', false], ['03', true], ['04', false], ['90', false]]);
  });

  test('may be missing: the project then has no list', () => {
    assert.equal(courseLessons(BROKEN), null);
  });

  test('a list file that sets no window.COURSE is an error that names the file', () => {
    assert.throws(() => courseLessons(UNLISTED), /course\.js/);
  });

  test('decides whether a page is read as released', async () => {
    const browser = await getBrowser();
    const control = lessonPage(CONTROL, '90-control.html');
    assert.equal((await gatherLesson(control, { browser, root: LISTED })).released, false, 'listed, not released');
    assert.equal((await gatherLesson(control, { browser, root: CONTROL })).released, true, 'a project with no list');
    assert.equal((await gatherLesson(lessonPage(ROOT, '01-word-types.html'), { browser })).released, true, 'lesson 1 of the real site');
  });

  test('a page the list does not name is held to the rules of a released one', async () => {
    const page = lessonPage(BROKEN, '92-broken-clip.html');
    assert.equal((await gatherLesson(page, { browser: await getBrowser(), root: LISTED })).released, true);
  });
});
const lessonPage = (root, name) => path.join(root, 'site', 'lessons', name);
const read = async (root, name) => gatherLesson(lessonPage(root, name), { root, browser: await getBrowser() });
// Every expected problem is found, and there is no problem beyond them.
const assertProblems = (problems, expected) => {
  for (const [rule, pattern] of expected) {
    assert.ok(problems.some((p) => p.rule === rule && pattern.test(p.message)), `no "${rule}" problem matching ${pattern}\n${messages(problems)}`);
  }
  assert.equal(problems.length, expected.length, messages(problems));
};

describe('lesson 1 as published', () => {
  let data;
  before(async () => { data = await read(ROOT, '01-word-types.html'); });

  test('is read from the page, the cues, the video, the report and the sources', () => {
    assert.equal(data.lesson, '01');
    assert.equal(data.hasClip, true);
    assert.equal(data.screens.length, 25);
    assert.deepEqual(data.screens[0], { id: 'w-intro', type: 'watch', scenes: ['title', 'hook'] });
    assert.deepEqual(data.screens[24], { id: 'done', type: 'done', scenes: [] });
    assert.equal(data.questions.length, 16);
    const a1 = data.questions[0];
    assert.deepEqual([a1.id, a1.kind, a1.answer, a1.options], ['a1', 'choice', 'noun', ['noun', 'verb', 'adjective', 'adverb']]);
    const c3 = data.questions.find((q) => q.id === 'c3');
    assert.deepEqual([c3.kind, c3.answer, c3.accept, c3.hasWhy], ['gap', 'pedals', [], true]);
    assert.deepEqual(c3.ref, { id: 'ev-c3', text: 'Pedals were added in the 1860s, which made the machine faster' });
    assert.deepEqual([c3.usesPassage, a1.usesPassage], [true, false], 'whether the question\'s screen shows the passage');
    assert.equal(data.passages.length, 1);
    assert.match(data.passages[0], /^In the early 1800s, .* popular with ordinary people\.$/);
    assert.deepEqual([data.hasScoreNum, data.hasMarkDone, data.hasReset], [true, true, true]);
    assert.equal(Object.keys(data.clipScenes).length, 11);
    // the first scene starts the clip; how long it runs depends on the voice
    assert.equal(data.clipScenes.title[0], 0);
    assert.ok(data.clipScenes.title[1] > 5 && data.clipScenes.title[1] < 20, 'the title scene ends at ' + data.clipScenes.title[1]);
    assert.ok(data.clipDuration > 240, `CLIP_DURATION ${data.clipDuration}`);
    assert.ok(Math.abs(data.videoDuration - data.clipDuration) < 0.5, `video ${data.videoDuration}, CLIP_DURATION ${data.clipDuration}`);
    assert.equal(data.report.lesson, 'lesson-01');
    assert.match(data.sourceHash, /^[0-9a-f]{64}$/);
    assert.match(data.sharedHash, /^[0-9a-f]{64}$/);
    assert.deepEqual(data.pageErrors, []);
  });

  for (const rule of Object.keys(RULES)) {
    test(`passes ${rule}`, () => assert.deepEqual(RULES[rule](data), []));
  }
});

describe('a test page with mistakes in its screens and questions', () => {
  let problems;
  before(async () => { problems = lintLesson(await read(BROKEN, '91-broken-questions.html')); });

  test('fails the rules about the page, its screens and its questions, and no other', () => {
    assert.deepEqual(failed(problems), ['choice-key', 'evidence', 'gap-key', 'page', 'question-ids', 'quotes', 'screens'], messages(problems));
  });

  test('every mistake is reported, and nothing else', () => {
    assertProblems(problems, [
      ['page', /a script failed while the page loaded/],
      ['screens', /^data-screen "q-pedal" is used by more than one screen$/],
      ['screens', /^screen 3 has no data-screen$/],
      ['screens', /^the done screen must be the last screen$/],
      ['question-ids', /^data-id "a1" is used by more than one question$/],
      ['question-ids', /^question "a1" has no \.why explanation$/],
      ['question-ids', /^the page has no \.mark-done button$/],
      ['choice-key', /^question "a1": data-answer "pronoun" is not one of its buttons \("noun", "verb", "adjective", "adverb"\)$/],
      ['choice-key', /^question "a1": data-answer "ng" is not one of its buttons \("t", "f"\)$/],
      ['gap-key', /^question "g1": "pedal" is not a whole word of the passage$/],
      ['gap-key', /^question "g1": the data-ref element "ev-pedals" does not hold "pedal"$/],
      ['evidence', /^question "g2": data-ref "ev-outside" is not an element inside a passage$/],
      ['evidence', /^question "a1": data-ref "ev-nowhere" is not an element inside a passage$/],
      ['quotes', /^question "g2": the explanation quotes "the chain came first", which is not in a passage$/],
    ]);
  });
});

describe('a test page whose clip is not fit to publish', () => {
  let data, problems;
  before(async () => { data = await read(BROKEN, '92-broken-clip.html'); problems = lintLesson(data); });

  test('fails the rules about the clip, and no other', () => {
    assert.deepEqual(failed(problems), ['report', 'scenes', 'shape', 'voice'], messages(problems));
  });

  test('every mistake is reported, and nothing else', () => {
    assertProblems(problems, [
      ['scenes', /^watch screen "w-again" names scene "nope", which the clip does not have$/],
      ['scenes', /^scene "open" is shown 2 times$/],
      ['scenes', /^scene "close" of the clip is on no watch screen$/],
      ['scenes', /^the watch screens are out of timeline order: the page shows middle, open; the clip runs open, middle$/],
      ['shape', /^the clip is 200 seconds long; a teach clip runs 240 to 390 seconds/],
      ['report', /^the report is from a draft build$/],
      ['report', /^the build left 1 warning\(s\): open: content reaches x=1900, safe area ends at 1800$/],
      ['report', /sourceHash differs/],
      ['report', /^the files every clip is drawn with \(video\/video\.css and video\/engine\.js\) are missing$/],
      ['report', /^CLIP_DURATION is 200\.5 but the report says 200$/],
      ['report', /^the video did not load/],
      ['voice', /^the Thai voice is "edge"; a published lesson uses "paxa"$/],
    ]);
  });

  test('the hash of the sources is taken from video/lesson-NN of the same project', () => {
    assert.match(data.sourceHash, /^[0-9a-f]{64}$/);
    assert.notEqual(data.sourceHash, data.report.sourceHash);
  });
});

describe('a test page with nothing wrong', () => {
  let data;
  before(async () => { data = await read(CONTROL, '90-control.html'); });

  test('is read as a practice lesson: no clip, nothing published', () => {
    assert.equal(data.lesson, '90');
    assert.equal(data.hasClip, false);
    assert.deepEqual([data.clipScenes, data.clipDuration, data.videoDuration, data.report, data.sourceHash], [null, null, null, null, null]);
    assert.deepEqual(data.questions.map((q) => q.kind), ['gap', 'gap', 'choice', 'choice']);
    assert.deepEqual(data.questions[1].accept, ['new york', 'New York City']);
    assert.deepEqual(data.questions[2].options, ['t', 'f', 'ng']);
    assert.deepEqual(data.questions[2].quotes, ['the village, and nobody knows who paid for it']);
  });

  test('has no problems', () => {
    assert.deepEqual(lintLesson(data), []);
  });
});

describe('the lesson pages of a project', () => {
  test('are the NN-name.html files; the one-page -full.html versions are left out', () => {
    const pages = findLessonPages(path.join(BROKEN, 'site', 'lessons')).map((file) => path.basename(file));
    assert.deepEqual(pages, ['91-broken-questions.html', '92-broken-clip.html']);
  });

  test('are linted one by one, in order', async () => {
    const results = await lintSite({ root: BROKEN, browser: await getBrowser() });
    assert.deepEqual(results.map((r) => [r.page, r.lesson, r.problems.length]), [['91-broken-questions', '91', 14], ['92-broken-clip', '92', 12]]);
    assert.deepEqual(await lintSite({ root: CONTROL, browser: await getBrowser() }), [{ page: '90-control', lesson: '90', problems: [], released: true, clip: null }]);
  });
});

// A green check must not hide that a lesson is still a draft: check.mjs prints these lines.
describe('what check.mjs says about a lesson that is not released for good', () => {
  test('names the page, the voice and the length of its preview clip, and what was not checked', () => {
    const line = draftLine({ page: '02-test', released: false, clip: { draft: true, voice: 'edge', seconds: 283.7 } });
    assert.match(line, /^DRAFT 02-test: /);
    assert.match(line, /edge/);
    assert.match(line, /284 s/);
    assert.match(line, /383 s/, 'the length at the pace of the paid voice: 283.7 x 1.35');
    assert.match(line, /not checked/i);
  });

  test('says so when no clip is published', () => {
    assert.match(draftLine({ page: '05-test', released: false, clip: null }), /^DRAFT 05-test: no clip/);
  });

  test('has nothing to say about a released lesson', () => {
    assert.equal(draftLine({ page: '01-test', released: true, clip: { draft: false, voice: 'paxa', seconds: 368 } }), null);
  });

  test('the pages of a project carry what the line needs', async () => {
    const [lesson1] = (await lintSite({ root: ROOT, browser: await getBrowser() })).filter((r) => r.lesson === '01');
    assert.equal(lesson1.released, true);
    assert.deepEqual(Object.keys(lesson1.clip), ['draft', 'voice', 'name', 'seconds']);
    assert.equal(lesson1.clip.draft, false);
  });
});

// Every released lesson is narrated by the same voice: check.mjs prints this as a problem of the site.
describe('one Thai voice across the released lessons', () => {
  const lesson = (page, name, extra = {}) => ({ page, released: true, clip: { draft: false, voice: 'paxa', name, seconds: 370 }, ...extra });

  test('lessons that share a voice are no problem', () => {
    assert.equal(voiceProblem([lesson('01-a', 'voice_1'), lesson('02-b', 'voice_1')]), null);
  });

  test('two voices are a problem that names each voice and its pages', () => {
    const message = voiceProblem([lesson('01-a', 'voice_1'), lesson('02-b', 'voice_1'), lesson('03-c', 'thongek')]);
    assert.match(message, /voice_1 \(01-a, 02-b\)/);
    assert.match(message, /thongek \(03-c\)/);
  });

  test('a lesson that is not released, a draft clip and a practice lesson with no clip are left out', () => {
    assert.equal(voiceProblem([
      lesson('01-a', 'voice_1'),
      lesson('05-e', 'th-TH-NiwatNeural', { released: false }),
      { page: '06-f', released: true, clip: { draft: true, voice: 'edge', name: 'th-TH-NiwatNeural', seconds: 280 } },
      { page: '90-p', released: true, clip: null },
    ]), null);
  });

  test('the released lessons of the real site share one voice', async () => {
    assert.equal(voiceProblem(await lintSite({ root: ROOT, browser: await getBrowser() })), null);
  });
});

// ---- the command ----
describe('node check.mjs --lint-only', () => {
  const CHECK = path.join(ROOT, 'video', 'check.mjs');
  // Without --lint-only, check.mjs goes on to run every test file, this one included. Two guards
  // keep a broken flag from starting the whole suite inside itself, over and over: a check.mjs
  // that does not mention the flag is not started, and a run started from here skips these tests.
  const nested = !!process.env.LINT_TEST_NESTED;
  const check = (...args) => {
    assert.match(fs.readFileSync(CHECK, 'utf8'), /--lint-only/, 'check.mjs does not know --lint-only, so it is not started from its own tests');
    const run = spawnSync(process.execPath, [CHECK, '--lint-only', ...args], { encoding: 'utf8', env: { ...process.env, LINT_TEST_NESTED: '1' } });
    assert.doesNotMatch(run.stdout, /^(# |ℹ )tests \d+/m, '--lint-only must not run the page tests');
    return { ...run, lint: run.stdout.split(/\r?\n/).filter((line) => line.startsWith('LINT ')) };
  };

  test('prints every problem as "LINT <page> <rule>: <message>" and exits 1', { skip: nested }, () => {
    const run = check('--root=' + BROKEN);
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.equal(run.lint.length, 26, run.stdout);
    assert.ok(run.lint.includes('LINT 91-broken-questions screens: screen 3 has no data-screen'), run.stdout);
    assert.ok(run.lint.includes('LINT 92-broken-clip voice: the Thai voice is "edge"; a published lesson uses "paxa"'), run.stdout);
    for (const line of run.lint) assert.match(line, /^LINT 9[12]-broken-[a-z]+ [a-z-]+: \S/);
    assert.match(run.stdout, /^lint: 26 problem\(s\) in 2 of 2 lesson page\(s\)$/m);
  });

  test('exits 0 and prints no LINT line when no page has a problem', { skip: nested }, () => {
    const run = check('--root=' + CONTROL);
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.deepEqual(run.lint, []);
    assert.match(run.stdout, /^lint: 1 lesson page\(s\), no problems$/m);
  });

  test('a project with no lesson page is a failure, not a pass', { skip: nested }, () => {
    const run = check('--root=' + path.join(BROKEN, 'video'));
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout, /^lint: no lesson page found/m);
  });

  test('on the real site, prints no problem for lesson 1', { skip: nested }, () => {
    const run = check();
    assert.deepEqual(run.lint.filter((line) => line.startsWith('LINT 01-')), [], run.stdout);
    assert.match(run.stdout, /^lint: \d+ /m);
  });
});
