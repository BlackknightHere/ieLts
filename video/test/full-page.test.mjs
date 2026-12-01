// The two ways lesson 1 shows its clip. The one-page view keeps a player written in the page
// (native controls and the full transcript). The step-by-step page carries only a placeholder,
// and the shared script builds the player that every lesson uses.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, openPage, closeBrowser, clipReady, storedValue } from './helpers.mjs';

const FULL = 'lessons/01-word-types-full.html';
const LESSON = 'lessons/01-word-types.html';
after(closeBrowser);

test('the one-page view opens with its own player, and all 16 questions can be answered right', async () => {
  const { page, context, goto, errors } = await openPage(FULL);
  page.setDefaultTimeout(5000);
  await clipReady(page);
  const player = await page.evaluate(() => {
    const video = document.querySelector('.player video');
    return {
      videos: document.querySelectorAll('video').length,
      controls: video.controls,
      src: video.getAttribute('src'),
      error: video.error ? video.error.message || 'error' : null,
      transcriptLines: document.querySelectorAll('.transcript ol button').length,
      cues: window.CLIP_CUES.length,
      stepControls: document.querySelectorAll('.bigplay, .segbar').length,
      speeds: [...document.querySelectorAll('.player .speed button')].map((b) => b.dataset.rate),
      captionShown: !document.querySelector('.player .caption').hidden,
    };
  });
  assert.equal(player.videos, 1);
  assert.equal(player.controls, true, 'the one-page view uses the native controls');
  assert.equal(player.src, '../media/lesson-01.mp4');
  assert.equal(player.error, null);
  assert.ok(player.cues > 0 && player.transcriptLines === player.cues, `the transcript should list all ${player.cues} lines, got ${player.transcriptLines}`);
  assert.equal(player.stepControls, 0, 'the step-by-step controls are not added to this page');
  assert.deepEqual(player.speeds, ['0.75', '1', '1.25', '1.5']);
  assert.equal(player.captionShown, true);

  const questions = await page.evaluate(() => [...document.querySelectorAll('.q')].map((q) => ({ id: q.dataset.id, answer: q.dataset.answer, gap: !q.querySelector('.choices') })));
  assert.equal(questions.length, 16);
  for (const { id, answer, gap } of questions) {
    if (gap) { await page.fill('#' + id, answer); await page.click(`.q[data-id="${id}"] .check`); }
    else await page.click(`.q[data-id="${id}"] .choices button[data-v="${answer}"]`);
    assert.match(await page.getAttribute(`.q[data-id="${id}"]`, 'class'), /is-right/, `question ${id}`);
    assert.ok((await page.textContent(`.q[data-id="${id}"] .why`)).startsWith('ถูก'), `explanation of ${id}`);
  }
  assert.equal(await page.textContent('.score .num'), '16 / 16');
  const answers = (await storedValue(page, 'ielts.lesson.01')).answers;
  assert.deepEqual(Object.values(answers).map((a) => [a.ok, a.tries]), questions.map(() => [true, 1]));

  await goto(''); // the answers are still there when the page is opened again
  assert.equal(await page.textContent('.score .num'), '16 / 16');
  assert.equal(await page.evaluate(() => [...document.querySelectorAll('.q')].every((q) => q.classList.contains('is-right'))), true);
  assert.deepEqual(errors, []);
  await context.close();
});

// The shape of the player the learner sees: elements in order, with the attributes and labels that
// do not change while it plays. Taken from the pilot page, where the player was written in the page.
const PLAYER = `div.player.clipbox
  div.frame
    video | preload=metadata playsinline= src=../media/lesson-01.mp4
    button.bigplay | type=button aria-label=เล่นคลิปช่วงนี้
  p.caption
  div.controls
    div.segbar
      button.pp | type=button
      div.seek | role=slider tabindex=0 aria-label=ตำแหน่งในคลิปช่วงนี้ aria-valuemin=0
        span
      span.segtime
      button.again | type=button | ดูซ้ำ
    div.tools
      div.speed | role=group aria-label=ความเร็ว
        span | ความเร็ว
        button | type=button data-rate=0.75 | 0.75
        button | type=button data-rate=1 | 1
        button | type=button data-rate=1.25 | 1.25
        button | type=button data-rate=1.5 | 1.5
      label | แสดงบทพูด
        input.caption-toggle | type=checkbox`;

test('the step-by-step page carries only a clip placeholder, and its player is built by the shared script', async () => {
  const source = fs.readFileSync(path.join(ROOT, 'site', LESSON), 'utf8');
  assert.equal(/<video\b/.test(source), false, 'the lesson page should not write the player out');
  assert.match(source, /<div class="player clipbox" data-shared="clip" data-clip="\.\.\/media\/lesson-01\.mp4" hidden><\/div>/);

  const { page, context, errors } = await openPage(LESSON, { query: '?step=1' });
  const built = await page.evaluate(() => {
    const keep = ['type', 'role', 'tabindex', 'aria-label', 'aria-valuemin', 'data-rate', 'preload', 'playsinline', 'src'];
    const live = ['caption', 'segtime', 'pp']; // their text changes as the clip plays
    const line = (el, depth) => {
      const attrs = keep.filter((a) => el.hasAttribute(a)).map((a) => `${a}=${el.getAttribute(a)}`).join(' ');
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).filter(Boolean).join(' ');
      const text = live.some((c) => el.classList.contains(c)) ? '' : own;
      return '  '.repeat(depth) + [el.tagName.toLowerCase() + (el.className ? '.' + el.className.replace(/ /g, '.') : ''), attrs, text].filter(Boolean).join(' | ');
    };
    const walk = (el, depth) => [line(el, depth), ...[...el.children].flatMap((c) => walk(c, depth + 1))];
    const box = document.querySelector('[data-shared="clip"]');
    return {
      shape: walk(box, 0).join('\n'),
      caption: box.querySelector('.caption').textContent,
      play: box.querySelector('.pp').textContent,
      pressed: [...box.querySelectorAll('.speed button[aria-pressed="true"]')].map((b) => b.dataset.rate),
      captionsOn: box.querySelector('.caption-toggle').checked,
      inScreen: !!box.closest('.screen:not([hidden])'),
    };
  });
  assert.equal(built.shape, PLAYER);
  assert.equal(built.caption, 'กดเล่น แล้วบทพูดจะขึ้นตรงนี้');
  assert.equal(built.play, 'เล่น');
  assert.deepEqual(built.pressed, ['1']);
  assert.equal(built.captionsOn, true);
  assert.equal(built.inScreen, true, 'the player sits in the screen that is showing');
  assert.deepEqual(errors, []);
  await context.close();
});
