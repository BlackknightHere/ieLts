// The home page: the course list drawn from course.js, the continue button, the score log,
// and the backup file. Opened by file:// URL, the way the learner opens the site.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPage, getBrowser, closeBrowser, siteUrl, storedValue } from './helpers.mjs';

const HOME = 'index.html';
const SITE = fileURLToPath(new URL('../../site/', import.meta.url));
const fixture = (name) => fileURLToPath(new URL('./fixtures/home/' + name, import.meta.url));
const BLANK = siteUrl('../video/test/fixtures/pages/blank.html');
const LESSON_KEY = 'ielts.lesson.01';
const FLOW_KEY = 'ielts.flow.01';
const LESSON_1 = 'lessons/01-word-types.html';
after(closeBrowser);

// The home page in a fresh browser, with stored values written first. Any dialog the page opens
// is recorded: messages belong in the page, never in an alert or a confirm box.
async function open(options) {
  const session = await openPage(HOME, options);
  session.page.setDefaultTimeout(5000); // a missing element should fail the test quickly
  session.dialogs = [];
  session.page.on('dialog', (d) => { session.dialogs.push(d.type() + ': ' + d.message()); d.dismiss(); });
  return session;
}

// The same, with a script that runs in the page before any of the site's own scripts.
async function openWith({ init, arg, storage = null, viewport = { width: 1280, height: 800 } }) {
  const context = await (await getBrowser()).newContext({ viewport });
  await context.addInitScript(init, arg);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (storage) {
    await page.goto(BLANK);
    await page.evaluate((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, storage);
  }
  await page.goto(siteUrl(HOME));
  return { page, context, errors };
}

// Everything in localStorage, as the raw strings.
const rawStorage = (page) => page.evaluate(() => {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); out[k] = localStorage.getItem(k); }
  return out;
});
// Today's date on the page's own clock, in the form the score log stores.
const today = (page) => page.evaluate(() => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
});
const text = (page, selector) => page.evaluate((s) => document.querySelector(s).textContent.replace(/\s+/g, ' ').trim(), selector);
const shown = (page, selector) => page.evaluate((s) => { const el = document.querySelector(s); return !!el && !el.hidden; }, selector);
const scoreRows = (page) => page.evaluate(() => [...document.querySelectorAll('#score-table tbody tr')]
  .map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.replace(/\s+/g, ' ').trim())));
const continueButton = (page) => page.evaluate(() => {
  const a = document.querySelector('#continue');
  return { href: a.getAttribute('href'), text: a.textContent.trim(), count: document.querySelectorAll('#continue').length };
});
const openWeeks = (page) => page.evaluate(() => [...document.querySelectorAll('#weeks details.week[open]')].map((d) => d.dataset.week));
const lesson = (answers, done) => JSON.stringify({ answers, done });
const right = (v) => ({ v, ok: true, tries: 1 });
const mocks = (...rows) => JSON.stringify(rows.map(([date, name, reading, listening]) => ({ date, name, reading, listening })));

// ---------- the course list ----------

test('course.js lists weeks 0 to 12 with 46 lessons, and every released lesson has its page', async () => {
  const { page, context } = await open();
  const course = await page.evaluate(() => window.COURSE);
  assert.deepEqual(course.weeks.map((w) => w.n), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  const lessons = [], practice = [];
  for (const week of course.weeks) {
    assert.ok(typeof week.title === 'string' && week.title, `week ${week.n} has a title`);
    for (const item of week.items) {
      assert.ok(typeof item.title === 'string' && item.title.trim(), `an item of week ${week.n} has a title`);
      assert.ok(!/—|–/.test(item.title), `"${item.title}" has no dash`);
      if (item.type === 'lesson') lessons.push({ ...item, week: week.n });
      else { assert.equal(item.type, 'practice'); practice.push(item.id); }
    }
  }
  assert.deepEqual(lessons.map((l) => l.id), Array.from({ length: 46 }, (_, i) => String(i + 1).padStart(2, '0')));
  const perWeek = course.weeks.map((w) => lessons.filter((l) => l.week === w.n).length);
  assert.deepEqual(perWeek, [0, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 2]);
  assert.equal(new Set(practice).size, practice.length, 'practice ids are unique');
  for (const week of course.weeks) assert.ok(week.items.some((i) => i.type === 'practice'), `week ${week.n} has a practice task`);
  assert.deepEqual(lessons.filter((l) => l.released).map((l) => l.id), ['01', '02', '03', '04', '05', '06', '07', '08']);
  assert.deepEqual(lessons.filter((l) => l.draft).map((l) => l.id), [], 'no listed lesson is a draft: every clip has the final voice');
  for (const l of lessons) {
    assert.equal(typeof l.released, 'boolean', `lesson ${l.id}: released is true or false`);
    assert.equal(typeof l.draft, 'boolean', `lesson ${l.id}: draft is true or false`);
    assert.ok(l.released || !l.draft, `lesson ${l.id}: only a lesson that has its page can be a draft`);
    if (!l.released) continue;
    const file = path.join(SITE, 'lessons', l.slug + '.html');
    assert.ok(fs.existsSync(file), `lesson ${l.id}: ${file} exists`);
    const questions = (fs.readFileSync(file, 'utf8').match(/<div class="q"[ >]/g) || []).length;
    assert.equal(l.questions, questions, `lesson ${l.id}: the number of questions matches its page`);
  }
  // titles as the plan lists them
  assert.equal(lessons[1].title, 'โครงประโยค ประธาน กริยา กรรม');
  assert.equal(lessons[7].title, 'True False Not Given');
  assert.equal(lessons[45].title, 'กิจวัตรวันสอบ');
  await context.close();
});

test('the home page draws 13 week groups and 46 lessons, and links only the lessons that have a page', async () => {
  const { page, context, errors } = await open();
  const seen = await page.evaluate(() => ({
    weeks: [...document.querySelectorAll('#weeks details.week')].map((d) => d.dataset.week),
    lessons: [...document.querySelectorAll('#weeks [data-lesson-id]')].map((li) => li.dataset.lessonId),
    links: [...document.querySelectorAll('#weeks a')].map((a) => a.getAttribute('href')),
    locked: [...document.querySelectorAll('#weeks li.soon')].map((li) => ({
      state: li.querySelector('.state').textContent, link: !!li.querySelector('a'), title: li.querySelector('.title').textContent,
    })),
    practice: [...document.querySelectorAll('#weeks input[type="checkbox"][data-practice]')].length,
    scripts: [...document.scripts].map((s) => s.getAttribute('src') + '|' + s.type),
  }));
  assert.deepEqual(seen.weeks, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']);
  assert.equal(seen.lessons.length, 46);
  assert.equal(new Set(seen.lessons).size, 46);
  assert.deepEqual(seen.links, [LESSON_1, 'lessons/02-sentence-skeleton.html', 'lessons/03-skim-scan-keywords.html', 'lessons/04-gap-fill.html',
    'lessons/05-present-past-simple.html', 'lessons/06-perfect-continuous-future.html',
    'lessons/07-subject-verb-agreement.html', 'lessons/08-true-false-not-given.html']);
  assert.equal(seen.locked.length, 38);
  assert.ok(seen.locked.every((l) => l.state === 'ยังไม่เปิด' && !l.link), 'lessons not released say so and are not links');
  assert.equal(seen.locked[0].title, 'คำนาม พหูพจน์ a an the');
  assert.equal(seen.practice, 13, 'one practice task with a checkbox in each week');
  assert.deepEqual(await openWeeks(page), ['1'], 'the week of the lesson to study next is the open one');
  assert.deepEqual(seen.scripts, ['assets/course.js|', 'assets/app.js|', 'assets/home.js|'], 'plain script tags, in this order');
  assert.match(await text(page, '#plan'), /15 จาก 40.*19 จาก 40.*23 จาก 40/, 'the 12-week strip keeps its targets');
  const strip = await page.evaluate(() => {
    const style = getComputedStyle(document.querySelector('.phases .weeks'));
    return { rule: style.borderTopWidth, gap: style.marginTop };
  });
  assert.deepEqual(strip, { rule: '0px', gap: '0px' }, 'the styles of the week list do not leak into the 12-week strip');

  // a closed week opens from its heading
  await page.click('#weeks details.week[data-week="5"] > summary');
  assert.deepEqual(await openWeeks(page), ['1', '5']);
  assert.ok(await page.isVisible('#weeks [data-lesson-id="17"]'));

  // the highlighter demo still works as before
  await page.click('.demo .legend button[data-type="noun"]');
  assert.equal(await page.getAttribute('.demo', 'data-only'), 'noun');
  assert.equal(await page.getAttribute('.demo .legend button[data-type="noun"]', 'aria-pressed'), 'true');
  await page.click('.demo .legend button[data-type="noun"]');
  assert.equal(await page.getAttribute('.demo', 'data-only'), null);
  assert.deepEqual(errors, [], 'no page errors');
  await context.close();
});

// A draft is a lesson whose page is written but whose clip still has the trial voice.
test('a lesson listed as a draft can be opened like any other, and is marked as a draft', async () => {
  const course = { weeks: [{ n: 1, title: 'สัปดาห์ทดสอบ', items: [
    { type: 'lesson', id: '01', slug: '01-word-types', title: 'บทหนึ่ง', released: true, draft: false, questions: 16 },
    { type: 'lesson', id: '02', slug: '02-second', title: 'บทสอง', released: true, draft: true, questions: 10 },
    { type: 'lesson', id: '03', slug: null, title: 'บทสาม', released: false, draft: false, questions: null },
  ] }] };
  const init = (c) => { Object.defineProperty(window, 'COURSE', { configurable: true, get: () => c, set: () => {} }); };
  const done = lesson({ a1: right('noun') }, true);
  const { page, context, errors } = await openWith({ init, arg: course, storage: { 'ielts.lesson.01': done } });
  const rows = await page.evaluate(() => [...document.querySelectorAll('#weeks [data-lesson-id]')].map((li) => ({
    id: li.dataset.lessonId,
    link: li.querySelector('a') ? li.querySelector('a').getAttribute('href') : null,
    tag: li.querySelector('.tag') ? li.querySelector('.tag').textContent : '',
    title: li.querySelector('.title').textContent.replace(/s+/g, ' ').trim(),
    state: li.querySelector('.state').textContent,
  })));
  assert.deepEqual(rows, [
    { id: '01', link: 'lessons/01-word-types.html', tag: '', title: 'บทหนึ่ง', state: 'เรียนจบแล้ว, แบบฝึกถูก 1 จาก 16' },
    { id: '02', link: 'lessons/02-second.html', tag: 'ร่าง', title: 'ร่าง บทสอง', state: 'ยังไม่เริ่ม' },
    { id: '03', link: null, tag: '', title: 'บทสาม', state: 'ยังไม่เปิด' },
  ]);
  assert.deepEqual(await continueButton(page), { href: 'lessons/02-second.html', text: 'เริ่มบทที่ 2', count: 1 }, 'a draft is studied in its turn');
  assert.deepEqual(errors, []);
  await context.close();
});

// ---------- lesson state and the continue button ----------

test('a released lesson shows its state, and the one continue button leads to it', async () => {
  const flow = JSON.stringify({ v: 2, screen: 'w-types', times: {}, watched: {} });
  const cases = [
    ['nothing stored', null, 'ยังไม่เริ่ม', 'เริ่มบทที่ 1'],
    ['only an older position record', { [FLOW_KEY]: '{"index":3}' }, 'ยังไม่เริ่ม', 'เริ่มบทที่ 1'],
    ['opened but nothing answered', { [FLOW_KEY]: flow }, 'กำลังเรียน, แบบฝึกถูก 0 จาก 16', 'เรียนต่อ บทที่ 1'],
    ['in progress', { [FLOW_KEY]: flow, [LESSON_KEY]: lesson({ a1: right('noun'), a2: { v: 'noun', ok: false, tries: 1 }, a3: { tries: 2 } }, false) },
      'กำลังเรียน, แบบฝึกถูก 1 จาก 16', 'เรียนต่อ บทที่ 1'],
    // lesson 1 finished: the button moves on to the next lesson that has a page
    ['finished', { [LESSON_KEY]: lesson({ a1: right('noun'), a2: right('verb') }, true) }, 'เรียนจบแล้ว, แบบฝึกถูก 2 จาก 16', 'เริ่มบทที่ 2', 'lessons/02-sentence-skeleton.html'],
  ];
  for (const [label, storage, state, button, href = LESSON_1] of cases) {
    const { page, context, errors } = await open({ storage });
    assert.equal(await page.textContent('[data-lesson-state="01"]'), state, `${label}: state`);
    assert.deepEqual(await continueButton(page), { href, text: button, count: 1 }, `${label}: continue button`);
    assert.deepEqual(await openWeeks(page), ['1'], `${label}: open week`);
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await context.close();
  }
});

test('the continue button goes to the first released lesson that is not finished', async () => {
  // A course with three released lessons, put in place of the real list before the page scripts run.
  const course = { weeks: [
    { n: 1, title: 'สัปดาห์ทดสอบ', items: [
      { type: 'lesson', id: '01', slug: '01-word-types', title: 'บทหนึ่ง', released: true, questions: 16 },
      { type: 'lesson', id: '02', slug: '02-second', title: 'บทสอง', released: true, questions: 10 },
      { type: 'practice', id: 'p-w1', title: 'งานฝึกหนึ่ง' },
    ] },
    { n: 2, title: 'สัปดาห์ทดสอบ', items: [
      { type: 'lesson', id: '03', slug: '03-third', title: 'บทสาม', released: true, questions: 12 },
      { type: 'lesson', id: '04', slug: null, title: 'บทสี่', released: false, questions: null },
    ] },
  ] };
  const init = (c) => { Object.defineProperty(window, 'COURSE', { configurable: true, get: () => c, set: () => {} }); };
  const done = lesson({ a1: right('noun') }, true), doing = lesson({ a1: right('noun') }, false);
  const cases = [
    ['nothing stored', null, 'lessons/01-word-types.html', 'เริ่มบทที่ 1', ['1'], /สัปดาห์ที่ 1 บทที่ 1/],
    ['lesson 1 finished', { 'ielts.lesson.01': done }, 'lessons/02-second.html', 'เริ่มบทที่ 2', ['1'], /สัปดาห์ที่ 1 บทที่ 2/],
    ['lessons 1 and 2 finished, 3 in progress', { 'ielts.lesson.01': done, 'ielts.lesson.02': done, 'ielts.lesson.03': doing },
      'lessons/03-third.html', 'เรียนต่อ บทที่ 3', ['2'], /สัปดาห์ที่ 2 บทที่ 3/],
    ['lesson 2 skipped', { 'ielts.lesson.01': done, 'ielts.lesson.03': done }, 'lessons/02-second.html', 'เริ่มบทที่ 2', ['1'], /สัปดาห์ที่ 1 บทที่ 2/],
    ['every released lesson finished', { 'ielts.lesson.01': done, 'ielts.lesson.02': done, 'ielts.lesson.03': done, 'ielts.lesson.04': done },
      'lessons/01-word-types.html', 'ทบทวนบทที่ 1', ['1'], /เรียนจบทุกบทที่เปิดแล้ว/],
  ];
  for (const [label, storage, href, button, weeks, where] of cases) {
    const { page, context, errors } = await openWith({ init, arg: course, storage });
    assert.deepEqual(await continueButton(page), { href, text: button, count: 1 }, label);
    assert.deepEqual(await openWeeks(page), weeks, `${label}: open week`);
    assert.match(await text(page, '#continue-where'), where, `${label}: where the learner is`);
    assert.equal(await page.textContent('[data-lesson-state="04"]'), 'ยังไม่เปิด', `${label}: a lesson not released stays closed whatever is stored`);
    assert.equal(await page.locator('#weeks a').count(), 3, `${label}: released lessons are links`);
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await context.close();
  }
});

test('a ticked practice task is kept in ielts.practice', async () => {
  const { page, context, errors } = await open({ storage: { [LESSON_KEY]: lesson({ a1: right('noun') }, true) } });
  const week = '#weeks details.week[data-week="1"]';
  assert.match(await text(page, week + ' .wk-state'), /เสร็จ 1 จาก 5/);
  await page.check('input[data-practice="p-w1"]');
  assert.deepEqual(await storedValue(page, 'ielts.practice'), { 'p-w1': true });
  assert.match(await text(page, week + ' .wk-state'), /เสร็จ 2 จาก 5/, 'the week counts the task');
  await page.reload();
  assert.equal(await page.isChecked('input[data-practice="p-w1"]'), true, 'still ticked after a reload');
  assert.equal(await page.isChecked('input[data-practice="p-w2"]'), false);
  await page.uncheck('input[data-practice="p-w1"]');
  assert.deepEqual(await storedValue(page, 'ielts.practice'), {});
  assert.match(await text(page, week + ' .wk-state'), /เสร็จ 1 จาก 5/);
  assert.deepEqual(errors, []);
  await context.close();

  // a damaged record is read as nothing ticked
  for (const value of ['not json', '[]', '"x"', '{"p-w1":"yes"}']) {
    const damaged = await open({ storage: { 'ielts.practice': value } });
    assert.equal(await damaged.page.isChecked('input[data-practice="p-w1"]'), false, `ielts.practice = ${value}`);
    assert.deepEqual(damaged.errors, [], `ielts.practice = ${value}: no page errors`);
    await damaged.context.close();
  }
});

// ---------- score log ----------

test('the score log starts with an empty-state message', async () => {
  const { page, context, errors } = await open();
  assert.match(await text(page, '#scores h2'), /คะแนนซ้อมจากข้อสอบจริง/);
  assert.equal(await shown(page, '#score-empty'), true);
  assert.match(await text(page, '#score-empty'), /ยังไม่มีคะแนน/);
  assert.equal(await shown(page, '#score-table'), false);
  assert.equal(await text(page, '#score-msg'), '');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a score that is not valid shows a message in the page and stores nothing', async () => {
  const { page, context, errors, dialogs } = await open();
  const cases = [
    ['blank name', { name: '', reading: '20', listening: '' }, /ชื่อข้อสอบ/, '#score-name'],
    ['a name of spaces only', { name: '   ', reading: '20', listening: '' }, /ชื่อข้อสอบ/, '#score-name'],
    ['both scores blank', { name: 'ชุด 1', reading: '', listening: '' }, /อย่างน้อย 1 ช่อง/, '#score-reading'],
    ['Reading 41', { name: 'ชุด 1', reading: '41', listening: '' }, /Reading.*0 ถึง 40/, '#score-reading'],
    ['Reading -1', { name: 'ชุด 1', reading: '-1', listening: '' }, /Reading.*0 ถึง 40/, '#score-reading'],
    ['Reading 3.5', { name: 'ชุด 1', reading: '3.5', listening: '' }, /Reading.*0 ถึง 40/, '#score-reading'],
    ['Listening 41', { name: 'ชุด 1', reading: '20', listening: '41' }, /Listening.*0 ถึง 40/, '#score-listening'],
    ['Listening 12.5', { name: 'ชุด 1', reading: '', listening: '12.5' }, /Listening.*0 ถึง 40/, '#score-listening'],
  ];
  assert.equal(await page.getAttribute('#score-msg', 'role'), 'status');
  for (const [label, entry, message, field] of cases) {
    await page.fill('#score-name', entry.name);
    await page.fill('#score-reading', entry.reading);
    await page.fill('#score-listening', entry.listening);
    await page.click('#score-form button[type="submit"]');
    assert.match(await text(page, '#score-msg'), message, label);
    assert.equal(await page.getAttribute(field, 'aria-invalid'), 'true', `${label}: the field at fault is marked`);
    assert.equal(await page.evaluate(() => document.activeElement.id), field.slice(1), `${label}: the field at fault has focus`);
    assert.equal(await page.evaluate(() => localStorage.getItem('ielts.mocks')), null, `${label}: nothing stored`);
    assert.deepEqual(await scoreRows(page), [], `${label}: no row`);
    assert.equal(await shown(page, '#score-empty'), true, `${label}: still the empty state`);
  }
  // a corrected entry clears the message and the mark
  await page.fill('#score-listening', '12');
  await page.click('#score-form button[type="submit"]');
  assert.match(await text(page, '#score-msg'), /บันทึกคะแนนแล้ว/);
  assert.equal(await page.locator('#score-form [aria-invalid="true"]').count(), 0);
  assert.equal((await scoreRows(page)).length, 1);
  assert.deepEqual(dialogs, [], 'no alert or confirm box');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a valid score adds a row, is stored in ielts.mocks and survives a reload; a row can be removed', async () => {
  const { page, context, errors, dialogs } = await open();
  const date = await today(page);
  await page.fill('#score-name', '  ตัวอย่างทางการ ชุด 1 ');
  await page.fill('#score-reading', '17');
  await page.click('#score-form button[type="submit"]');
  const first = { date, name: 'ตัวอย่างทางการ ชุด 1', reading: 17, listening: null };
  assert.deepEqual(await storedValue(page, 'ielts.mocks'), [first]);
  let rows = await scoreRows(page);
  assert.equal(rows.length, 1);
  assert.equal(rows[0][1], 'ตัวอย่างทางการ ชุด 1');
  assert.match(rows[0][2], /^17 จาก 40$/);
  assert.match(rows[0][3], /ไม่ได้กรอก/);
  assert.equal(await page.getAttribute('#score-table tbody tr time', 'datetime'), date);
  assert.equal(await shown(page, '#score-empty'), false);
  assert.equal(await shown(page, '#score-table'), true);
  assert.equal(await page.inputValue('#score-name'), '', 'the form is cleared for the next entry');
  assert.equal(await page.inputValue('#score-reading'), '');

  await page.reload();
  assert.equal((await scoreRows(page)).length, 1, 'the row is still there after a reload');

  // the Enter key saves too, and Listening alone is enough
  await page.fill('#score-name', 'Cambridge 18 Test 1');
  await page.fill('#score-listening', '0');
  await page.press('#score-listening', 'Enter');
  const second = { date, name: 'Cambridge 18 Test 1', reading: null, listening: 0 };
  assert.deepEqual(await storedValue(page, 'ielts.mocks'), [first, second]);
  rows = await scoreRows(page);
  assert.equal(rows.length, 2);
  assert.match(rows[1][3], /^0 จาก 40$/);
  assert.match(page.url(), /index\.html$/, 'saving does not leave the page');

  await page.click('#score-table tbody tr:nth-child(1) button.remove');
  assert.deepEqual(await storedValue(page, 'ielts.mocks'), [second], 'removing a row removes it from storage');
  assert.equal((await scoreRows(page))[0][1], 'Cambridge 18 Test 1');
  await page.click('#score-table tbody tr:nth-child(1) button.remove');
  assert.deepEqual(await storedValue(page, 'ielts.mocks'), []);
  assert.equal(await shown(page, '#score-empty'), true, 'the empty state is back');
  assert.equal(await shown(page, '#score-table'), false);
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('each row compares Reading with the targets 15, 19 and 23', async () => {
  const storage = { 'ielts.mocks': mocks(
    ['2026-11-02', 'ชุด ก', 9, null], ['2026-11-09', 'ชุด ข', 15, 11], ['2026-11-16', 'ชุด ค', 19, 20],
    ['2026-11-23', 'ชุด ง', 23, 25], ['2026-11-30', 'ชุด จ', null, 20], ['2026-12-01', 'ชุด ฉ', 40, 40],
  ) };
  const { page, context, errors } = await open({ storage });
  const rows = await scoreRows(page);
  assert.deepEqual(rows.map((r) => r[1]), ['ชุด ก', 'ชุด ข', 'ชุด ค', 'ชุด ง', 'ชุด จ', 'ชุด ฉ']);
  assert.match(rows[0][4], /ยังไม่ถึงเป้าสัปดาห์ 4.*ขาดอีก 6 ข้อ/);
  assert.match(rows[1][4], /ถึงเป้าสัปดาห์ 4 แล้ว.*ขาดอีก 4 ข้อ.*5\.5/);
  assert.match(rows[2][4], /ถึงเป้า 5\.5 แล้ว.*ขาดอีก 4 ข้อ.*6\.0/);
  assert.match(rows[3][4], /ถึงเป้า 6\.0 แล้ว/);
  assert.match(rows[4][4], /ไม่มีคะแนน Reading/);
  assert.match(rows[5][4], /ถึงเป้า 6\.0 แล้ว/);
  assert.match(rows[0][0], /2 พ\.ย\. 2026/, 'the date is written the Thai way');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a damaged score record does not stop the page, and the log still takes a new score', async () => {
  const good = { date: '2026-11-30', name: 'ชุด 1', reading: 20, listening: null };
  const cases = [
    ['not json', 0], ['{}', 0], ['"x"', 0], ['null', 0],
    ['[1,"x",null,{"name":5},{"date":"2026-11-30","name":"ชุด 2","reading":50,"listening":null},{"date":"x","name":"ชุด 3","reading":5,"listening":5}]', 0],
    [JSON.stringify([good, 7, { date: '2026-11-30', name: 'ชุด 4', reading: 2.5, listening: null }]), 1],
  ];
  for (const [value, count] of cases) {
    const label = `ielts.mocks = ${value}`;
    const { page, context, errors } = await open({ storage: { 'ielts.mocks': value } });
    assert.equal((await scoreRows(page)).length, count, `${label}: rows`);
    assert.equal(await shown(page, '#score-empty'), count === 0, `${label}: empty state`);
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await page.fill('#score-name', 'ชุดใหม่');
    await page.fill('#score-reading', '21');
    await page.click('#score-form button[type="submit"]');
    assert.equal((await scoreRows(page)).length, count + 1, `${label}: a new score is added`);
    assert.equal((await storedValue(page, 'ielts.mocks')).length, count + 1, `${label}: stored as a clean list`);
    await context.close();
  }
});

// ---------- backup ----------

const SEEDED = {
  'ielts.lesson.01': lesson({ a1: right('noun') }, true),
  'ielts.flow.01': JSON.stringify({ v: 2, screen: 'q-a2', times: { 'w-intro': 12.5 }, watched: { 'w-intro': true } }),
  'ielts.mocks': mocks(['2026-11-28', 'ตัวอย่างทางการ ชุด 1', 14, 16]),
  'ielts.practice': JSON.stringify({ 'p-w0': true }),
  'ielts.player': JSON.stringify({ rate: 1.25, captions: false }),
  'ielts.clip.lesson-01.mp4': '42.5',
};
const OURS = (all) => Object.fromEntries(Object.entries(all).filter(([k]) => k.startsWith('ielts.')));

async function saveBackup(page, dir) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#backup-save')]);
  const file = path.join(dir, download.suggestedFilename());
  await download.saveAs(file);
  return { name: download.suggestedFilename(), file };
}

test('saving a backup downloads a versioned JSON file with every ielts.* key', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-home-'));
  const { page, context, errors, dialogs } = await open({ storage: { ...SEEDED, 'not-ours': 'keep me' } });
  const { name, file } = await saveBackup(page, dir);
  assert.equal(name, `ielts-backup-${await today(page)}.json`);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(backup).sort(), ['app', 'data', 'exportedAt', 'version']);
  assert.equal(backup.app, 'ielts-notebook');
  assert.equal(backup.version, 1);
  assert.match(backup.exportedAt, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  assert.ok(Math.abs(Date.now() - Date.parse(backup.exportedAt)) < 60000, 'exportedAt is the time of saving');
  assert.deepEqual(backup.data, SEEDED, 'every ielts.* key as the stored string, and no other key');
  assert.match(await text(page, '#backup-msg'), new RegExp(name.replace(/\./g, '\\.')));
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
  await context.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('with nothing stored there is nothing to back up, and the page says so', async () => {
  const { page, context, errors } = await open();
  let downloads = 0;
  page.on('download', () => { downloads += 1; });
  await page.click('#backup-save');
  assert.match(await text(page, '#backup-msg'), /ยังไม่มีข้อมูลให้สำรอง/);
  assert.equal(downloads, 0);
  assert.deepEqual(errors, []);
  await context.close();
});

test('restoring a saved backup puts every key back, after a confirm in the page', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ielts-home-'));
  const { page, context, errors, dialogs } = await open({ storage: SEEDED });
  const { file } = await saveBackup(page, dir);

  // a browser that lost the data, and has since gathered a little of its own
  await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('ielts.flow.02', '{"v":2,"screen":"s1","times":{},"watched":{}}');
    localStorage.setItem('not-ours', 'keep me');
  });
  await page.reload();
  assert.equal(await page.textContent('[data-lesson-state="01"]'), 'ยังไม่เริ่ม');
  const before = await rawStorage(page);

  assert.equal(await shown(page, '#backup-confirm'), false);
  await page.setInputFiles('#backup-file', file);
  await page.waitForSelector('#backup-confirm:not([hidden])');
  const summary = await text(page, '#backup-summary');
  assert.match(summary, /ความคืบหน้า 1 บท/, 'the summary counts the lessons in the file');
  assert.match(summary, /คะแนนซ้อม 1 รายการ/, 'the summary counts the scores in the file');
  assert.match(summary, /\d{1,2} [^ ]+ \d{4}/, 'the summary gives the date of the file');
  assert.match(summary, /ปิดแท็บบทเรียน/, 'an open lesson tab would write its old progress back, so the summary says to close it');
  assert.deepEqual(await rawStorage(page), before, 'nothing is written before the confirm');

  await page.click('#backup-apply');
  assert.deepEqual(await rawStorage(page), { ...SEEDED, 'not-ours': 'keep me' }, 'ielts.* keys are replaced by the file, other keys are left alone');
  assert.equal(await shown(page, '#backup-confirm'), false);
  assert.match(await text(page, '#backup-msg'), /กู้ข้อมูลจากไฟล์แล้ว/);
  // the page shows the restored data without a reload
  assert.equal(await page.textContent('[data-lesson-state="01"]'), 'เรียนจบแล้ว, แบบฝึกถูก 1 จาก 16');
  assert.equal((await continueButton(page)).text, 'เริ่มบทที่ 2', 'lesson 1 is finished in the file, so lesson 2 is next');
  assert.equal((await scoreRows(page))[0][1], 'ตัวอย่างทางการ ชุด 1');
  assert.equal(await page.isChecked('input[data-practice="p-w0"]'), true);
  assert.deepEqual(dialogs, [], 'the confirm is in the page, not a browser box');
  assert.deepEqual(errors, []);
  await context.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a backup file written in version 1 can still be restored, and cancelling changes nothing', async () => {
  const data = JSON.parse(fs.readFileSync(fixture('backup-v1.json'), 'utf8')).data;
  const { page, context, errors } = await open({ storage: { 'ielts.mocks': mocks(['2026-11-10', 'ชุดเก่า', 8, 9]), 'ielts.practice': '{"p-w1":true}' } });
  const before = await rawStorage(page);
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  assert.match(await text(page, '#backup-summary'), /20 พ\.ย\. 2026/);
  assert.equal(await shown(page, '#backup-warn'), false, 'no warning when the browser holds nothing newer than the file');
  await page.click('#backup-cancel');
  assert.equal(await shown(page, '#backup-confirm'), false);
  assert.deepEqual(await rawStorage(page), before, 'cancelling leaves storage as it was');
  assert.equal((await scoreRows(page))[0][1], 'ชุดเก่า');

  // the same file can be chosen again
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  await page.click('#backup-apply');
  assert.deepEqual(await rawStorage(page), data);
  assert.equal(await page.textContent('[data-lesson-state="01"]'), 'เรียนจบแล้ว, แบบฝึกถูก 2 จาก 16');
  assert.equal(await page.isChecked('input[data-practice="p-w1"]'), false, 'a key the file does not have is removed');
  assert.deepEqual(errors, []);
  await context.close();
});

test('restoring warns when the browser holds a score newer than the file', async () => {
  const { page, context, errors } = await open({ storage: { 'ielts.mocks': mocks(['2026-11-10', 'ชุดเก่า', 8, 9], ['2026-11-30', 'ชุดล่าสุด', 18, 17]) } });
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  assert.equal(await shown(page, '#backup-warn'), true);
  assert.match(await text(page, '#backup-warn'), /30 พ\.ย\. 2026.*ใหม่กว่า/);
  assert.match(await text(page, '#backup-summary'), /คะแนนซ้อม 2 รายการ/, 'the summary also says what the browser holds now');
  assert.deepEqual(errors, []);
  await context.close();
});

test('a file that is not a sound backup is refused with a message and changes nothing', async () => {
  const cases = [
    ['not-json.json', /ไม่ใช่ไฟล์สำรองของสมุดติว IELTS/],
    ['wrong-app.json', /ไม่ใช่ไฟล์สำรองของสมุดติว IELTS/],
    ['wrong-version.json', /รุ่น/],
    ['no-data.json', /ไฟล์สำรองนี้เสีย/],
    ['empty-data.json', /ไฟล์สำรองนี้เสีย.*ไม่มีข้อมูล/], // restoring it would wipe everything
    ['foreign-key.json', /ไฟล์สำรองนี้เสีย.*othersite\.token/],
    ['bad-value.json', /ไฟล์สำรองนี้เสีย.*ielts\.mocks/],
    ['value-not-string.json', /ไฟล์สำรองนี้เสีย.*ielts\.mocks/],
  ];
  const { page, context, errors, dialogs } = await open({ storage: { ...SEEDED, 'not-ours': 'keep me' } });
  const before = await rawStorage(page);
  for (const [name, message] of cases) {
    await page.setInputFiles('#backup-file', fixture(name));
    await page.waitForFunction(() => document.querySelector('#backup-msg').textContent.trim() !== '');
    const said = await text(page, '#backup-msg');
    assert.match(said, message, name);
    assert.match(said, /ข้อมูลในเบราว์เซอร์ไม่ถูกเปลี่ยน/, `${name}: says that nothing changed`);
    assert.equal(await shown(page, '#backup-confirm'), false, `${name}: no confirm is offered`);
    assert.deepEqual(await rawStorage(page), before, `${name}: storage is unchanged`);
    await page.evaluate(() => { document.querySelector('#backup-msg').textContent = ''; });
  }
  assert.equal(await page.textContent('[data-lesson-state="01"]'), 'เรียนจบแล้ว, แบบฝึกถูก 1 จาก 16');
  // a sound file is still accepted afterwards
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  // and a bad file chosen while a confirm is waiting withdraws that confirm
  await page.setInputFiles('#backup-file', fixture('not-json.json'));
  await page.waitForSelector('#backup-confirm', { state: 'hidden' });
  await page.waitForFunction(() => /ไม่ใช่ไฟล์สำรอง/.test(document.querySelector('#backup-msg').textContent));
  assert.deepEqual(await rawStorage(page), before);
  assert.deepEqual(dialogs, []);
  assert.deepEqual(errors, []);
  await context.close();
});

test('a restore that fails part way puts the old data back', async () => {
  const storage = { 'ielts.mocks': mocks(['2026-11-10', 'ชุดเก่า', 8, 9]), 'ielts.practice': '{"p-w1":true}' };
  const { page, context, errors } = await open({ storage });
  const before = await rawStorage(page);
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  // the browser refuses one of the keys of the file (a full disk, say)
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'ielts.player') throw new DOMException('full', 'QuotaExceededError');
      return setItem.call(this, key, value);
    };
  });
  await page.click('#backup-apply');
  assert.match(await text(page, '#backup-msg'), /กู้ข้อมูลไม่สำเร็จ/);
  assert.deepEqual(await rawStorage(page), before);
  assert.equal((await scoreRows(page))[0][1], 'ชุดเก่า');
  assert.deepEqual(errors, []);
  await context.close();
});

// ---------- a browser that does not keep data ----------

test('when the browser refuses storage the list still shows, with one notice and tools that say why they are off', async () => {
  const blocked = [
    ['getItem and setItem throw', () => {
      Storage.prototype.getItem = () => { throw new DOMException('blocked', 'SecurityError'); };
      Storage.prototype.setItem = () => { throw new DOMException('blocked', 'SecurityError'); };
    }],
    ['localStorage itself throws', () => {
      Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });
    }],
    ['reading works but writing throws', () => {
      Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError'); };
    }],
  ];
  for (const [label, init] of blocked) {
    const { page, context, errors } = await openWith({ init });
    assert.equal(await page.locator('#weeks details.week').count(), 13, `${label}: weeks`);
    assert.equal(await page.locator('#weeks [data-lesson-id]').count(), 46, `${label}: lessons`);
    assert.equal(await page.textContent('[data-lesson-state="01"]'), 'ยังไม่เริ่ม', `${label}: lesson state`);
    assert.deepEqual(await continueButton(page), { href: LESSON_1, text: 'เริ่มบทที่ 1', count: 1 }, `${label}: continue button`);
    assert.equal(await page.locator('.notice:not([hidden])').count(), 1, `${label}: one notice`);
    assert.match(await text(page, '#storage-note'), /ไม่ถูกบันทึก/, `${label}: the notice says progress is not kept`);
    assert.equal(await page.isDisabled('#score-form button[type="submit"]'), true, `${label}: the score form is off`);
    assert.equal(await page.isDisabled('#score-name'), true, `${label}: the score fields are off`);
    assert.match(await text(page, '#score-msg'), /บันทึกคะแนนไม่ได้.*เบราว์เซอร์/, `${label}: the score form says why`);
    assert.equal(await page.isDisabled('#backup-save'), true, `${label}: saving a backup is off`);
    assert.equal(await page.isDisabled('#backup-open'), true, `${label}: restoring is off`);
    assert.match(await text(page, '#backup-msg'), /สำรองและกู้ข้อมูลไม่ได้.*เบราว์เซอร์/, `${label}: the backup tools say why`);
    assert.equal(await page.isDisabled('input[data-practice="p-w1"]'), true, `${label}: practice ticks are off`);
    assert.deepEqual(errors, [], `${label}: no page errors`);
    await context.close();
  }
});

test('with storage working there is no notice and the tools are on', async () => {
  const { page, context } = await open();
  assert.equal(await page.locator('.notice:not([hidden])').count(), 0);
  assert.equal(await page.isDisabled('#score-form button[type="submit"]'), false);
  assert.equal(await page.isDisabled('#backup-save'), false);
  assert.equal(await page.isDisabled('#backup-open'), false);
  assert.deepEqual(Object.keys(await rawStorage(page)), [], 'opening the page stores nothing');
  await context.close();
});

// ---------- keyboard ----------

test('every control of the home page is reached with Tab and shows where the focus is', async () => {
  const { page, context, errors } = await open({ storage: { 'ielts.mocks': mocks(['2026-11-28', 'ชุด 1', 14, 16]) } });
  const stops = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const style = getComputedStyle(el);
      const name = el.id ? '#' + el.id : el.dataset.practice ? 'tick ' + el.dataset.practice : el.tagName.toLowerCase() + (el.className ? '.' + el.className : '');
      return { name, ring: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2 };
    });
    if (!stop || (stops.length && stop.name === stops[0].name)) break;
    stops.push(stop);
  }
  const names = stops.map((s) => s.name);
  assert.deepEqual(stops.filter((s) => !s.ring).map((s) => s.name), [], 'every stop has a visible focus ring');
  assert.equal(names.filter((n) => n === 'summary').length, 13, 'each week heading is a stop');
  for (const expected of ['#continue', 'a.row', 'tick p-w1', '#score-name', '#score-reading', '#score-listening', 'button.button', 'button.remove', '#backup-save', '#backup-open']) {
    assert.ok(names.includes(expected), `${expected} is a stop (stops: ${names.join(', ')})`);
  }
  assert.ok(!names.includes('#backup-file'), 'the file field itself is not a stop: its button is');
  assert.ok(names.indexOf('#continue') < names.indexOf('summary'), 'the continue button comes before the list');
  assert.deepEqual(errors, []);
  await context.close();
});

// ---------- narrow screen ----------

test('at 360px wide the home page does not scroll sideways', async () => {
  const storage = {
    [LESSON_KEY]: lesson({ a1: right('noun') }, false),
    'ielts.mocks': mocks(['2026-11-28', 'Cambridge IELTS 18 Academic Test 1 ทำที่ห้องสมุดคณะ จับเวลาครบ 60 นาที', 14, 16], ['2026-11-30', 'ชุด 2', null, 40]),
  };
  const { page, context, errors } = await open({ storage, viewport: { width: 360, height: 740 } });
  const width = () => page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  let w = await width();
  assert.equal(w.client, 360);
  assert.ok(w.scroll <= w.client, `the page is ${w.scroll}px wide in a ${w.client}px window`);

  // with every week open, an error showing, and a restore waiting for its confirm
  await page.evaluate(() => document.querySelectorAll('#weeks details.week').forEach((d) => { d.open = true; }));
  await page.click('#score-form button[type="submit"]');
  await page.setInputFiles('#backup-file', fixture('backup-v1.json'));
  await page.waitForSelector('#backup-confirm:not([hidden])');
  w = await width();
  assert.ok(w.scroll <= w.client, `with everything open the page is ${w.scroll}px wide in a ${w.client}px window`);
  // (the table heading is left out: on a narrow screen it is clipped away and each value carries its heading)
  const wide = await page.evaluate(() => [...document.querySelectorAll('main *')]
    .filter((el) => !el.closest('thead') && el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5)
    .map((el) => el.tagName + '.' + el.className).slice(0, 5));
  assert.deepEqual(wide, [], 'nothing sticks out past the right edge');
  assert.deepEqual(errors, []);
  await context.close();
});
