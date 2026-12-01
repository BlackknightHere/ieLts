// Every lesson page under site/lessons, answered in the browser: each keyed answer is marked
// right, a wrong answer is marked wrong and shows the key, and the finish screen counts them.
// Lesson 1 has its own, closer tests; this file is what a new lesson gets without writing any.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ROOT, openPage, closeBrowser, answerCurrent } from './helpers.mjs';
import { findLessonPages } from '../lint.mjs';

after(closeBrowser);

const pages = findLessonPages(path.join(ROOT, 'site', 'lessons')).map((file) => 'lessons/' + path.basename(file));
const askSteps = (page) => page.evaluate(() => [...document.querySelectorAll('.screen')].map((s, i) => (s.dataset.type === 'ask' ? i + 1 : 0)).filter(Boolean));

test('there are lesson pages to test', () => {
  assert.ok(pages.length >= 4, pages.join(', '));
});

for (const rel of pages) {
  test(`${rel}: every question is marked right with its keyed answer, and the finish screen counts them all`, async () => {
    const { page, context, goto, errors } = await openPage(rel, { query: '?step=1' });
    const steps = await askSteps(page);
    assert.ok(steps.length > 0, 'the page has questions');
    for (const step of steps) {
      await goto('?step=' + step);
      const result = await answerCurrent(page, true);
      assert.match(result.cls, /is-right/, `question ${result.id}`);
      assert.equal(result.whyHidden, false, `the explanation of ${result.id} shows`);
    }
    const screens = await page.evaluate(() => document.querySelectorAll('.screen').length);
    await goto('?step=' + screens);
    assert.equal(await page.textContent('.score .num'), `${steps.length} / ${steps.length}`);
    assert.deepEqual(errors, []);
    await context.close();
  });

  test(`${rel}: a wrong answer is marked wrong and the key is shown`, async () => {
    const { page, context, goto, errors } = await openPage(rel, { query: '?step=1' });
    for (const step of await askSteps(page)) {
      await goto('?step=' + step);
      const key = await page.evaluate(() => {
        const q = document.querySelector('.screen:not([hidden]) .q');
        const button = [...q.querySelectorAll('.choices button')].find((b) => b.dataset.v === q.dataset.answer);
        return q.dataset.answerLabel || (button ? button.textContent : q.dataset.answer);
      });
      const result = await answerCurrent(page, false);
      assert.match(result.cls, /is-wrong/, `question ${result.id}`);
      assert.ok(result.why.includes(key), `the explanation of ${result.id} names the answer "${key}": ${result.why.slice(0, 80)}`);
      if ('stillOpenAfterWrong' in result) assert.equal(result.stillOpenAfterWrong, true, `gap ${result.id} allows another try after a wrong word`);
    }
    assert.deepEqual(errors, []);
    await context.close();
  });
}
