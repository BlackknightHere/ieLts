// Prints the questions of a lesson page without their keys:  node blind.mjs 02-sentence-skeleton [--key]
//
// For the blind review of a lesson. A second reader gets only this sheet (the passage, and for
// every question what the learner sees before answering) and answers every question. The
// answers are then compared with the keys, which --key prints, one "[id] key" line per question.
// A question the reader answers differently, or cannot answer from the sheet alone, is
// rewritten or dropped.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Runs in the browser, on the loaded page. `raw` is the text of the page file, parsed again
// into a document no script has touched: the questions are read from it as they were written.
// The loaded page is only asked for the buttons app.js adds to an empty .choices.
const READ_QUESTIONS = (raw) => {
  const written = new DOMParser().parseFromString(raw, 'text/html');
  const flow = written.querySelector('.flow[data-lesson]');
  if (!flow) return null;
  const tidy = (s) => s.replace(/[ \t\r\n]+/g, ' ').trim();
  // What the learner reads, as text: a gap is _____, a marked word is [[word]].
  const shown = (el) => {
    const copy = el.cloneNode(true);
    copy.querySelectorAll('.why, .actions, .choices, .verdict, .kind, [data-use], [hidden]').forEach((x) => x.remove());
    copy.querySelectorAll('input, .gap').forEach((x) => x.replaceWith('_____'));
    copy.querySelectorAll('u, b, strong, em, mark, .mark').forEach((x) => x.replaceWith('[[' + x.textContent + ']]'));
    copy.querySelectorAll('p, li, div, h2, h3, h4, tr, br, label').forEach((x) => x.append('\n'));
    return copy.textContent.split('\n').map(tidy).filter(Boolean);
  };
  const loaded = [...document.querySelectorAll('.flow .q')];
  const passage = flow.querySelector('[data-shared="passage"]');
  return {
    lesson: flow.dataset.lesson,
    title: tidy((flow.querySelector('.flow-head .no') || {}).textContent || ''),
    passage: passage ? [...passage.querySelectorAll('p, li, h3, h4')].map((p) => tidy(p.textContent)).filter(Boolean) : [],
    questions: [...flow.querySelectorAll('.q')].map((q, i) => {
      const screen = q.closest('.screen');
      // everything on the question's screen outside the question itself: the instruction, and any text set above it
      const around = screen ? [...screen.children].filter((el) => el !== q && !el.contains(q)).flatMap(shown) : [];
      const buttons = loaded[i] ? [...loaded[i].querySelectorAll('.choices button')].map((b) => ({ v: b.dataset.v || '', text: tidy(b.textContent) })) : [];
      return {
        id: q.dataset.id || `question ${i + 1}`,
        around,
        lines: shown(q),
        buttons,
        usesPassage: !!(screen && screen.querySelector('[data-use="passage"]')),
        answer: q.dataset.answer || '',
        accept: (q.dataset.accept || '').split('|').map((s) => s.trim()).filter(Boolean),
      };
    }),
  };
};

async function readQuestions(file, { browser } = {}) {
  const raw = fs.readFileSync(file, 'utf8');
  const own = browser ? null : await chromium.launch({ channel: 'msedge', headless: true });
  const context = await (browser || own).newContext();
  try {
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href);
    const data = await page.evaluate(READ_QUESTIONS, raw);
    if (!data) throw new Error(`${file} has no .flow[data-lesson]: it is not a lesson page`);
    return data;
  } finally {
    await context.close();
    if (own) await own.close();
  }
}

// The sheet as text. Nothing in it comes from data-answer, data-accept, data-hint or .why.
export async function blindSheet(file, options) {
  const d = await readQuestions(file, options);
  const out = [`LESSON ${d.lesson}  ${d.title}`, `${d.questions.length} questions`, ''];
  if (d.passage.length) out.push('PASSAGE', ...d.passage, '');
  out.push('QUESTIONS');
  for (const q of d.questions) {
    out.push(`[${q.id}]${q.usesPassage ? '  (answer from the passage)' : ''}`);
    for (const line of [...q.around, ...q.lines]) out.push('    ' + line);
    out.push('    ' + (q.buttons.length ? 'choose one: ' + q.buttons.map((b) => b.text).join(' | ') : 'write the missing word or words'));
  }
  return out.join('\n') + '\n';
}

// The keys, in page order: { id, answer, label (the text of the keyed button), accept }.
export async function answerKey(file, options) {
  const d = await readQuestions(file, options);
  return d.questions.map((q) => ({
    id: q.id,
    answer: q.answer,
    label: (q.buttons.find((b) => b.v === q.answer) || { text: '' }).text,
    accept: q.accept,
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const name = args.find((a) => !a.startsWith('--'));
  const file = name && (fs.existsSync(name) ? path.resolve(name) : path.join(ROOT, 'site', 'lessons', name.replace(/\.html$/, '') + '.html'));
  if (!file || !fs.existsSync(file)) {
    console.error(name ? `no lesson page ${name}: ${file} does not exist` : 'usage: node blind.mjs <lesson page, such as 02-sentence-skeleton> [--key]');
    process.exit(1);
  }
  if (args.includes('--key')) {
    for (const k of await answerKey(file)) {
      const label = k.label && k.label !== k.answer ? ` (${k.label})` : '';
      console.log(`[${k.id}] ${k.answer}${label}${k.accept.length ? ' | also: ' + k.accept.join(', ') : ''}`);
    }
  } else {
    process.stdout.write(await blindSheet(file));
  }
}
