// The home page: the continue card (the lesson to study next, with one study button), the course
// drawn from course.js as a path (the pretest, then four stages) with the state of each lesson,
// the log of scores from real test papers, and the backup file. No network calls: everything
// works when the files are opened straight from disk. (An account is the work of account.js.)
(function () {
  const course = window.COURSE;
  const progress = window.IELTS; // readLesson and rightCount, from app.js
  const stagesBox = document.getElementById('stages');
  if (!course || !Array.isArray(course.stages) || !progress || !stagesBox) return;

  const PREFIX = 'ielts.'; // every stored key of this site starts with this
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  // A line of feedback next to a tool. kind: 'bad', 'good', or nothing for plain information.
  const say = (box, text, kind) => {
    box.textContent = text;
    box.classList.toggle('bad', kind === 'bad');
    box.classList.toggle('good', kind === 'good');
  };

  // ---- storage ----
  // The browser may refuse storage altogether (blocked site data, some private windows) or refuse
  // to write. Both are found once, here, with a throwaway key that is not part of a backup.
  const canStore = (function () {
    try {
      const probe = 'ielts-probe';
      localStorage.getItem(probe);
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      return true;
    } catch (e) { return false; }
  })();
  // A stored value, parsed; null when it is missing, damaged or cannot be read.
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
  // Stores a value. False when the browser refused.
  const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } };
  // Every stored value of this site, as the raw strings. Throws when storage cannot be read.
  const ours = () => {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(PREFIX)) out[key] = localStorage.getItem(key);
    }
    return out;
  };

  // ---- dates ----
  const pad = (n) => String(n).padStart(2, '0');
  const isoDay = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); // on this machine's clock
  const validDay = (s) => typeof s === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s);
  const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  // "2026-11-30" -> "30 พ.ย. 2026"
  const thaiDay = (iso) => { const [y, m, d] = iso.split('-'); return +d + ' ' + MONTHS[+m - 1] + ' ' + y; };

  // ---- lessons, their state, and the lesson to study next ----
  // steps: what is studied on a page of its own, in path order: lessons and practice pages (drills)
  const steps = [];
  course.stages.forEach((stage) => stage.items.forEach((item) => { if (item.type !== 'practice') steps.push({ item, stage }); }));
  const lessons = steps.filter((s) => s.item.type === 'lesson');
  const numberOf = (item) => Number(item.id);
  const pageOf = (item) => 'lessons/' + item.slug + '.html';
  // The step-by-step page stores its position as soon as it is opened. Only the current shape
  // counts as "opened": an older record (a bare number, or one keyed by position) is ignored.
  const flowOf = (id) => { const flow = read(PREFIX + 'flow.' + id); return plain(flow) && flow.v === 2 && typeof flow.screen === 'string' ? flow : null; };
  const opened = (id) => !!flowOf(id);
  // kind: 'closed' (not released), 'new', 'doing' or 'done'
  const stateOf = (item) => {
    if (!item.released) return { kind: 'closed', text: 'ยังไม่เปิด' };
    const stored = progress.readLesson(item.id);
    if (!stored && !opened(item.id)) return { kind: 'new', text: 'ยังไม่เริ่ม' };
    const done = !!stored && stored.done === true;
    const right = stored ? Math.min(progress.rightCount(stored), item.questions) : 0;
    return { kind: done ? 'done' : 'doing', text: (done ? 'เรียนจบแล้ว' : 'กำลังเรียน') + ', แบบฝึกถูก ' + right + ' จาก ' + item.questions };
  };
  // How far the learner is inside a lesson: the clip sections watched to the end (from the position
  // record) and the questions answered, right or wrong; neither more than the lesson has. A lesson
  // with no clip count in course.js is counted by its questions only.
  // Write and speak tasks count too, so the bar is not full before the essay.
  // Gives the line "ดูคลิป 3/8 · แบบฝึก 5/17" and the share done, 0 to 100.
  const countsOf = (item) => {
    const clips = Number.isInteger(item.clips) && item.clips > 0 ? item.clips : 0;
    const questions = Number.isInteger(item.questions) ? item.questions : 0;
    const flow = flowOf(item.id), stored = progress.readLesson(item.id);
    const watched = flow && plain(flow.watched) ? Object.values(flow.watched).filter((w) => w === true).length : 0;
    const answered = stored ? Object.values(stored.answers).filter((a) => plain(a) && typeof a.ok === 'boolean').length : 0;
    const tasks = item.tasks || 0;
    const handed = stored && plain(stored.tasks) ? Object.values(stored.tasks).filter((t) => plain(t) && (t.sent === true || t.done === true)).length : 0;
    const w = Math.min(watched, clips), a = Math.min(answered, questions), t = Math.min(handed, tasks);
    const all = clips + questions + tasks;
    return {
      text: (clips ? 'ดูคลิป ' + w + '/' + clips + ' · ' : '') + 'แบบฝึก ' + a + '/' + questions + (tasks ? ' · งาน ' + t + '/' + tasks : ''),
      pct: all ? Math.round(100 * (w + a + t) / all) : 0,
    };
  };
  const fill = (bar, pct) => { bar.firstElementChild.style.width = pct + '%'; };
  // A bar for a share done; the numbers beside it say the same in words.
  const meter = (pct) => {
    const bar = el('span', 'meter');
    bar.setAttribute('aria-hidden', 'true');
    bar.append(el('span'));
    fill(bar, pct);
    return bar;
  };
  // The page studied last (ielts.last, kept by app.js) when it is begun and not finished. Otherwise
  // the first released step that is not finished; the first released one when all are. A practice page
  // that stands before the last lesson finished in order waits until no lesson is left, so a learner in
  // mid-course is not sent back when new practice pages appear.
  const nextStep = () => {
    const open = steps.filter((s) => s.item.released);
    if (!open.length) return null;
    const isDone = open.map((s) => stateOf(s.item).kind === 'done');
    const lessonAt = open.findIndex((s, i) => s.item.type === 'lesson' && !isDone[i]); // the first unfinished lesson
    const before = open.reduce((last, s, i) => (s.item.type === 'lesson' && i < lessonAt ? i : last), -1); // the lesson before it
    // a lesson the learner is inside of goes first: a practice page before it does not call them out of it
    const inside = lessonAt >= 0 && countsOf(open[lessonAt].item).pct > 0;
    // the page studied last goes before all of that, while it is begun and not finished
    const last = read(PREFIX + 'last');
    const lastAt = plain(last) ? open.findIndex((s, i) => s.item.id === last.id && !isDone[i] && countsOf(s.item).pct > 0) : -1;
    const at = lastAt >= 0 ? lastAt : inside ? lessonAt : open.findIndex((s, i) => !isDone[i] && i > before);
    return { ...open[Math.max(at, 0)], allDone: at < 0, lessonLeft: lessonAt >= 0 };
  };
  // The real-test task that is due: the first one not ticked among those that stand before the step on
  // the card, or on the whole path once no lesson is left. null when there is none.
  const dueTask = (next, ticked) => {
    const path = course.stages.flatMap((stage) => stage.items);
    const reached = next.lessonLeft ? path.indexOf(next.item) : path.length;
    return path.slice(0, reached).find((i) => i.type === 'practice' && ticked[i.id] !== true) || null;
  };
  const ticks = () => { const stored = read(PREFIX + 'practice'); return plain(stored) ? stored : {}; };
  // "บทที่ 1 ถึง 16 เสร็จ 4 จาก 20": the stage's lessons, then how many of its lessons and practice tasks are done
  const stageState = (stage, ticked) => {
    const inStage = stage.items.filter((i) => i.type === 'lesson');
    const first = inStage.length && numberOf(inStage[0]), last = inStage.length && numberOf(inStage[inStage.length - 1]);
    const range = inStage.length ? 'บทที่ ' + first + (last === first ? '' : ' ถึง ' + last) + ' ' : '';
    if (inStage.length && !inStage.some((i) => i.released)) return range + 'ยังไม่เปิด';
    const done = stage.items.filter((i) => (i.type === 'practice' ? ticked[i.id] === true : stateOf(i).kind === 'done')).length;
    return range + 'เสร็จ ' + done + ' จาก ' + stage.items.length;
  };

  const studyWord = (item, kind) => (item.type === 'drill' ? (kind === 'doing' ? 'ฝึกต่อ' : 'เริ่มฝึก') : kind === 'doing' ? 'เรียนต่อ' : 'เริ่มเรียน');
  // A lesson on the path is one of: done, now (the lesson the continue card offers, which holds the
  // big study button), todo (released, not finished) or lock (not released). due: the lesson that is now.
  // A practice page is drawn the same way, without a number.
  const stepRow = (item, due) => {
    const isDrill = item.type === 'drill';
    const st = stateOf(item);
    const place = !item.released ? 'lock' : st.kind === 'done' ? 'done' : item === due ? 'now' : 'todo';
    const li = el('li', isDrill ? place + ' drill' : place);
    li.dataset[isDrill ? 'drillId' : 'lessonId'] = item.id;
    const row = el(item.released ? 'a' : 'div', 'row');
    if (item.released) row.setAttribute('href', pageOf(item));
    const state = el('span', 'state', st.text);
    state.dataset.lessonState = item.id;
    const title = el('span', 'title');
    // a draft: the page is written, the clip still has the trial voice
    if (item.draft) title.append(el('span', 'tag', 'ร่าง'), ' ');
    title.append(item.title);
    if (isDrill || item.kind) title.append(' ', el('span', 'kind', isDrill ? 'หน้าฝึก' : item.kind)); // Grammar, Reading, ...
    row.append(el('span', 'no', isDrill ? '' : numberOf(item)), title, state);
    if (item.gain) row.append(el('span', 'gain', item.gain)); // what the learner can do after the lesson
    if (item.note) row.append(el('span', 'meta', item.note));
    // The whole row is the link, so the study button and the review mark are parts of it, not links of their own.
    if (place === 'now' || (place === 'todo' && st.kind === 'doing')) {
      const counts = countsOf(item);
      row.append(el('span', 'nums', counts.text));
      if (place === 'now') row.append(meter(counts.pct), el('span', 'study', studyWord(item, st.kind)));
    }
    if (place === 'done') row.append(el('span', 'again', 'ทบทวน'));
    li.append(row);
    return li;
  };
  // A practice task is ticked by the learner; the tick is kept in ielts.practice.
  // changed(ticks) runs once a tick is stored, so the stage it belongs to can count it.
  const practiceRow = (item, ticked, changed) => {
    const li = el('li', 'practice');
    li.id = 'task-' + item.id; // the continue card links here
    const row = el('label', 'row');
    const box = el('input');
    box.type = 'checkbox';
    box.autocomplete = 'off'; // on Back the browser puts no old tick over what is stored
    box.dataset.practice = item.id;
    box.checked = ticked[item.id] === true;
    box.disabled = !canStore;
    const state = el('span', 'state', box.checked ? 'ทำแล้ว' : 'ยังไม่ทำ');
    state.setAttribute('aria-hidden', 'true'); // the checkbox already says it
    box.addEventListener('change', () => {
      const now = ticks();
      if (box.checked) now[item.id] = true; else delete now[item.id];
      if (!write(PREFIX + 'practice', now)) { box.checked = !box.checked; $('storage-note').hidden = false; return; }
      state.textContent = box.checked ? 'ทำแล้ว' : 'ยังไม่ทำ';
      if (changed) changed(now);
    });
    const no = el('span', 'no');
    no.append(box);
    const title = el('span', 'title', item.title);
    if (item !== course.pretest) title.append(' ', el('span', 'kind', 'ข้อสอบจริง')); // the row stands among lessons
    row.append(no, title, state);
    if (item.gain && item !== course.pretest) row.append(el('span', 'gain', item.gain)); // the pretest has its own line, with a link
    li.append(row);
    if (item !== course.pretest) { // outside the label, so following it does not tick the box
      const where = el('p', 'gain'), link = el('a', 'to-scores', 'หาข้อสอบจริงได้จากไหน');
      link.setAttribute('href', '#papers');
      where.append(link);
      li.append(where);
    }
    return li;
  };
  // The pretest, first on the path: a tick box like any practice task, and a link down to the
  // score log for its score. The link sits outside the label, so following it does not tick the box.
  const pretestRow = (item, ticked) => {
    const li = practiceRow(item, ticked, offerPretest);
    const gain = el('p', 'gain', item.gain ? item.gain + ' ' : '');
    const link = el('a', 'to-scores', 'ใส่คะแนนในตารางคะแนนซ้อม');
    link.setAttribute('href', '#scores');
    gain.append(link);
    li.append(gain);
    const list = el('ol', 'lessons pretest');
    list.id = 'pretest'; // the continue card links here
    list.append(li);
    return list;
  };

  // A new learner (no released lesson opened or answered yet) who has not ticked the pretest is
  // offered it under the study button.
  function offerPretest(ticked) {
    const fresh = lessons.every((l) => !l.item.released || stateOf(l.item).kind === 'new');
    $('continue-pretest').hidden = !(course.pretest && fresh && ticked[course.pretest.id] !== true);
  }

  // One line that names the real-test task that is due and leads to its row, where it is ticked.
  function offerTask(next, ticked) {
    const task = next && dueTask(next, ticked), link = $('continue-task');
    link.hidden = !task;
    link.textContent = task ? 'ข้อสอบจริงที่ยังไม่ได้ทำ: ' + task.title.split(':')[0] : '';
    if (task) link.setAttribute('href', '#task-' + task.id);
  }
  // The row may stand in a stage that is folded: open it before the browser goes there.
  $('continue-task').addEventListener('click', () => {
    const row = $($('continue-task').hash.slice(1));
    if (row) row.closest('details').open = true;
  });

  // The continue card: the lesson to study next, its cover, its stage, how far the learner is
  // inside it, and the one study button. Under it, how many lessons of the whole course are done.
  function drawCard(next, ticked) {
    if (next) {
      const button = $('continue'), counts = countsOf(next.item);
      button.setAttribute('href', pageOf(next.item));
      button.textContent = next.allDone ? 'ทบทวน' : studyWord(next.item, stateOf(next.item).kind);
      const isDrill = next.item.type === 'drill'; // a practice page has no clip, so no cover picture
      $('continue-cover-link').hidden = isDrill;
      $('continue-cover-link').setAttribute('href', pageOf(next.item));
      // the cover picture is made here, so the page never holds an image of the wrong lesson
      let cover = $('continue-cover');
      if (!cover) {
        cover = el('img');
        cover.id = 'continue-cover';
        cover.alt = '';
        cover.loading = 'lazy';
        $('continue-cover-link').append(cover);
      }
      if (isDrill) cover.removeAttribute('src'); else cover.setAttribute('src', 'media/lesson-' + next.item.id + '.jpg');
      $('continue-stage').textContent = next.allDone ? (lessons.every((l) => l.item.released) ? 'เรียนจบครบทุกบทแล้ว' : 'เรียนจบทุกบทที่เปิดแล้ว บทถัดไปยังไม่เปิด') : 'ช่วงที่ ' + next.stage.n + ' ' + next.stage.title;
      $('continue-where').textContent = isDrill ? next.item.title : 'บทที่ ' + numberOf(next.item) + ' ' + next.item.title;
      $('continue-nums').textContent = counts.text;
      fill($('continue-bar'), counts.pct);
    }
    offerPretest(ticked);
    offerTask(next, ticked);
    const done = lessons.filter((l) => stateOf(l.item).kind === 'done').length;
    $('course-done').textContent = 'เรียนจบ ' + done + ' จาก ' + lessons.length + ' บท';
    fill($('course-bar'), lessons.length ? Math.round(100 * done / lessons.length) : 0);
  }

  // ---- the greeting: ielts.profile = { name, at } ----
  const nameForm = $('name-form'), nickIn = $('name-in'), nameEdit = $('name-edit');
  const nameOf = () => { const p = read(PREFIX + 'profile'); return plain(p) && typeof p.name === 'string' ? p.name.trim().slice(0, 40) : ''; };
  const drawName = (editing) => {
    const name = nameOf();
    // a learner may type the คุณ too (a name such as คุณากร keeps it: there a vowel follows)
    $('hello-name').textContent = name ? 'สวัสดี คุณ' + name.replace(/^คุณ\s*(?=[ก-ฮเ-ไA-Za-z])/, '') : 'สวัสดี';
    nameForm.hidden = !canStore || !(editing || !name);
    nameEdit.hidden = !canStore || !nameForm.hidden;
    if (document.activeElement !== nickIn || !editing) nickIn.value = name; // what is being typed stays
    $('name-msg').textContent = '';
  };
  nameEdit.addEventListener('click', () => { drawName(true); nickIn.focus(); nickIn.select(); });
  nameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!nickIn.value.trim() && !nameOf()) { $('name-msg').textContent = 'พิมพ์ชื่อก่อน แล้วกดบันทึก'; nickIn.focus(); return; }
    if (!write(PREFIX + 'profile', { name: nickIn.value.trim().slice(0, 40), at: Date.now() })) { $('storage-note').hidden = false; return; }
    drawName();
    if (!nameEdit.hidden) nameEdit.focus();
  });

  // What the answers of a page say. right and answered are what its row on the path counts. met also
  // counts a question tried or opened again and still open; first counts those right at the first try. A pick of a set that is not checked yet ({ v }) is no answer.
  const resultOf = (item) => {
    const stored = progress.readLesson(item.id), most = item.questions || 0;
    const all = stored ? Object.values(stored.answers).filter(plain) : [];
    const met = all.filter((a) => typeof a.ok === 'boolean' || a.tries > 0);
    const cap = (list) => Math.min(list.length, most);
    return {
      right: cap(all.filter((a) => a.ok === true)), answered: cap(all.filter((a) => typeof a.ok === 'boolean')),
      met: cap(met), first: cap(met.filter((a) => a.ok === true && !(a.tries > 1))),
    };
  };
  const nameOfPage = (item) => (item.type === 'drill' ? 'หน้าฝึก ' : 'บทที่ ' + numberOf(item) + ' ') + item.title;

  // answers before a page is judged; questions not right yet, and their share, that make a weak point; pages listed
  const ENOUGH = 5, PATTERN = 2, SHARE = .3, SHOWN = 5;
  function drawResults(next) {
    const results = steps.filter((s) => s.item.released).map(({ item }) => ({ item, ...resultOf(item) }));
    const sum = (key, list = results) => list.reduce((n, r) => n + r[key], 0);
    const left = lessons.filter((l) => stateOf(l.item).kind !== 'done').length;
    const toStudy = lessons.filter((l) => l.item.released && stateOf(l.item).kind !== 'done').length;
    if (next) {
      const drill = next.item.type === 'drill', doing = stateOf(next.item).kind === 'doing';
      $('hello-next').textContent = next.allDone ? (left ? 'เรียนจบทุกบทที่เปิดแล้ว กลับมาทบทวนบทไหนก็ได้' : 'เรียนจบครบทุกบทแล้ว กลับมาทบทวนบทไหนก็ได้')
        : (left ? '' : 'เรียนจบครบทุกบทแล้ว ') + 'วันนี้มี' + nameOfPage(next.item) + ' ให้' + (drill ? (doing ? 'ทำต่อ' : 'ทำ') : doing ? 'เรียนต่อ' : 'เริ่มเรียน')
          + (toStudy ? ' เหลืออีก ' + toStudy + ' บท' : '');
    }
    const answered = sum('answered');
    $('hello-score').textContent = answered ? 'คะแนนของคุณ ถูก ' + sum('right') + ' จาก ' + answered + ' ข้อที่ทำแล้ว' : 'ยังไม่มีคะแนน ทำแบบฝึกข้อแรกแล้วคะแนนจะขึ้นตรงนี้';

    const judged = results.filter((r) => r.met >= ENOUGH);
    const missed = (r) => r.met - r.right; // trying a question again until it is right takes it off
    const weak = judged.filter((r) => missed(r) >= PATTERN && missed(r) / r.met >= SHARE).sort((a, b) => missed(b) / b.met - missed(a) / a.met || missed(b) - missed(a)).slice(0, SHOWN);
    $('hello-weak').hidden = !weak.length;
    $('weak-empty').hidden = !!weak.length;
    $('weak-empty').textContent = judged.length ? 'ยังไม่มีหน้าไหนที่พลาดบ่อย เรียนต่อได้เลย' : 'ยังบอกไม่ได้ ทำแบบฝึกในบทเดียวกันอย่างน้อย ' + ENOUGH + ' ข้อก่อน แล้วกลับมาดูตรงนี้';
    $('weak-pages').replaceChildren(...weak.map((r) => {
      const li = el('li'), link = el('a', 'button quiet', 'กลับไปทบทวน'), words = el('div');
      link.setAttribute('href', pageOf(r.item) + '?step=99'); // the last step, where the missed questions are listed
      link.setAttribute('aria-label', 'กลับไปทบทวน ' + nameOfPage(r.item));
      words.append(el('span', 'what', nameOfPage(r.item)), ' ', el('span', 'miss', 'ยังไม่ถูก ' + missed(r) + ' จาก ' + r.met + ' ข้อ'));
      li.append(words, link);
      return li;
    }));
    const skillOf = (item) => (item.type === 'drill' ? item.skill : item.kind);
    const skills = [...new Set(results.map((r) => skillOf(r.item)))].filter(Boolean)
      .map((skill) => { const list = results.filter((r) => skillOf(r.item) === skill); return { skill, met: sum('met', list), first: sum('first', list) }; })
      .filter((s) => s.met);
    $('weak-skills-title').hidden = !skills.length;
    $('weak-skills').replaceChildren(...skills.map((s) => {
      const li = el('li');
      li.append(el('b', '', s.skill), ' ', el('span', '', 'ถูกตั้งแต่ครั้งแรก ' + s.first + ' จาก ' + s.met + ' ข้อ'), meter(Math.round(100 * s.first / s.met)));
      return li;
    }));
  }

  // keep: drawn again for the back/forward cache, so the stages stay exactly as the learner left them
  function drawCourse({ keep = false } = {}) {
    const next = nextStep();
    const ticked = ticks();
    drawCard(next, ticked);
    drawName(!nameForm.hidden && nameForm.contains(document.activeElement));
    drawResults(next);
    const due = next && !next.allDone ? next.item : null; // when every released lesson is finished, none is due
    // Drawn again after a restore: the stages the learner has open stay open.
    const openNow = [...stagesBox.querySelectorAll('details.stage[open]')].map((d) => d.dataset.stage);
    stagesBox.textContent = '';
    if (course.pretest) stagesBox.append(pretestRow(course.pretest, ticked));
    course.stages.forEach((stage) => {
      const group = el('details', 'stage');
      group.dataset.stage = stage.n;
      // the stage of the next step, and that of a task the address names (the page may be loaded again there)
      group.open = openNow.includes(String(stage.n)) || (!keep && ((!!next && next.stage === stage) || stage.items.some((i) => location.hash === '#task-' + i.id)));
      const label = el('span', 'st-state', stageState(stage, ticked));
      // the spaces between the parts are for the text read aloud; the layout spaces them itself.
      // The name and the skills are one block, so on a narrow screen the skills wrap under the name.
      const name = el('span', 'st-head');
      name.append(el('span', 'st-name', 'ช่วงที่ ' + stage.n + ' ' + stage.title));
      if (stage.skills) name.append(' ', el('span', 'st-skills', '(' + stage.skills + ')'));
      const head = el('summary');
      head.append(name, ' ', label);
      if (stage.goal) head.append(' ', el('span', 'st-goal', 'เป้า: ' + stage.goal));
      const list = el('ol', 'lessons'); // one list, in the order of the path
      const recount = (now) => { label.textContent = stageState(stage, now); offerTask(next, now); };
      stage.items.forEach((item) => list.append(item.type === 'practice' ? practiceRow(item, ticked, recount) : stepRow(item, due)));
      group.append(head, list);
      stagesBox.append(group);
    });
  }

  // ---- score log: ielts.mocks = [ { date, name, reading, listening } ], a score is 0 to 40 or null ----
  const form = $('score-form'), scoreMsg = $('score-msg'), scoreEmpty = $('score-empty'), scoreTable = $('score-table');
  const nameIn = $('score-name'), readingIn = $('score-reading'), listeningIn = $('score-listening');
  const score = (n) => n === null || (Number.isInteger(n) && n >= 0 && n <= 40);
  const validMock = (m) => plain(m) && validDay(m.date) && typeof m.name === 'string' && m.name.trim() !== ''
    && score(m.reading) && score(m.listening) && (m.reading !== null || m.listening !== null);
  // Storage can hold anything, so only rows of the right shape are kept.
  const cleanMocks = (list) => (Array.isArray(list) ? list.filter(validMock) : [])
    .map((m) => ({ date: m.date, name: m.name, reading: m.reading, listening: m.listening }));
  const readMocks = () => cleanMocks(read(PREFIX + 'mocks'));
  const outOf40 = (n) => (n === null ? 'ไม่ได้กรอก' : n + ' จาก 40');
  // Reading answers right out of 40: 15 is the target of stage 1, 19 the band 5.5 target, 23 the band 6.0 target.
  const targetNote = (reading) => {
    if (reading === null) return 'ไม่มีคะแนน Reading';
    if (reading < 15) return 'ยังไม่ถึงเป้าของช่วงที่ 1 คือ 15 ข้อ ขาดอีก ' + (15 - reading) + ' ข้อ';
    if (reading < 19) return 'ถึงเป้าของช่วงที่ 1 แล้ว ขาดอีก ' + (19 - reading) + ' ข้อจะถึงเป้า 5.5 คือ 19 ข้อ';
    if (reading < 23) return 'ถึงเป้า 5.5 แล้ว ขาดอีก ' + (23 - reading) + ' ข้อจะถึงเป้า 6.0 คือ 23 ข้อ';
    return 'ถึงเป้า 6.0 แล้ว';
  };

  function drawScores() {
    const list = readMocks();
    const body = scoreTable.querySelector('tbody');
    body.textContent = '';
    list.forEach((mock, i) => {
      const tr = el('tr');
      // data-label is the column heading, shown beside the value on a narrow screen
      const cell = (label, content) => { const td = el('td'); td.dataset.label = label; td.append(content); tr.append(td); };
      const day = el('time', '', thaiDay(mock.date));
      day.setAttribute('datetime', mock.date);
      cell('วันที่', day);
      cell('ข้อสอบ', mock.name);
      cell('Reading', outOf40(mock.reading));
      cell('Listening', outOf40(mock.listening));
      cell('เทียบเป้า Reading', targetNote(mock.reading));
      const remove = el('button', 'remove', 'ลบ');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'ลบคะแนน ' + mock.name + ' วันที่ ' + thaiDay(mock.date));
      remove.addEventListener('click', () => removeScore(i));
      const last = el('td');
      last.append(remove);
      tr.append(last);
      body.append(tr);
    });
    scoreTable.hidden = !list.length;
    scoreEmpty.hidden = !!list.length;
  }
  function removeScore(i) {
    const list = readMocks();
    list.splice(i, 1);
    if (!write(PREFIX + 'mocks', list)) { say(scoreMsg, 'ลบคะแนนไม่สำเร็จ เบราว์เซอร์ไม่ยอมให้เก็บข้อมูล', 'bad'); return; }
    drawScores();
    say(scoreMsg, 'ลบคะแนนแล้ว', 'good');
    // the pressed button is gone: focus moves to the row now in its place, or to the form
    const buttons = scoreTable.querySelectorAll('button.remove');
    (buttons[Math.min(i, buttons.length - 1)] || nameIn).focus();
  }
  // What a score field holds: a whole number 0 to 40, null when left empty, NaN when it is anything else.
  const scoreIn = (field) => {
    const raw = field.value.trim();
    if (field.validity && field.validity.badInput) return NaN;
    if (raw === '') return null;
    return /^\d+$/.test(raw) && +raw <= 40 ? +raw : NaN;
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!canStore) return;
    [nameIn, readingIn, listeningIn].forEach((field) => field.removeAttribute('aria-invalid'));
    const refuse = (field, text) => { field.setAttribute('aria-invalid', 'true'); field.focus(); say(scoreMsg, text, 'bad'); };
    const name = nameIn.value.trim();
    const reading = scoreIn(readingIn), listening = scoreIn(listeningIn);
    if (!name) { refuse(nameIn, 'ใส่ชื่อข้อสอบก่อน เช่น ตัวอย่างทางการ ชุด 1'); return; }
    if (Number.isNaN(reading)) { refuse(readingIn, 'คะแนน Reading ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 40'); return; }
    if (Number.isNaN(listening)) { refuse(listeningIn, 'คะแนน Listening ต้องเป็นจำนวนเต็มตั้งแต่ 0 ถึง 40'); return; }
    if (reading === null && listening === null) { refuse(readingIn, 'ใส่คะแนนอย่างน้อย 1 ช่อง จะเป็น Reading หรือ Listening ก็ได้'); return; }
    const list = readMocks();
    list.push({ date: isoDay(new Date()), name, reading, listening });
    if (!write(PREFIX + 'mocks', list)) { say(scoreMsg, 'บันทึกคะแนนไม่สำเร็จ เบราว์เซอร์ไม่ยอมให้เก็บข้อมูล', 'bad'); return; }
    form.reset();
    drawScores();
    say(scoreMsg, 'บันทึกคะแนนแล้ว', 'good');
  });

  // ---- backup: every ielts.* key in one file, and back again ----
  // File: { app, version, exportedAt, data: { "<key>": "<the stored string>" } }
  const APP = 'ielts-notebook', VERSION = 1;
  const saveBtn = $('backup-save'), openBtn = $('backup-open'), fileIn = $('backup-file'), backupMsg = $('backup-msg');
  const confirmBox = $('backup-confirm'), summary = $('backup-summary'), warn = $('backup-warn');
  const UNCHANGED = 'ข้อมูลในเบราว์เซอร์ไม่ถูกเปลี่ยน';
  const NOT_OURS = 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของกูเทพอิง';
  const BROKEN = 'ไฟล์สำรองนี้เสียหรือถูกแก้ จึงไม่กู้ให้';

  saveBtn.addEventListener('click', () => {
    let data;
    try { data = ours(); } catch (e) { say(backupMsg, 'อ่านข้อมูลในเบราว์เซอร์ไม่ได้ จึงสร้างไฟล์สำรองไม่ได้', 'bad'); return; }
    if (!Object.keys(data).length) { say(backupMsg, 'ยังไม่มีข้อมูลให้สำรอง เรียนหรือใส่คะแนนก่อน แล้วค่อยกลับมาบันทึก'); return; }
    const name = 'ielts-backup-' + isoDay(new Date()) + '.json';
    const backup = { app: APP, version: VERSION, exportedAt: new Date().toISOString(), data };
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const link = el('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(backupMsg, 'สร้างไฟล์สำรอง ' + name + ' แล้ว ดูในโฟลเดอร์ดาวน์โหลดของเครื่อง', 'good');
  });

  // Checks a chosen file from top to bottom before anything is written.
  // Gives { data, exportedAt }, or { error } with the reason in words.
  const checkBackup = (text) => {
    let file;
    try { file = JSON.parse(text); } catch (e) { return { error: NOT_OURS }; }
    if (!plain(file) || file.app !== APP) return { error: NOT_OURS };
    if (file.version !== VERSION) return { error: 'ไฟล์สำรองนี้มาจากรุ่นที่หน้านี้อ่านไม่ได้' };
    if (!plain(file.data)) return { error: BROKEN + ' (ไม่มีส่วนข้อมูล)' };
    // The page never saves an empty backup, and restoring one would remove everything.
    if (!Object.keys(file.data).length) return { error: BROKEN + ' (ไม่มีข้อมูลอยู่ในไฟล์)' };
    for (const key of Object.keys(file.data)) {
      const shown = key.slice(0, 60);
      if (!key.startsWith(PREFIX)) return { error: BROKEN + ' (มีรายการที่ไม่ใช่ของเว็บนี้ ชื่อ ' + shown + ')' };
      let sound = typeof file.data[key] === 'string';
      if (sound) { try { JSON.parse(file.data[key]); } catch (e) { sound = false; } }
      if (!sound) return { error: BROKEN + ' (อ่านรายการ ' + shown + ' ไม่ได้)' };
    }
    return { data: file.data, exportedAt: file.exportedAt };
  };
  // What a set of stored strings holds, for the summary shown before a restore.
  const contents = (data) => {
    let scores = [];
    try { scores = cleanMocks(JSON.parse(data[PREFIX + 'mocks'])); } catch (e) { /* no score list */ }
    // the full test of mock.html: which skills it holds, and when it was last worked on
    let test = {};
    try { test = JSON.parse(data[PREFIX + 'mocktest']) || {}; } catch (e) { /* no full test */ }
    const past = Array.isArray(test.history) ? test.history : [], skills = plain(test.skills) ? test.skills : {};
    const names = ['listening', 'reading', 'writing', 'speaking'].filter((s) => plain(skills[s]) || past.some((h) => h && h.skill === s)).map((s) => s[0].toUpperCase() + s.slice(1));
    const times = Object.values(skills).filter(plain).flatMap((s) => [s.startedAt, s.handedAt]).concat(past.map((h) => h && h.at)).filter(Number.isFinite);
    return {
      lastTest: times.length ? Math.max(...times) : 0,
      test: names.length ? ' และข้อสอบเต็มชุด ' + names.join(', ') : '',
      text: 'ความคืบหน้า ' + Object.keys(data).filter((k) => k.startsWith(PREFIX + 'lesson.')).length + ' หน้า และคะแนนซ้อม ' + scores.length + ' รายการ',
      lastScore: scores.map((m) => m.date).sort().pop() || null,
    };
  };

  let pending = null; // the checked data of the chosen file, waiting for the confirm
  const closeConfirm = () => { pending = null; confirmBox.hidden = true; };
  const offer = (checked) => {
    if (checked.error) { say(backupMsg, checked.error + ' ' + UNCHANGED, 'bad'); return; }
    let current;
    try { current = ours(); } catch (e) { say(backupMsg, 'อ่านข้อมูลในเบราว์เซอร์ไม่ได้ จึงกู้ไม่ได้', 'bad'); return; }
    const inFile = contents(checked.data), here = contents(current);
    const saved = new Date(checked.exportedAt);
    const joins = !!window.Account && Account.state.status === 'in'; // account.js merges the file with the account
    const fileDay = typeof checked.exportedAt === 'string' && !Number.isNaN(saved.getTime()) ? isoDay(saved) : null;
    summary.textContent = '';
    summary.append(
      el('p', '', (fileDay ? 'ไฟล์สำรองวันที่ ' + thaiDay(fileDay) : 'ไฟล์สำรองนี้ไม่บอกวันที่') + ' มี' + inFile.text + inFile.test),
      el('p', '', 'ตอนนี้เบราว์เซอร์นี้มี' + here.text + here.test),
      el('p', '', joins ? 'ถ้ากู้ ข้อมูลในไฟล์จะรวมกับข้อมูลในบัญชี ของที่มีอยู่ไม่หาย' : 'ถ้ากู้ ข้อมูลตอนนี้จะถูกแทนที่ด้วยข้อมูลในไฟล์ทั้งหมด'),
      // a lesson page that is still open keeps its own copy of the progress and writes it back when it is left
      el('p', '', 'ถ้ามีหน้าบทเรียนเปิดค้างอยู่ในแท็บอื่น ให้ปิดแท็บบทเรียนนั้นก่อนกู้'),
    );
    // Scores and the full test have dates, so those are what can be seen to be newer than the file.
    const newer = !!fileDay && !!here.lastScore && here.lastScore > fileDay;
    const newerTest = !!here.lastTest && (!fileDay || here.lastTest > saved.getTime());
    warn.textContent = newer ? 'ระวัง ตอนนี้มีคะแนนซ้อมวันที่ ' + thaiDay(here.lastScore) + ' ซึ่งใหม่กว่าไฟล์สำรอง ถ้ากู้ คะแนนนั้นจะหาย' : '';
    if (newerTest) warn.textContent += (newer ? ' ' : 'ระวัง ') + 'ข้อสอบเต็มชุดที่ทำไว้ในเบราว์เซอร์นี้ใหม่กว่าไฟล์สำรอง ถ้ากู้ คำตอบและคะแนนชุดนั้นจะหาย';
    warn.hidden = joins || (!newer && !newerTest);
    pending = checked.data;
    say(backupMsg, '');
    confirmBox.hidden = false;
    confirmBox.focus();
  };
  // Replaces every ielts.* key with the keys of the file. If the browser refuses part way,
  // what was changed so far is put back.
  const restore = (data) => {
    let before;
    try { before = ours(); } catch (e) { return false; }
    const touched = [];
    try {
      Object.keys(data).forEach((key) => { localStorage.setItem(key, data[key]); touched.push(key); });
      Object.keys(before).forEach((key) => { if (!own(data, key)) { localStorage.removeItem(key); touched.push(key); } });
      return true;
    } catch (e) {
      touched.forEach((key) => {
        try { if (own(before, key)) localStorage.setItem(key, before[key]); else localStorage.removeItem(key); } catch (e2) { /* nothing more can be done */ }
      });
      return false;
    }
  };

  openBtn.addEventListener('click', () => fileIn.click());
  fileIn.addEventListener('change', () => {
    const file = fileIn.files && fileIn.files[0];
    fileIn.value = ''; // so the same file can be chosen again
    if (!file) return;
    closeConfirm();
    const reader = new FileReader();
    reader.onerror = () => say(backupMsg, 'อ่านไฟล์นี้ไม่ได้ ' + UNCHANGED, 'bad');
    reader.onload = () => offer(checkBackup(String(reader.result)));
    reader.readAsText(file);
  });
  $('backup-apply').addEventListener('click', () => {
    if (!pending) return;
    const data = pending;
    closeConfirm();
    if (restore(data)) {
      const signedIn = !!window.Account && Account.state.status === 'in';
      say(backupMsg, 'กู้ข้อมูลจากไฟล์แล้ว' + (signedIn ? ' และรวมกับข้อมูลในบัญชี' : ''), 'good');
      window.dispatchEvent(new CustomEvent('progress:restored'));
    }
    else say(backupMsg, 'กู้ข้อมูลไม่สำเร็จ เบราว์เซอร์ไม่ยอมให้เขียนข้อมูล ข้อมูลเดิมถูกใส่กลับแล้ว', 'bad');
    drawCourse();
    drawScores();
    openBtn.focus();
  });
  $('backup-cancel').addEventListener('click', () => {
    closeConfirm();
    say(backupMsg, 'ยกเลิกแล้ว ' + UNCHANGED);
    openBtn.focus();
  });

  // ---- a browser that keeps no data: one notice, and each tool says why it is off ----
  if (!canStore) {
    $('storage-note').hidden = false;
    form.querySelectorAll('input, button').forEach((control) => { control.disabled = true; });
    say(scoreMsg, 'บันทึกคะแนนไม่ได้ เพราะเบราว์เซอร์นี้ไม่ยอมให้เก็บข้อมูล', 'bad');
    saveBtn.disabled = true;
    openBtn.disabled = true;
    say(backupMsg, 'สำรองและกู้ข้อมูลไม่ได้ เพราะเบราว์เซอร์นี้ไม่ยอมให้เก็บข้อมูล', 'bad');
  }

  // A page restored from the back/forward cache (the browser's back button) still shows what it
  // showed when it was left; the lesson studied since then has changed the progress.
  // Coming back with the back button: draw the progress as it is now, and put the focus back on the same row.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    const marks = ['data-lesson-id', 'data-drill-id', 'data-practice', 'data-stage'];
    const was = document.activeElement && document.activeElement.closest && document.activeElement.closest(marks.map((m) => '[' + m + ']').join());
    const mark = was && marks.find((m) => was.hasAttribute(m));
    const key = mark && '[' + mark + '="' + was.getAttribute(mark) + '"]';
    const focusedTag = document.activeElement && document.activeElement.tagName;
    drawCourse({ keep: true });
    drawScores();
    if (!key) return;
    const row = stagesBox.querySelector(key);
    const target = row && (row.matches('details') ? row.querySelector('summary') : focusedTag === 'INPUT' ? row.querySelector('input') || row : row.matches('a, input') ? row : row.querySelector('a, input'));
    if (target) target.focus({ preventScroll: true });
  });

  // account.js took over progress made on another device, or someone signed in or out
  window.addEventListener('account:applied', () => { drawCourse({ keep: true }); drawScores(); });

  drawCourse();
  drawScores();
})();
