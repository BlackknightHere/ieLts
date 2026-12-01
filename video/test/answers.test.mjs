// Answer checking, counted tries and the missed-questions list, on test pages that carry the
// question shapes lessons 2 onward use (see fixtures/pages). The last tests run on lesson 1 itself.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { openPage, closeBrowser, flowState, fixturePage, storedValue } from './helpers.mjs';

const PRACTICE = fixturePage('practice.html'); // no clip; screens q-g1, q-g2, q-m1, q-m2, done
const ONE_PAGE = fixturePage('one-page.html'); // no step-by-step flow
const LESSON = 'lessons/01-word-types.html';
const KEY = 'ielts.lesson.t1';
const GENERIC_HINT = 'ยังไม่ถูก ลองอีกครั้ง หรือกดดูเฉลย';
after(closeBrowser);

async function open(rel, options) {
  const session = await openPage(rel, options);
  session.page.setDefaultTimeout(5000); // a missing element should fail the test quickly
  return session;
}

// How one question looks to the learner right now.
const look = (page, id) => page.evaluate((qid) => {
  const q = document.querySelector(`.q[data-id="${qid}"]`);
  const input = q.querySelector('input[type=text]');
  const why = q.querySelector('.why');
  const controls = [...q.querySelectorAll('.choices button, .actions button, input[type=text]')];
  const ref = q.dataset.ref && document.getElementById(q.dataset.ref);
  return {
    cls: q.className.replace(/^q ?/, ''),
    why: why.textContent.replace(/\s+/g, ' ').trim(),
    whyShown: !why.hidden,
    value: input ? input.value : null,
    open: controls.every((c) => !c.disabled),
    locked: controls.every((c) => c.disabled),
    marked: [...q.querySelectorAll('.choices button')].filter((b) => /correct|chosen|right|wrong/.test(b.className)).length,
    evidence: ref ? ref.classList.contains('evidence') : null,
  };
}, id);
const tryWord = async (page, id, word) => {
  await page.fill('#' + id, word);
  await page.click(`.q[data-id="${id}"] .check`);
};
const record = async (page, id, key = KEY) => ((await storedValue(page, key)) || { answers: {} }).answers[id];
// The rows of the missed-questions list, without their buttons.
const missedRows = (page) => page.evaluate(() => [...document.querySelectorAll('.missed li')].map((li) => {
  const copy = li.cloneNode(true);
  copy.querySelectorAll('button').forEach((b) => b.remove());
  return copy.textContent.replace(/\s+/g, ' ').trim();
}));

test('a practice page without a clip steps through every screen', async () => {
  const { page, context, goto, errors } = await open(PRACTICE);
  let state = await flowState(page);
  assert.equal(state.count, 'ขั้นที่ 1 จาก 5');
  assert.equal(state.visible, 1);
  assert.equal(state.type, 'ask');
  assert.equal(await page.textContent('.screen:not([hidden]) .kind'), 'ฝึก ข้อ 1 จาก 4');
  assert.equal(await page.isVisible('.screen:not([hidden]) .passage'), true, 'the passage shows beside the first question');
  for (let step = 2; step <= 5; step++) {
    await page.click('.flow-nav .next');
    state = await flowState(page);
    assert.equal(state.count, `ขั้นที่ ${step} จาก 5`);
    assert.equal(state.visible, 1);
  }
  assert.equal(state.type, 'done');
  assert.equal(await page.isVisible('.flow-nav .next'), false, 'the last screen has no Next');
  await page.click('.flow-nav .prev');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 4 จาก 5');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 3 จาก 5');
  await page.keyboard.press('ArrowRight');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 4 จาก 5');
  assert.deepEqual(await storedValue(page, 'ielts.flow.t1'), { v: 2, screen: 'q-m2', times: {}, watched: {} });
  await goto('?step=2');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 2 จาก 5');
  assert.equal(await page.isVisible('.screen:not([hidden]) .passage'), true, 'the passage moves to the screen that uses it');
  await goto('');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 4 จาก 5', 'the page resumes where the learner was');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a gap takes its keyed answer and its listed variants in any letter case', async () => {
  const right = [['g1', 1, 'grey'], ['g1', 1, 'GREY'], ['g1', 1, '  Gray '], ['g1', 1, 'grey   STONE'], ['g2', 2, 'new york'], ['g2', 2, 'NEW  York']];
  for (const [id, step, word] of right) {
    const { page, context, errors } = await open(PRACTICE, { query: '?step=' + step });
    await tryWord(page, id, word);
    const q = await look(page, id);
    assert.equal(q.cls, 'is-right', `"${word}" should be right for ${id}`);
    assert.equal(q.locked, true, `${id} should lock after "${word}"`);
    assert.ok(q.why.startsWith('ถูก '), `explanation after "${word}" should start with ถูก`);
    assert.deepEqual(errors, []);
    await context.close();
  }
  for (const word of ['green', 'greystone', 'gr ey']) {
    const { page, context } = await open(PRACTICE, { query: '?step=1' });
    await tryWord(page, 'g1', word);
    const q = await look(page, 'g1');
    assert.equal(q.cls, 'is-wrong', `"${word}" should not be right`);
    assert.equal(q.open, true, `the gap stays open after "${word}"`);
    await context.close();
  }
});

test('a wrong word leaves the gap open with a hint, and the right word then shows the real explanation', async () => {
  const { page, context, goto, errors } = await open(PRACTICE, { query: '?step=1' });
  await tryWord(page, 'g1', 'green');
  let q = await look(page, 'g1');
  assert.equal(q.open, true);
  assert.equal(q.cls, 'is-wrong');
  assert.equal(q.whyShown, true);
  assert.equal(q.why, GENERIC_HINT);
  assert.equal(q.evidence, false, 'the passage must not show where the answer is yet');
  await tryWord(page, 'g1', 'Grey');
  q = await look(page, 'g1');
  assert.equal(q.cls, 'is-right');
  assert.equal(q.locked, true);
  assert.equal(q.why, 'ถูก บทความเขียนว่า grey stone คำที่บอกสีของหินคือ grey', 'the explanation keeps its own wording, bold text included');
  assert.equal(q.evidence, true);

  // A question may carry its own hint.
  await goto('?step=2');
  await tryWord(page, 'g2', 'london');
  q = await look(page, 'g2');
  assert.equal(q.why, 'ยังไม่ถูก ดูชื่อเมืองในประโยคแรกอีกครั้ง');
  assert.equal(q.open, true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a wrong answer names the right one, by its label when it has one', async () => {
  const { page, context, goto } = await open(PRACTICE, { query: '?step=3' });
  await page.click('.q[data-id="m1"] .choices button[data-v="t"]');
  let q = await look(page, 'm1');
  assert.equal(q.cls, 'is-wrong');
  assert.equal(q.locked, true);
  assert.ok(q.why.startsWith('ยังไม่ถูก คำตอบคือ NOT GIVEN บทความบอกว่า'), `got: ${q.why}`);

  await goto('?step=4'); // no label: the keyed answer itself
  await page.click('.q[data-id="m2"] .choices button[data-v="noun"]');
  q = await look(page, 'm2');
  assert.ok(q.why.startsWith('ยังไม่ถูก คำตอบคือ verb อยู่หลังประธาน'), `got: ${q.why}`);

  await goto('?step=2'); // a revealed gap shows the keyed answer as it is written
  await page.click('.q[data-id="g2"] .reveal');
  q = await look(page, 'g2');
  assert.equal(q.value, 'New York');
  assert.equal(q.locked, true);
  assert.ok(q.why.startsWith('ยังไม่ถูก คำตอบคือ New York ช่องว่างอยู่หลัง in'), `got: ${q.why}`);
  await context.close();
});

test('every submitted attempt is counted', async () => {
  const { page, context, goto, errors } = await open(PRACTICE, { query: '?step=1' });
  await page.click('.q[data-id="g1"] .check'); // nothing typed: not an attempt
  assert.equal(await record(page, 'g1'), undefined);
  await tryWord(page, 'g1', 'green');
  assert.deepEqual(await record(page, 'g1'), { tries: 1 }, 'a wrong word that leaves the gap open stores only the count');
  await tryWord(page, 'g1', 'blue');
  assert.deepEqual(await record(page, 'g1'), { tries: 2 });
  await tryWord(page, 'g1', 'Grey');
  assert.deepEqual(await record(page, 'g1'), { v: 'Grey', ok: true, tries: 3 }); // kept as it was typed

  await goto('?step=2');
  await page.click('.q[data-id="g2"] .reveal'); // looking at the answer is not an attempt
  assert.deepEqual(await record(page, 'g2'), { v: 'New York', ok: false, tries: 0 });

  await goto('?step=3');
  await page.click('.q[data-id="m1"] .choices button[data-v="f"]');
  assert.deepEqual(await record(page, 'm1'), { v: 'f', ok: false, tries: 1 });

  await goto('?step=4');
  await page.click('.q[data-id="m2"] .choices button[data-v="verb"]');
  assert.deepEqual(await record(page, 'm2'), { v: 'verb', ok: true, tries: 1 });
  assert.equal(await page.textContent('.score .num'), '2 / 4');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a question that was tried but not finished is open again after a reload', async () => {
  const first = await open(PRACTICE);
  await tryWord(first.page, 'g1', 'green');
  await first.goto('');
  let q = await look(first.page, 'g1');
  assert.deepEqual({ open: q.open, whyShown: q.whyShown, cls: q.cls, value: q.value }, { open: true, whyShown: false, cls: '', value: '' });
  assert.deepEqual(first.errors, []);
  await first.context.close();

  // Stored records of every kind: tried only (both question kinds), and an answer stored before tries were counted.
  const storage = { [KEY]: JSON.stringify({ answers: { g1: { tries: 2 }, m1: { tries: 1 }, m2: { v: 'verb', ok: true } }, done: false }) };
  const { page, context, errors } = await open(PRACTICE, { storage });
  q = await look(page, 'g1');
  assert.equal(q.open, true, 'a gap with only tries stored is open');
  q = await look(page, 'm1');
  assert.deepEqual({ open: q.open, marked: q.marked, whyShown: q.whyShown }, { open: true, marked: 0, whyShown: false }, 'a choice with only tries stored is open');
  q = await look(page, 'm2');
  assert.deepEqual({ locked: q.locked, cls: q.cls }, { locked: true, cls: 'is-right' }, 'an answer stored without tries still shows');
  assert.equal(await page.textContent('.score .num'), '1 / 4');
  await tryWord(page, 'g1', 'gray');
  assert.deepEqual(await record(page, 'g1'), { v: 'gray', ok: true, tries: 3 }, 'tries carry on from the stored count');
  assert.deepEqual(errors, []);
  await context.close();
});

test('the finish screen lists the missed questions, and retry reopens one on its own screen', async () => {
  const storage = { [KEY]: JSON.stringify({ answers: {
    g1: { v: 'grey', ok: true, tries: 1 }, g2: { v: 'New York', ok: false, tries: 2 }, m1: { v: 't', ok: false, tries: 1 },
  }, done: false }) };
  const { page, context, errors } = await open(PRACTICE, { query: '?step=5', storage });
  assert.equal(await page.isVisible('.missed'), true);
  assert.deepEqual(await missedRows(page), ['ข้อ 2 A bridge opened in ____ in 1883.', 'ข้อ 3 The village paid for the old bridge.']);
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.missed li button')].map((b) => b.textContent)), ['ลองใหม่', 'ลองใหม่']);
  assert.equal(await page.textContent('.score .num'), '1 / 4');

  await page.click('.missed li:nth-child(2) button'); // ข้อ 3
  let state = await flowState(page);
  assert.equal(state.count, 'ขั้นที่ 3 จาก 5', 'retry shows the question on its own screen');
  assert.equal(state.visible, 1);
  assert.equal(state.nextReady, false, 'the reopened question is not answered yet');
  let q = await look(page, 'm1');
  assert.deepEqual({ open: q.open, marked: q.marked, whyShown: q.whyShown, cls: q.cls }, { open: true, marked: 0, whyShown: false, cls: '' });
  assert.deepEqual(await record(page, 'm1'), { tries: 1 }, 'retry forgets the answer and keeps the count');

  await page.click('.q[data-id="m1"] .choices button[data-v="ng"]');
  q = await look(page, 'm1');
  assert.equal(q.cls, 'is-right');
  assert.ok(q.why.startsWith('ถูก บทความบอกว่า'), `got: ${q.why}`);
  assert.deepEqual(await record(page, 'm1'), { v: 'ng', ok: true, tries: 2 });

  // From a reopened question, Next leads back to the finish screen.
  assert.equal(await page.textContent('.flow-nav .next'), 'กลับไปจอสุดท้าย');
  await page.click('.flow-nav .next');
  state = await flowState(page);
  assert.equal(state.count, 'ขั้นที่ 5 จาก 5');
  assert.deepEqual(await missedRows(page), ['ข้อ 2 A bridge opened in ____ in 1883.']);
  assert.equal(await page.textContent('.score .num'), '2 / 4');
  await page.click('.flow-nav .prev');
  assert.equal(await page.textContent('.flow-nav .next'), 'ถัดไป', 'ordinary moves use the ordinary Next');
  assert.deepEqual(errors, []);
  await context.close();
});

test('retry on a gap clears the word, the explanation and the underline in the passage', async () => {
  const storage = { [KEY]: JSON.stringify({ answers: { g1: { v: 'grey', ok: false, tries: 0 } }, done: false }) };
  const { page, context, errors } = await open(PRACTICE, { query: '?step=5', storage });
  let q = await look(page, 'g1');
  assert.deepEqual({ locked: q.locked, value: q.value, evidence: q.evidence, cls: q.cls }, { locked: true, value: 'grey', evidence: true, cls: 'is-wrong' });
  assert.deepEqual(await missedRows(page), ['ข้อ 1 The village bridge was made of ____ stone.']);

  await page.click('.missed li button');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 1 จาก 5');
  q = await look(page, 'g1');
  assert.deepEqual({ open: q.open, value: q.value, evidence: q.evidence, cls: q.cls, whyShown: q.whyShown }, { open: true, value: '', evidence: false, cls: '', whyShown: false });
  assert.deepEqual(await record(page, 'g1'), { tries: 0 });

  await tryWord(page, 'g1', 'green');
  assert.equal((await look(page, 'g1')).why, GENERIC_HINT);
  await tryWord(page, 'g1', 'gray');
  q = await look(page, 'g1');
  assert.equal(q.cls, 'is-right');
  assert.equal(q.why, 'ถูก บทความเขียนว่า grey stone คำที่บอกสีของหินคือ grey');
  assert.deepEqual(await record(page, 'g1'), { v: 'gray', ok: true, tries: 2 });
  assert.deepEqual(errors, []);
  await context.close();
});

test('the missed list shows nothing before the first answer, then says when nothing was missed', async () => {
  const { page, context, goto, errors } = await open(PRACTICE, { query: '?step=5' });
  assert.equal(await page.isVisible('.missed'), false, 'nothing to show before any answer');
  assert.equal((await page.textContent('.missed')).trim(), '');
  await goto('?step=1');
  await tryWord(page, 'g1', 'green'); // tried, not finished: still nothing to list
  await goto('?step=5');
  assert.equal(await page.isVisible('.missed'), false);
  await goto('?step=4');
  await page.click('.q[data-id="m2"] .choices button[data-v="verb"]');
  await goto('?step=5');
  assert.equal(await page.isVisible('.missed'), true);
  assert.equal((await page.textContent('.missed')).trim(), 'ไม่มีข้อที่พลาด');
  assert.equal(await page.locator('.missed button').count(), 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('on a page without steps, retry reopens the question where it is', async () => {
  const key = 'ielts.lesson.t2';
  const { page, context, errors } = await open(ONE_PAGE);
  assert.equal(await page.isVisible('.missed'), false);
  await page.click('.q[data-id="p1"] .choices button[data-v="noun"]');
  await page.click('.q[data-id="p2"] .reveal');
  assert.deepEqual(await missedRows(page), ['ข้อ 1 Engineers tested the bridge twice.', 'ข้อ 2 The bicycle had two wheels and a ____.']);
  await page.click('.missed li:nth-child(1) button');
  const q = await look(page, 'p1');
  assert.deepEqual({ open: q.open, marked: q.marked, whyShown: q.whyShown, cls: q.cls }, { open: true, marked: 0, whyShown: false, cls: '' });
  assert.deepEqual(await record(page, 'p1', key), { tries: 1 });
  assert.deepEqual(await missedRows(page), ['ข้อ 2 The bicycle had two wheels and a ____.']);
  assert.equal(await page.evaluate(() => { const box = document.querySelector('.q[data-id="p1"]').getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight; }), true, 'the reopened question is in view');
  await page.click('.q[data-id="p1"] .choices button[data-v="verb"]');
  assert.equal(await page.textContent('.score .num'), '1 / 2');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a page whose screens have no id still steps, remembers its place and reopens a missed question', async () => {
  const { page, context, goto, errors } = await open(fixturePage('unnamed.html'));
  await page.click('.q[data-id="u1"] .choices button[data-v="noun"]'); // wrong
  await page.click('.flow-nav .next');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 2 จาก 3');
  assert.deepEqual(await storedValue(page, 'ielts.flow.t3'), { v: 2, screen: 's2', times: {}, watched: {} }, 'a screen without an id is known by its position');
  await goto('');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 2 จาก 3');
  await page.click('.flow-nav .next');
  assert.deepEqual(await missedRows(page), ['ข้อ 1 Engineers tested the bridge twice.']);
  await page.click('.missed li button');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 1 จาก 3');
  assert.equal((await look(page, 'u1')).open, true);
  assert.deepEqual(errors, []);
  await context.close();
});

test('lesson 1 lists its missed questions on the last screen', async () => {
  const storage = { 'ielts.lesson.01': JSON.stringify({ answers: { a1: { v: 'noun', ok: true }, a3: { v: 'verb', ok: false }, c5: { v: 'chain', ok: false } }, done: false }) };
  const { page, context, errors } = await open(LESSON, { query: '?step=25', storage });
  assert.deepEqual(await missedRows(page), ['ข้อ 3 It was a dangerous journey.', 'ข้อ 16 The safety bicycle had two equal wheels and a ____.']);
  await page.click('.missed li:nth-child(2) button');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 23 จาก 25');
  const q = await look(page, 'c5');
  assert.deepEqual({ open: q.open, value: q.value, evidence: q.evidence }, { open: true, value: '', evidence: false });
  await tryWord(page, 'c5', 'Chain');
  await page.click('.flow-nav .next');
  assert.equal((await flowState(page)).count, 'ขั้นที่ 25 จาก 25');
  assert.equal(await page.textContent('.score .num'), '2 / 16');
  assert.deepEqual(await missedRows(page), ['ข้อ 3 It was a dangerous journey.']);
  assert.deepEqual(errors, []);
  await context.close();
});

test('lesson 1 keeps its own wording for the retry hint', async () => {
  const { page, context } = await open(LESSON, { query: '?step=19' });
  await tryWord(page, 'c1', 'metal');
  const q = await look(page, 'c1');
  assert.equal(q.why, 'ยังไม่ถูก ดูคำข้าง ๆ ช่องว่างอีกครั้ง แล้วลองใหม่ หรือกดดูเฉลย');
  assert.equal(q.open, true);
  await context.close();
});

test('the score counts only the questions that are on the page', async () => {
  const ok = (v) => ({ v, ok: true, tries: 1 });
  const stored = JSON.stringify({ answers: { a1: ok('noun'), gone1: ok('x'), gone2: ok('y') }, done: false });
  const { page, context } = await open(LESSON, { query: '?step=25', storage: { 'ielts.lesson.01': stored } });
  assert.equal(await page.textContent('.score .num'), '1 / 16', 'answers stored for questions the page no longer has are not counted');
  await context.close();
});

test('a right gap answer is kept as the learner typed it', async () => {
  const { page, context, goto } = await open(LESSON, { query: '?step=21' }); // question c3, key "pedals"
  const q = '.screen:not([hidden]) .q';
  assert.equal(await page.getAttribute(q, 'data-id'), 'c3');
  await page.fill(q + ' input', '  Pedals ');
  await page.click(q + ' .check');
  assert.match(await page.getAttribute(q, 'class'), /is-right/);
  assert.equal((await storedValue(page, 'ielts.lesson.01')).answers.c3.v, 'Pedals');
  await goto('?step=21');
  assert.equal(await page.inputValue(q + ' input'), 'Pedals', 'after a reload the answer is shown as it was typed');
  assert.match(await page.getAttribute(q, 'class'), /is-right/);
  await context.close();
});
