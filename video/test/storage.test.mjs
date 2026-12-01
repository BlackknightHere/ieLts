// Stored progress. A value that is missing, damaged or written by an earlier version must never
// stop a lesson page from opening, and the step-by-step position is kept by screen id
// (converted once from the pilot's position-keyed shape).
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, closeBrowser, flowState, storedValue } from './helpers.mjs';

const LESSON = 'lessons/01-word-types.html';
const LESSON_KEY = 'ielts.lesson.01';
const FLOW_KEY = 'ielts.flow.01';
after(closeBrowser);

// The 25 screens of lesson 1, in page order.
const SCREENS = ['w-intro', 'w-types', 'q-a1', 'q-a2', 'q-a3', 'w-try', 'q-a4', 'q-a5', 'q-a6', 'w-clue1',
  'q-b1', 'q-b2', 'q-b3', 'q-b4', 'q-b5', 'w-clue2', 'w-work1', 'w-work2',
  'q-c1', 'q-c2', 'q-c3', 'q-c4', 'q-c5', 'w-summary', 'done'];
const count = (n) => `ขั้นที่ ${n} จาก 25`;

async function open(rel, options) {
  const session = await openPage(rel, options);
  session.page.setDefaultTimeout(5000); // a missing element should fail the test quickly
  return session;
}

// The page is still usable: answer question a1, see it counted, then start over.
async function answerThenReset({ page, goto, errors }, label) {
  await goto('?step=3');
  await page.click('.q[data-id="a1"] .choices button[data-v="noun"]');
  assert.match(await page.getAttribute('.q[data-id="a1"]', 'class'), /is-right/, `${label}: a1 should be marked right`);
  assert.deepEqual((await storedValue(page, LESSON_KEY)).answers.a1, { v: 'noun', ok: true, tries: 1 }, `${label}: stored answer`);
  await goto('?step=25');
  assert.equal(await page.textContent('.score .num'), '1 / 16', `${label}: score after one right answer`);
  await Promise.all([page.waitForEvent('load'), page.click('.reset')]);
  assert.equal((await flowState(page)).count, count(1), `${label}: starting over opens step 1`);
  assert.deepEqual(await storedValue(page, LESSON_KEY), { answers: {}, done: false }, `${label}: starting over clears the answers`);
  assert.deepEqual(await storedValue(page, FLOW_KEY), { v: 2, screen: 'w-intro', times: {}, watched: {} }, `${label}: starting over clears the position`);
  assert.equal(await page.textContent('.score .num'), '0 / 16', `${label}: score after starting over`);
  assert.deepEqual(errors, [], `${label}: no page errors`);
}

// The stored position has the current shape and names only screens of this page.
function assertFlowShape(stored, screen, label) {
  assert.ok(stored && typeof stored === 'object', `${label}: a position should be stored`);
  assert.deepEqual(Object.keys(stored).sort(), ['screen', 'times', 'v', 'watched'], `${label}: fields`);
  assert.equal(stored.v, 2, `${label}: version`);
  assert.equal(stored.screen, screen, `${label}: resume screen`);
  for (const [id, t] of Object.entries(stored.times)) {
    assert.ok(SCREENS.includes(id), `${label}: times has unknown screen "${id}"`);
    assert.equal(typeof t, 'number', `${label}: time of ${id}`);
  }
  for (const [id, w] of Object.entries(stored.watched)) {
    assert.ok(SCREENS.includes(id), `${label}: watched has unknown screen "${id}"`);
    assert.equal(w, true, `${label}: watched flag of ${id}`);
  }
}

test('every screen of lesson 1 has its own id', async () => {
  const { page, context } = await open(LESSON, { query: '?step=1' });
  const ids = await page.evaluate(() => [...document.querySelectorAll('.screen')].map((s) => s.dataset.screen));
  assert.deepEqual(ids, SCREENS);
  await context.close();
});

test('a damaged answers record does not stop the lesson', async () => {
  const values = ['null', '{}', '"x"', '{"answers":5}', '[]', '{"answers":[1]}', 'not json',
    '{"answers":{"a1":null,"a2":7,"a3":"noun","a4":{"v":"adverb"}},"done":false}'];
  for (const value of values) {
    const label = `ielts.lesson.01 = ${value}`;
    const session = await open(LESSON, { storage: { [LESSON_KEY]: value } });
    const state = await flowState(session.page);
    assert.equal(state.count, count(1), `${label}: opens step 1`);
    assert.equal(state.visible, 1, `${label}: one screen shows`);
    assert.equal(await session.page.textContent('.score .num'), '0 / 16', `${label}: nothing counted as right`);
    const locked = await session.page.evaluate(() => document.querySelectorAll('.q button:disabled, .q input:disabled').length);
    assert.equal(locked, 0, `${label}: no question should load locked`);
    assert.deepEqual(session.errors, [], `${label}: no page errors on opening`);
    await answerThenReset(session, label);
    await session.context.close();
  }
});

test('a damaged position record opens a sane screen and is stored again in the current shape', async () => {
  const cases = [
    ['{"index":"abc"}', 1], ['NaN', 1], ['{"v":2,"screen":"nope"}', 1], ['null', 1], ['"x"', 1], ['[]', 1], ['{}', 1],
    ['{"index":99}', 1], ['{"index":-1}', 1], ['{"index":2.5}', 1], ['-3', 1], ['400', 1],
    ['{"v":2,"screen":"q-a2","times":"long","watched":7}', 4],
  ];
  for (const [value, step] of cases) {
    const label = `ielts.flow.01 = ${value}`;
    const session = await open(LESSON, { storage: { [FLOW_KEY]: value } });
    const state = await flowState(session.page);
    assert.equal(state.count, count(step), `${label}: opening step`);
    assert.equal(state.visible, 1, `${label}: one screen shows`);
    assert.deepEqual(session.errors, [], `${label}: no page errors on opening`);
    await session.page.click('.flow-nav .next');
    assert.equal((await flowState(session.page)).count, count(step + 1), `${label}: Next moves on`);
    assertFlowShape(await storedValue(session.page, FLOW_KEY), SCREENS[step], label);
    await answerThenReset(session, label);
    await session.context.close();
  }
});

test('entries that name no screen of the page are dropped from a stored position', async () => {
  const value = { v: 2, screen: 'q-a2', times: { 'w-types': 'soon', nope: 4, 'w-intro': 12.5, 'w-try': -1 }, watched: { nope: true, 'w-types': 'yes', 'w-try': true } };
  const { page, context, errors } = await open(LESSON, { storage: { [FLOW_KEY]: JSON.stringify(value) } });
  assert.equal((await flowState(page)).count, count(4));
  await page.click('.flow-nav .next'); // a question screen to a question screen: no clip position is touched
  assert.deepEqual(await storedValue(page, FLOW_KEY), { v: 2, screen: 'q-a3', times: { 'w-intro': 12.5 }, watched: { 'w-try': true } });
  assert.deepEqual(errors, []);
  await context.close();
});

test('a position keyed by screen number is rewritten by screen id', async () => {
  // The pilot's shape: index, times and watched all count screens from 0.
  const old = { index: 9, times: { 9: 150.5, 1: 50, 77: 3, abc: 1, 5: 'x' }, watched: { 1: true, 5: true, 40: true, 2: false } };
  const { page, context, goto, errors } = await open(LESSON, { storage: { [FLOW_KEY]: JSON.stringify(old) } });
  assert.equal((await flowState(page)).count, count(10));
  await page.click('.flow-nav .next'); // leaves the clip section untouched, so its stored second stays as it was
  assert.equal((await flowState(page)).count, count(11));
  assert.deepEqual(await storedValue(page, FLOW_KEY), {
    v: 2, screen: 'q-b1', times: { 'w-clue1': 150.5, 'w-types': 50 }, watched: { 'w-types': true, 'w-try': true },
  });
  // and the rewritten record is read back as it is
  await goto('');
  assert.equal((await flowState(page)).count, count(11));
  await goto('?step=6');
  assert.equal((await flowState(page)).nextReady, true, 'a section watched earlier keeps Next ready');
  assert.deepEqual(errors, []);
  await context.close();

  // The very first pilot stored only the step number.
  const first = await open(LESSON, { storage: { [FLOW_KEY]: '3' } });
  assert.equal((await flowState(first.page)).count, count(4));
  await first.page.click('.flow-nav .next');
  assert.deepEqual(await storedValue(first.page, FLOW_KEY), { v: 2, screen: 'q-a3', times: {}, watched: {} });
  await first.context.close();
});

test('a ?step= link does not move the place the learner resumes from', async () => {
  const { page, context, goto, errors } = await open(LESSON);
  assert.equal((await flowState(page)).count, count(1));
  await page.click('.flow-nav .next');
  assert.equal((await flowState(page)).count, count(2));
  await goto('?step=10');
  assert.equal((await flowState(page)).count, count(10));
  assert.equal((await storedValue(page, FLOW_KEY)).screen, 'w-types', 'the stored resume screen after a ?step visit');
  await goto('');
  assert.equal((await flowState(page)).count, count(2), 'opening without ?step resumes where Next left off');

  // Moving on from a linked screen is progress again.
  await goto('?step=10');
  await page.click('.flow-nav .next');
  assert.equal((await flowState(page)).count, count(11));
  await goto('');
  assert.equal((await flowState(page)).count, count(11));

  // A step that is not a number is ignored; one past the end opens the last screen. Neither moves the resume point.
  await goto('?step=abc');
  assert.equal((await flowState(page)).count, count(11));
  await goto('?step=99');
  assert.equal((await flowState(page)).count, count(25));
  await goto('');
  assert.equal((await flowState(page)).count, count(11));
  assert.deepEqual(errors, []);
  await context.close();
});

test('damaged viewing preferences do not stop the clip tools', async () => {
  for (const value of ['null', '"x"', '[]', '7', 'not json', '{"rate":"fast","captions":"no"}']) {
    const label = `ielts.player = ${value}`;
    const { page, context, errors } = await open(LESSON, { query: '?step=1', storage: { 'ielts.player': value } });
    assert.deepEqual(errors, [], `${label}: no page errors on opening`);
    const start = await page.evaluate(() => ({
      pressed: [...document.querySelectorAll('.player .speed button[aria-pressed="true"]')].map((b) => b.dataset.rate),
      captionShown: !document.querySelector('.player .caption').hidden,
      toggle: document.querySelector('.player .caption-toggle').checked,
    }));
    assert.deepEqual(start, { pressed: ['1'], captionShown: true, toggle: true }, `${label}: defaults`);
    await page.click('.player .speed button[data-rate="1.25"]');
    await page.uncheck('.player .caption-toggle');
    assert.deepEqual(await storedValue(page, 'ielts.player'), { rate: 1.25, captions: false }, `${label}: choices are stored`);
    assert.equal(await page.evaluate(() => document.querySelector('.player video').playbackRate), 1.25, `${label}: speed applies`);
    assert.equal(await page.evaluate(() => document.querySelector('.player .caption').hidden), true, `${label}: caption hides`);
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await context.close();
  }
});

test('the home page shows lesson progress whatever is stored', async () => {
  const cases = [
    ['null', 'ยังไม่เริ่ม'], ['"x"', 'ยังไม่เริ่ม'], ['{}', 'ยังไม่เริ่ม'], ['{"answers":5}', 'ยังไม่เริ่ม'], ['not json', 'ยังไม่เริ่ม'],
    ['{"answers":{"a1":null,"a2":{"v":"verb","ok":true},"a3":{"tries":2},"a4":{"v":"noun","ok":false,"tries":1}},"done":false}', 'กำลังเรียน, แบบฝึกถูก 1 จาก 16'],
    ['{"answers":{"a1":{"v":"noun","ok":true,"tries":1}},"done":true}', 'เรียนจบแล้ว, แบบฝึกถูก 1 จาก 16'],
  ];
  for (const [value, text] of cases) {
    const { page, context, errors } = await open('index.html', { storage: { [LESSON_KEY]: value } });
    assert.equal(await page.textContent('[data-lesson-state="01"]'), text, `ielts.lesson.01 = ${value}`);
    assert.deepEqual(errors, [], `ielts.lesson.01 = ${value}: no page errors`);
    await context.close();
  }
});
