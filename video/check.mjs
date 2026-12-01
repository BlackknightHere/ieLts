// Runs every check for the site:  node video/check.mjs [--update-snapshots] [--lint-only] [--root=<folder>]
//
// First the lesson lints (video/lint.mjs), on every lesson page under site/lessons. Each problem
// is printed as "LINT <page> <rule>: <message>", and each lesson that is still a draft as "DRAFT <page>: ...". Then the page tests under video/test/.
// The exit code is 0 only when the lints found nothing and every test passed.
//
// --update-snapshots  the page tests write their snapshots again instead of comparing with them
// --lint-only         run the lints and stop
// --root=<folder>     lint the lesson pages of another project folder (one that has site/lessons).
//                     The tests of the lints use it; the page tests always run on this project.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintSite, draftLine, voiceProblem } from './lint.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const rootArg = args.find((a) => a.startsWith('--root='));
const root = rootArg ? path.resolve(rootArg.slice('--root='.length)) : path.resolve(HERE, '..');

const pages = await lintSite({ root });
let problems = 0;
for (const page of pages) {
  for (const { rule, message } of page.problems) {
    console.log(`LINT ${page.page} ${rule}: ${message}`);
    problems += 1;
  }
}
// One problem belongs to the site, not to a page: released lessons narrated by different voices.
const voice = voiceProblem(pages);
if (voice) { console.log(`LINT site voice: ${voice}`); problems += 1; }
// A lesson that is not released for good is allowed a draft clip; say so, every run.
const drafts = pages.map(draftLine).filter(Boolean);
drafts.forEach((line) => console.log(line));
const draftNote = drafts.length ? `; ${drafts.length} draft lesson(s) not held to the release rules` : '';
// No lesson page at all means the lints looked in the wrong place: that is not a pass.
const lintSummary = !pages.length ? `lint: no lesson page found in ${path.join(root, 'site', 'lessons')}`
  : problems ? `lint: ${problems - (voice ? 1 : 0)} problem(s) in ${pages.filter((p) => p.problems.length).length} of ${pages.length} lesson page(s)${voice ? ', and the released lessons do not share one voice' : ''}${draftNote}`
    : `lint: ${pages.length} lesson page(s), no problems${draftNote}`;
const lintFailed = problems > 0 || !pages.length;
console.log(lintSummary);

let testsFailed = false;
if (!args.includes('--lint-only')) {
  const env = { ...process.env };
  if (args.includes('--update-snapshots')) env.UPDATE_SNAPSHOTS = '1';
  const result = spawnSync(process.execPath, ['--test', '--test-concurrency=1', 'test/*.test.mjs'], { cwd: HERE, stdio: 'inherit', env });
  testsFailed = result.status !== 0;
  // The test output is long: say again that the lints failed, so it is not missed above it.
  if (lintFailed) console.log(`${lintSummary} (listed before the test output)`);
}
process.exitCode = lintFailed || testsFailed ? 1 : 0;
