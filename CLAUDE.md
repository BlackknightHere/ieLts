# IELTS study site - project rules

These rules add to the user's global rules. Where they differ, these win for this project.

## Which model does what

The user set this split on 2026-12-02 after a usage review: two days in one Fable chat plus 34 subagents used far more credit than the work needed.

| Work | Model |
|---|---|
| Planning and design: `/write-plan`, the structure of a new week, a change to how the site or the clip pipeline works | Fable, in the main session |
| Building: writing lessons, code and tests, running builds, fixing bugs | Opus, for the main session and for every writer or implementer subagent |
| Small side jobs: research, reading docs, collecting details, blind-answer checks, `/simplify` passes | Sonnet subagent |
| Reading one web page | the `web-fetch` agent |
| Judging whether something is correct: answer keys, grammar explanations, plan reviewers, code reviewers | Opus subagent, never Sonnet |

- Pass `model` on every Agent call. A subagent started without it runs on the main session's model.
- The correctness row is not negotiable: the user is weak at grammar and cannot catch a wrong answer key themself.
- The main session runs on the model the user picked for the chat. When a Fable chat reaches a building step, say so in one line and suggest carrying on in a new Opus chat.
- Go up a tier only for a reason, and say when you do: Opus to Fable after two failed attempts at the same problem, or for a decision that changes the plan.
- A one-page outline (weeks 3 and 4 need only that) is building work, not planning: Opus writes it.

## Keeping a chat small

Every step re-reads the whole chat, so a long chat costs more per step than a short one.

- One chat per stage: plan in one chat, build each batch (for example one week of lessons) in a new one. The plan file, `docs/lesson-authoring.md` and the memory notes carry what the next chat needs.
- When a batch is finished, say in one line that the next batch is cheaper in a new chat.
- A lesson writer gets `docs/lesson-authoring.md` plus the outline of its lesson. It does not read the pipeline sources (`video/build.mjs`, `video/lint.mjs`, `site/assets/style.css`, earlier lessons) unless its task needs one of them.

## Reviews

- A batch that only adds lesson content (files under `site/lessons/` and `video/lesson-NN/`, plus the lesson's entry in `site/assets/course.js`) gets one review round: the main session reads the whole narration, one Sonnet blind reader per lesson answers from `node blind.mjs <page>`, and `node video/check.mjs` passes. No separate scrutinize, correctness or simplify agents for it.
- A batch that changes pipeline or site code (`video/*.mjs`, `site/assets/*`) gets the full review from the global rules, with Opus reviewers.
