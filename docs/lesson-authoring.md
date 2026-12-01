# Writing a lesson for the IELTS study site

This is the brief every lesson writer reads first. It holds what the first four lessons taught
about making one. A lesson is three files you write by hand, checked by the tools named below:

1. `video/lesson-NN/script.json`: the narration of the clip.
2. `video/lesson-NN/index.html`: the scenes of the clip.
3. `site/lessons/NN-<slug>.html`: the lesson page.

Stay inside your own lesson's files. Other writers may be working on other lessons at the same time.

## Who learns from this

One Thai engineering student, target IELTS band 5.5 to 6.0, weak in reading and grammar,
conversational English from three months of Work and Travel, studying alone. The site follows the
Thai tutor พี่ภูผา (Mr.Phoops); what he teaches is in `research/02-phupha-method.md`. Read the
parts your lesson's outline names. What matters for a writer:

- Thai that sounds like an older student helping a younger one: direct, short sentences, no academic grammar words without their Thai meaning.
- Teach by doing exam-style questions step by step, not by opening with theory.
- Say why every rule is the way it is. A lucky guess does not count as knowing.
- Where the lesson follows him, it may say "พี่ภูผาแนะนำว่า ..." for exactly those points. What the site adds is never put in his mouth.

## The model to copy

Read these and no more than you need of anything else:

- Page: `site/lessons/04-gap-fill.html` (watch screens, choice questions with written buttons, Thai-language questions, gap questions, the done screen). `site/lessons/03-skim-scan-keywords.html` shows a passage with a title and lettered paragraphs.
- Clip: `video/lesson-04/script.json` and `video/lesson-04/index.html`; `video/engine.js` for what `data-step`, `data-word`, `data-delay`, `data-dur`, `data-out` and `data-fx` do; `video/video.css` for the scene looks.
- Question shapes the tests cover: `video/test/fixtures/pages/practice.html`.

### Page contract (the tools check most of this)

- `<main class="flow" data-lesson="NN">`, `.flow-head` with the screen count, the clip placeholder `<div class="player clipbox" data-shared="clip" data-clip="../media/lesson-NN.mp4" hidden></div>`, at most one `<div data-shared="passage" hidden>` (it may hold a title and several paragraphs), the screens, `.flow-nav`, then the scripts `../media/lesson-NN.cues.js`, `../assets/app.js`, `../assets/flow.js`.
- A screen is `<section class="screen" data-type="watch|ask|done" data-screen="unique-id">`. Watch screens carry `data-scenes="a b"`; in page order they name every scene of the clip once, in clip order. One question per ask screen. Exactly one done screen, last.
- A question starts exactly `<div class="q" data-id="..." data-answer="...">` (a test of the home page counts the questions of a page by that opening). It has a `.q-text`, either a `.choices` group or an `input` with `<div class="actions"></div>`, and a `<p class="why" hidden>` that gives the reason in Thai.
- Choice: `<div class="choices"><button type="button" data-v="...">`. The key is the `data-v` of one button. Add `data-answer-label` when the button text differs from its value (TRUE / FALSE / NOT GIVEN with values `t`, `f`, `ng`). An empty `.choices` is filled with noun / verb / adjective / adverb.
- Text written in Thai inside a question takes class `th`: `<p class="q-text th" lang="th">`, `<div class="choices th">` (buttons stack, Thai font).
- Gap: the key is a whole word of the passage, copied in its form; `data-ref` names a `<span id="ev-...">` inside the passage that holds it; `data-accept="a|b"` only for a true alternative; `data-hint` for the message after a wrong try.
- Evidence: `data-ref` may sit on a choice question too (the span is underlined after the answer). It must name an element inside the passage.
- A `<q>` inside `.why` quotes the passage word for word. On a page with no passage, do not use `<q>`.
- Everything a learner must read to answer a passage question sits in the one shared passage, in `p`, `li`, `h3` or `h4` elements. The sheet for the blind second reader (`video/blind.mjs`) prints only those; text in a second passage, a table or a bare `div` would be missing from it, and the review would prove nothing.
- A question with `data-ref` shows the passage on its own screen (`<div data-use="passage"></div>`), or the underlined evidence is nowhere to be seen.
- Topbar nav has only `<a href="../index.html#lessons">บทเรียนทั้งหมด</a>`. The done screen has the score, `.mark-done`, `.reset`, `<div class="missed" data-live></div>` and a `.point.after` block titled "สรุปของบท" with three to five things to remember.

### Clip contract

- `script.json`: `{ "id": "lesson-NN", "title": "...", "scenes": [{ "id", "steps": [...] }] }`. A step is `{ "say": "...", "voice": "en"?, "pause": seconds? }` or `{ "think": seconds }`. Thai is the default voice; a whole English sentence read aloud is its own step with `"voice": "en"`.
- `index.html`: one `<section class="scene sc-..." id="<scene id>">` per scene, same ids and order as the script. Visuals follow the words through `data-step` and `data-word`; a `data-word` must be a word the voice really says in that step, or the build stops and names it.
- 9 to 12 scenes. The first is the title, the last a summary. Every answer the clip reveals comes after a think beat of 3 to 6 seconds.
- Scene looks in `video/video.css`: `sc-title` (lesson number, big title), `sc-hook` (the problem in one example), `sc-types` (rows of term, meaning, examples), `sc-sentence` (one large sentence with marks and keys), `sc-check` (a quick question), `sc-work` (a worked exam item beside its text), `sc-summary` (numbered steps). Parts: `.h`, `.note`, `.fact`, `.slot`, `.think` with `.track` and `.bar`, `.blank`, `.mark.noun|verb|adj|adv`.

## Rules that came out of the first four lessons

- **Colour means word type and nothing else.** The four highlighters are noun (blue), verb (coral), adjective (green), adverb (yellow). A keyword, evidence or a part to set aside is shown with underline, a box, the pen colour, brackets or dimming.
- **Do not edit shared files:** `video/video.css`, `video/engine.js`, `video/build.mjs`, `video/lint.mjs`, anything in `site/assets/`, other lessons, tests. A look only your lesson needs goes in a `<style>` block in your own `index.html` (or, if truly needed, your own page) and is named in your report. Changing `video.css` or `engine.js` would make every published clip stale.
- **Length.** The draft clip (free voice) is 240 to 270 seconds. The final voice runs about 1.35 times longer and a finished clip may not pass 390 seconds. If your draft is longer, cut narration; do not ask for a faster voice.
- **Padding.** Any box, chip or label with a border or a fill has at least 12px of space around its text at clip size.
- **Words.** Use the terms earlier lessons use: คำเด่น (a stand-out word to search for), keyword (the word chosen to search with), โครง (the skeleton of a sentence), ใส่วงเล็บไว้ก่อน (bracket a preposition group, never "delete" it), ข้ามไปก่อน (skip a comma part on the first reading). Say the Thai meaning of a new grammar word the first time.
- **No absolute that is not true.** "เสมอ", "ทุกครั้ง", "ไม่มีทาง" only when it really is always so. Otherwise "ส่วนใหญ่", "มัก".
- **The last line of the clip says the lesson is over** and what to carry away. Never "do the exercises under the clip": the exercises sit between the clip sections.
- **Thai text has no em dashes.** No emoji, no decorative icons.

## Content rules

- Every English sentence and passage is written new for this lesson. Nothing copied or adapted from Cambridge IELTS books or any published test. IELTS Academic style, B1 words. Use well-known facts you are sure of, or an invented setting (a town, a company, a study) that claims nothing false about the real world. No real living people.
- A passage is 90 to 220 words. Early practice sentences are short (8 to 14 words); later ones may reach about 25.
- **Every question has exactly one defensible answer.** A second reader who sees only the question and the passage must reach the same answer; after you finish, one will. Wrong options are wrong for a reason you can state. No question depends on outside knowledge or on something the lessons have not taught.
- Build on what earlier lessons taught and do not teach what later lessons own; both lists are in your outline.

## Commands (run from `video/`)

- Pictures and timing: `node build.mjs lesson-NN --draft --no-video --stills=auto`. It writes one still just before the end of every scene and one in the middle of every think beat to `out/lesson-NN/stills/`, with contact sheets `sheet-1.jpg`, `sheet-2.jpg`. Look at the sheets; open a full-size still only where a sheet shows something wrong. In a think beat the answer must not be visible. A `WARNING <scene>: content reaches ...` line means text leaves the safe area: fix it.
- The clip for the page: `node build.mjs lesson-NN --preview` (free voice, a few minutes; give it a 10 minute limit). It puts a draft clip into `site/media/` so the page works.
- Lints: `node check.mjs --lint-only`. No `LINT NN-<slug> ...` line may remain for your page. Lines about other lessons are not yours.
- **Never use `--final`**, never run the whole `node check.mjs`, never read or edit `video/.env`. The finished clip and the full test run are the main session's job.
- The free voice needs the network; if it fails, run the command again.
- Look at your page the way a learner will: a short Playwright script (`chromium` from `playwright-core`, `chromium.launch({ channel: 'msedge', headless: true })`, run with `node` from `video/`, kept in your scratch folder), page opened by `file://` URL at 1280x800 and 360x740. Step through a watch screen, a choice question right and wrong, a gap question if you have one, and the done screen. No page error, no sideways scrolling at 360.

## Your report (to the main session)

- Files written; scenes, spoken steps, seconds of think beats, draft clip length.
- Screens and questions, with each question id, its kind and its key.
- The last lines of your `--preview` build and of `node check.mjs --lint-only` for your page.
- Which sheets and screenshots you looked at, and anything that still looks off.
- Any `<style>` you added and why.
- The line for `site/assets/course.js`: slug, number of questions, and a one-line Thai note like "เรียนทีละขั้น N ขั้น คลิปสั้น N ช่วงสลับกับแบบฝึก N ข้อ ใช้ราว N นาที".
- Everything you are unsure about in the content: a rule you simplified, a question that could be read two ways.
