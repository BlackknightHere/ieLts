// Baseline for the approved lesson 1 page. Written before any change to the lesson scripts:
// later steps must keep every test here green.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, closeBrowser, clipReady, flowState, expectedRange, clock, snapshot, answerCurrent } from './helpers.mjs';

const LESSON = 'lessons/01-word-types.html';
after(closeBrowser);

const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: expected about ${expected.toFixed(2)}, got ${actual.toFixed(2)}`);

test('lesson 1 has 25 screens and 16 uniquely named questions', async () => {
  const { page, context, errors } = await openPage(LESSON, { query: '?step=1' });
  const info = await page.evaluate(() => {
    const screens = [...document.querySelectorAll('.screen')];
    const ids = [...document.querySelectorAll('.q')].map((q) => q.dataset.id);
    return {
      screens: screens.length,
      watch: screens.filter((s) => s.dataset.type === 'watch').length,
      ask: screens.filter((s) => s.dataset.type === 'ask').length,
      done: screens.filter((s) => s.dataset.type === 'done').length,
      ids, lesson: document.querySelector('.flow').dataset.lesson,
    };
  });
  assert.equal(info.screens, 25);
  assert.equal(info.watch, 8);
  assert.equal(info.ask, 16);
  assert.equal(info.done, 1);
  assert.equal(info.ids.length, 16);
  assert.equal(new Set(info.ids).size, 16, 'question ids must be unique');
  assert.equal(info.lesson, '01');
  const state = await flowState(page);
  assert.equal(state.count, 'ขั้นที่ 1 จาก 25');
  assert.equal(state.visible, 1);
  assert.deepEqual(errors, []);
  await context.close();
});

test('the clip loads and plays', async () => {
  const { page, context, errors } = await openPage(LESSON, { query: '?step=2' });
  await clipReady(page);
  const range = await expectedRange(page, 1);
  await page.click('.pp');
  await page.waitForTimeout(1500);
  const state = await flowState(page);
  assert.equal(state.videoError, null);
  assert.equal(state.paused, false, 'the clip should be playing');
  assert.ok(state.time > range.start + 0.5, `currentTime should advance past the section start, got ${state.time}`);
  assert.deepEqual(errors, []);
  await context.close();
});

test('every watch screen plays exactly its section of the clip', async () => {
  const { page, context, goto } = await openPage(LESSON, { query: '?step=1' });
  const watchIndexes = await page.evaluate(() => [...document.querySelectorAll('.screen')].map((s, i) => (s.dataset.type === 'watch' ? i : -1)).filter((i) => i >= 0));
  for (const i of watchIndexes) {
    await goto('?step=' + (i + 1));
    await clipReady(page);
    await page.waitForTimeout(250);
    const range = await expectedRange(page, i);
    const state = await flowState(page);
    assert.equal(state.segtime.split(' / ')[1], clock(range.end - range.start), `section length on screen ${i + 1}`);
    near(state.time, range.start, 0.2, `start position on screen ${i + 1}`);
  }
  // One section played through to its end: it must stop there and mark Next as ready.
  await goto('?step=2');
  await clipReady(page);
  const range = await expectedRange(page, 1);
  await page.click('.pp');
  await page.waitForTimeout(400);
  await page.evaluate((t) => { document.querySelector('video').currentTime = t; }, range.end - 1);
  await page.waitForTimeout(2200);
  const end = await flowState(page);
  assert.equal(end.paused, true, 'the clip should stop at the section end');
  near(end.time, range.end, 0.3, 'stop position');
  assert.equal(end.nextReady, true);
  await context.close();
});

test('every question is marked right with its keyed answer', async () => {
  const { page, context, goto, errors } = await openPage(LESSON, { query: '?step=1' });
  const askSteps = await page.evaluate(() => [...document.querySelectorAll('.screen')].map((s, i) => (s.dataset.type === 'ask' ? i + 1 : 0)).filter(Boolean));
  for (const step of askSteps) {
    await goto('?step=' + step);
    const result = await answerCurrent(page, true);
    assert.match(result.cls, /is-right/, `question ${result.id}`);
    assert.equal(result.whyHidden, false, `explanation of ${result.id} should show`);
    assert.ok(result.why.startsWith('ถูก'), `explanation of ${result.id} should start with ถูก`);
    assert.equal((await flowState(page)).nextReady, true, `Next should be ready after ${result.id}`);
  }
  await goto('?step=25');
  assert.equal(await page.textContent('.score .num'), '16 / 16');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a wrong answer is marked wrong and shows the keyed answer', async () => {
  const { page, context, goto } = await openPage(LESSON, { query: '?step=1' });
  const askSteps = await page.evaluate(() => [...document.querySelectorAll('.screen')].map((s, i) => (s.dataset.type === 'ask' ? i + 1 : 0)).filter(Boolean));
  for (const step of askSteps) {
    await goto('?step=' + step);
    const answer = await page.evaluate(() => document.querySelector('.screen:not([hidden]) .q').dataset.answer);
    const result = await answerCurrent(page, false);
    assert.match(result.cls, /is-wrong/, `question ${result.id}`);
    assert.ok(result.why.includes(answer), `explanation of ${result.id} should name the answer "${answer}"`);
    if ('stillOpenAfterWrong' in result) {
      assert.equal(result.stillOpenAfterWrong, true, `gap ${result.id} should allow another try after a wrong word`);
      assert.equal(result.value, answer);
      assert.equal(result.locked, true);
    }
  }
  await goto('?step=25');
  assert.equal(await page.textContent('.score .num'), '0 / 16');
  await context.close();
});

test('leaving mid-section and coming back resumes two seconds earlier', async () => {
  // Reach step 2 the way a learner does (Next), not by a ?step= link: a deep link is a visit, not progress.
  const { page, context, goto } = await openPage(LESSON);
  await clipReady(page);
  await page.click('.flow-nav .next'); // the section starts playing after this click
  await clipReady(page);
  const range = await expectedRange(page, 1);
  await page.waitForTimeout(500);
  assert.equal((await flowState(page)).paused, false, 'Next should start the section');
  await page.evaluate((t) => { document.querySelector('video').currentTime = t; }, range.start + 9);
  await page.waitForTimeout(600);
  await page.click('.pp');
  await page.waitForTimeout(200);
  const left = (await flowState(page)).time;
  assert.ok(left >= range.start + 5, 'the test must leave at least 5 seconds into the section');
  await goto('');
  await clipReady(page);
  await page.waitForTimeout(300);
  const back = await flowState(page);
  assert.equal(back.count, 'ขั้นที่ 2 จาก 25');
  near(back.time, left - 2, 0.6, 'resume position');
  // opening again without playing must not slide further back
  await goto('');
  await clipReady(page);
  await page.waitForTimeout(300);
  near((await flowState(page)).time, left - 2, 0.6, 'position after reopening untouched');
  await context.close();
});

test('progress saved by earlier versions is restored', async () => {
  // Shapes written by the pilot: answers keyed by question id, flow keyed by screen position.
  const probe = await openPage(LESSON, { query: '?step=10' });
  const clue = await expectedRange(probe.page, 9);
  await probe.context.close();
  const left = clue.start + 12;
  const storage = {
    'ielts.lesson.01': JSON.stringify({ answers: { a1: { v: 'noun', ok: true }, c5: { v: 'chain', ok: false } }, done: false }),
    'ielts.flow.01': JSON.stringify({ index: 9, times: { 9: left }, watched: { 1: true } }),
  };
  const { page, context, goto, errors } = await openPage(LESSON, { storage });
  await clipReady(page);
  await page.waitForTimeout(300);
  const state = await flowState(page);
  assert.equal(state.count, 'ขั้นที่ 10 จาก 25');
  near(state.time, left - 2, 0.6, 'restored clip position');
  await goto('?step=2');
  assert.equal((await flowState(page)).nextReady, true, 'a section watched earlier keeps Next ready');
  await goto('?step=3');
  const a1 = await page.evaluate(() => { const q = document.querySelector('.q[data-id="a1"]'); return { cls: q.className, locked: [...q.querySelectorAll('.choices button')].every((b) => b.disabled) }; });
  assert.match(a1.cls, /is-right/);
  assert.equal(a1.locked, true);
  await goto('?step=25');
  assert.equal(await page.textContent('.score .num'), '1 / 16');
  assert.deepEqual(errors, []);
  await context.close();

  // The very first pilot stored only the step number.
  const old = await openPage(LESSON, { storage: { 'ielts.flow.01': '3' } });
  assert.equal((await flowState(old.page)).count, 'ขั้นที่ 4 จาก 25');
  await old.context.close();
});

test('lesson 1 teaching text is unchanged', async () => {
  const { page, context } = await openPage(LESSON, { query: '?step=1' });
  const text = await page.evaluate(() => {
    const clean = (s) => s.replace(/\s+/g, ' ').trim();
    const lines = [...document.querySelectorAll('.screen')].map((sc, i) => {
      const copy = sc.cloneNode(true);
      // Leave out what is not teaching text: the clip player and passage (they move between screens)
      // and regions a script fills in from the learner's own progress (marked data-live).
      copy.querySelectorAll('[data-shared], [data-live]').forEach((n) => n.remove());
      // The length of a clip section comes from the clip, and changes with the voice that narrates it.
      if (sc.dataset.type === 'watch') copy.querySelector('.kind').textContent = 'ดูคลิป';
      return `[${i + 1} ${sc.dataset.type}] ${clean(copy.textContent)}`;
    });
    lines.push('[passage] ' + clean(document.querySelector('[data-shared="passage"]').textContent));
    return lines.join('\n') + '\n';
  });
  const { expected, written } = snapshot('lesson-01-flow.txt', text);
  if (written) console.log('snapshot written: video/test/fixtures/lesson-01-flow.txt');
  assert.equal(text, expected);
  await context.close();
});
