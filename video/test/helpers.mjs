// Shared helpers for the page tests. Pages are opened by file:// URL, the way the learner opens the site.
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FIXTURES = path.join(ROOT, 'video', 'test', 'fixtures');
export const siteUrl = (rel, query = '') => pathToFileURL(path.join(ROOT, 'site', rel)).href + query;

let browser;
export async function getBrowser() {
  browser ??= await chromium.launch({ channel: 'msedge', headless: true });
  return browser;
}
export async function closeBrowser() {
  if (browser) await browser.close();
  browser = undefined;
}

// Opens a site page in a fresh, isolated browser context. `storage` is written to
// localStorage before the page under test loads (values are stored as given strings).
export async function openPage(rel, { query = '', storage = null, viewport = { width: 1280, height: 800 } } = {}) {
  const context = await (await getBrowser()).newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (storage) {
    // Seed once, from an empty page of the same origin, before the page under test ever loads. (The
    // lesson page saves its state when it is left, so seeding after a first visit would be overwritten.)
    await page.goto(siteUrl(fixturePage('blank.html')));
    await page.evaluate((entries) => { for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v); }, storage);
  }
  await page.goto(siteUrl(rel, query));
  return { page, context, errors, goto: (q = '') => page.goto(siteUrl(rel, q)) };
}

export async function clipReady(page) {
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v && v.readyState >= 2; }, null, { timeout: 20000 });
  await page.evaluate(() => { document.querySelector('video').muted = true; });
}

// What the step-by-step page shows right now.
export const flowState = (page) => page.evaluate(() => {
  const screen = document.querySelector('.screen:not([hidden])');
  const video = document.querySelector('video');
  return {
    count: document.querySelector('.count').textContent,
    visible: document.querySelectorAll('.screen:not([hidden])').length,
    type: screen ? screen.dataset.type : null,
    time: video ? video.currentTime : null,
    paused: video ? video.paused : null,
    videoError: video && video.error ? video.error.message || 'error' : null,
    segtime: (document.querySelector('.segtime') || {}).textContent || '',
    nextReady: document.querySelector('.flow-nav .next').classList.contains('ready'),
  };
});

// The clip section a watch screen must play, from the scene times published with the clip.
// Mirrors the rule in site/assets/flow.js: skip the 0.4s fade-in (except at 0) and the 0.3s fade-out.
export const expectedRange = (page, screenIndex) => page.evaluate((i) => {
  const sc = document.querySelectorAll('.screen')[i];
  const ids = sc.dataset.scenes.trim().split(/\s+/);
  const S = window.CLIP_SCENES;
  const a = S[ids[0]], b = S[ids[ids.length - 1]];
  return { start: a[0] > 0 ? a[0] + 0.45 : 0, end: b[1] - 0.4 };
}, screenIndex);

export const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

// A missing snapshot is a failure, not a first run: it is only written with --update-snapshots.
export function snapshot(name, actual) {
  const file = path.join(FIXTURES, name);
  if (!process.env.UPDATE_SNAPSHOTS && !fs.existsSync(file)) throw new Error(`no snapshot ${file}: write it with node check.mjs --update-snapshots`);
  if (process.env.UPDATE_SNAPSHOTS) {
    fs.mkdirSync(FIXTURES, { recursive: true });
    fs.writeFileSync(file, actual, 'utf8');
    return { expected: actual, written: true };
  }
  return { expected: fs.readFileSync(file, 'utf8'), written: false };
}

// A test page kept under video/test/fixtures/pages, given in the form openPage() takes.
// Fixture pages load the real site scripts, so they show how a page shape behaves before a lesson uses it.
export const fixturePage = (name) => '../video/test/fixtures/pages/' + name;

// A localStorage value of the page, parsed; null when the key is missing or is not JSON.
export const storedValue = (page, key) => page.evaluate((k) => {
  try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; }
}, key);

// Answers a question the way a learner would; `right` picks the keyed answer or a wrong one.
export async function answerCurrent(page, right) {
  return page.evaluate(async (pickRight) => {
    const q = document.querySelector('.screen:not([hidden]) .q');
    const answer = q.dataset.answer;
    const choices = [...q.querySelectorAll('.choices button')];
    if (choices.length) {
      const target = pickRight ? choices.find((b) => b.dataset.v === answer) : choices.find((b) => b.dataset.v !== answer);
      target.click();
    } else {
      const input = q.querySelector('input');
      input.value = pickRight ? answer : 'zzz';
      q.querySelector('.check').click();
      if (!pickRight) {
        const stillOpen = !input.disabled;
        q.querySelector('.reveal').click();
        return { id: q.dataset.id, cls: q.className, stillOpenAfterWrong: stillOpen, value: input.value, locked: input.disabled, why: q.querySelector('.why').textContent };
      }
    }
    return { id: q.dataset.id, cls: q.className, why: q.querySelector('.why').textContent, whyHidden: q.querySelector('.why').hidden };
  }, right);
}
