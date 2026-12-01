// Tests for video/blind.mjs, which prints the questions of a lesson page without their keys.
// The sheet is what a second reader answers from in the blind review of a lesson, so the one
// thing it must never do is give an answer away.
import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, FIXTURES, getBrowser, closeBrowser } from './helpers.mjs';
import { blindSheet, answerKey } from '../blind.mjs';

after(closeBrowser);

const LESSON_1 = path.join(ROOT, 'site', 'lessons', '01-word-types.html');
const CONTROL = path.join(FIXTURES, 'bad-lessons', 'control', 'site', 'lessons', '90-control.html');
// The part of a sheet that belongs to one question: from its "[id]" line to the next one.
const block = (sheet, id) => {
  const from = sheet.indexOf(`[${id}]`);
  assert.ok(from >= 0, `no [${id}] in the sheet`);
  const next = sheet.indexOf('\n[', from + 1);
  return sheet.slice(from, next < 0 ? undefined : next);
};

describe('the blind sheet of lesson 1', () => {
  let sheet, raw;
  before(async () => {
    sheet = await blindSheet(LESSON_1, { browser: await getBrowser() });
    raw = fs.readFileSync(LESSON_1, 'utf8');
  });

  test('has the passage and all 16 questions, in page order', () => {
    assert.match(sheet, /In the early 1800s, a German inventor named Karl von Drais/);
    const ids = [...sheet.matchAll(/^\[([^\]]+)\]/gm)].map((m) => m[1]);
    assert.deepEqual(ids, ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'b1', 'b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c5']);
  });

  test('shows what is asked: the marked word, the gap, the choices, the instruction', () => {
    assert.match(block(sheet, 'a1'), /The \[\[development\]\] of the railway changed the town\./);
    assert.match(block(sheet, 'a1'), /คำที่ขีดเส้นใต้เป็นคำชนิดไหน/);
    assert.match(block(sheet, 'a1'), /noun \| verb \| adjective \| adverb/);
    assert.match(block(sheet, 'b1'), /a large _____ of waste/);
    assert.match(block(sheet, 'c1'), /The first machine was _____ and had two wheels\./);
    assert.match(block(sheet, 'c1'), /ONE WORD ONLY/);
  });

  test('gives no answer away: no key, no accepted form, no hint, no explanation', () => {
    assert.doesNotMatch(sheet, /data-(answer|accept|hint)/);
    const whys = [...raw.matchAll(/<p class="why" hidden>([^<]+)/g)].map((m) => m[1].trim());
    assert.equal(whys.length, 16);
    for (const why of whys) assert.ok(!sheet.includes(why.slice(0, 25)), `the sheet holds the explanation "${why.slice(0, 25)}"`);
    for (const [id, key] of [['c1', 'wooden'], ['c2', 'uncomfortable'], ['c3', 'pedals'], ['c4', 'designed'], ['c5', 'chain']]) {
      assert.ok(!block(sheet, id).toLowerCase().includes(key), `the block of ${id} holds its key`);
    }
  });
});

describe('the answer key', () => {
  test('of lesson 1 lists every question with its key', async () => {
    const key = await answerKey(LESSON_1, { browser: await getBrowser() });
    assert.equal(key.length, 16);
    assert.deepEqual(key[0], { id: 'a1', answer: 'noun', label: 'noun', accept: [] });
    assert.deepEqual(key[13], { id: 'c3', answer: 'pedals', label: '', accept: [] });
  });

  test('names the button of a keyed choice and the other accepted forms of a gap', async () => {
    const key = await answerKey(CONTROL, { browser: await getBrowser() });
    assert.deepEqual(key.find((k) => k.id === 'g2'), { id: 'g2', answer: 'NYC', label: '', accept: ['new york', 'New York City'] });
    assert.deepEqual(key.find((k) => k.id === 'm1'), { id: 'm1', answer: 'ng', label: 'NOT GIVEN', accept: [] });
  });
});

describe('node blind.mjs', () => {
  const run = (...args) => spawnSync(process.execPath, ['blind.mjs', ...args], { cwd: path.join(ROOT, 'video'), encoding: 'utf8' });

  test('prints the sheet of a lesson page named without its folder', () => {
    const r = run('01-word-types');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^\[c5\]/m);
    assert.doesNotMatch(r.stdout, /^\[c5\] chain/m);
  });

  test('--key prints one line per question', () => {
    const r = run('01-word-types', '--key');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^\[a1\] noun$/m);
    assert.match(r.stdout, /^\[c3\] pedals$/m);
    assert.equal(r.stdout.trim().split(/\r?\n/).length, 16);
  });

  test('a page that does not exist is an error with a message', () => {
    const r = run('99-nothing');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /99-nothing/);
  });
});
