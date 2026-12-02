// The home page: the course list drawn from course.js (the pretest, then four stages) with the
// state of each lesson, the one continue button, the log of scores from real test papers, and
// the backup file. No network calls: everything works when the files are opened straight from disk.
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
  const lessons = [];
  course.stages.forEach((stage) => stage.items.forEach((item) => { if (item.type === 'lesson') lessons.push({ item, stage }); }));
  const numberOf = (item) => Number(item.id);
  const pageOf = (item) => 'lessons/' + item.slug + '.html';
  // The step-by-step page stores its position as soon as it is opened. Only the current shape
  // counts as "opened": an older record (a bare number, or one keyed by position) is ignored.
  const opened = (id) => { const flow = read(PREFIX + 'flow.' + id); return plain(flow) && flow.v === 2 && typeof flow.screen === 'string'; };
  // kind: 'closed' (not released), 'new', 'doing' or 'done'
  const stateOf = (item) => {
    if (!item.released) return { kind: 'closed', text: 'ยังไม่เปิด' };
    const stored = progress.readLesson(item.id);
    if (!stored && !opened(item.id)) return { kind: 'new', text: 'ยังไม่เริ่ม' };
    const done = !!stored && stored.done === true;
    const right = stored ? Math.min(progress.rightCount(stored), item.questions) : 0;
    return { kind: done ? 'done' : 'doing', text: (done ? 'เรียนจบแล้ว' : 'กำลังเรียน') + ', แบบฝึกถูก ' + right + ' จาก ' + item.questions };
  };
  // The first released lesson that is not finished; the first released lesson when all are.
  const nextLesson = () => {
    const released = lessons.filter((l) => l.item.released);
    if (!released.length) return null;
    const next = released.find((l) => stateOf(l.item).kind !== 'done');
    return { ...(next || released[0]), allDone: !next };
  };
  const ticks = () => { const stored = read(PREFIX + 'practice'); return plain(stored) ? stored : {}; };
  // "บทที่ 1 ถึง 16 เสร็จ 4 จาก 20": the stage's lessons, then how many of its lessons and practice tasks are done
  const stageState = (stage, ticked) => {
    const inStage = stage.items.filter((i) => i.type === 'lesson');
    const first = inStage.length && numberOf(inStage[0]), last = inStage.length && numberOf(inStage[inStage.length - 1]);
    const range = inStage.length ? 'บทที่ ' + first + (last === first ? '' : ' ถึง ' + last) + ' ' : '';
    if (inStage.length && !inStage.some((i) => i.released)) return range + 'ยังไม่เปิด';
    const done = stage.items.filter((i) => (i.type === 'lesson' ? stateOf(i).kind === 'done' : ticked[i.id] === true)).length;
    return range + 'เสร็จ ' + done + ' จาก ' + stage.items.length;
  };

  const lessonRow = (item) => {
    const li = el('li', item.released ? '' : 'soon');
    li.dataset.lessonId = item.id;
    const row = el(item.released ? 'a' : 'div', 'row');
    if (item.released) row.setAttribute('href', pageOf(item));
    const state = el('span', 'state', stateOf(item).text);
    state.dataset.lessonState = item.id;
    const title = el('span', 'title');
    // a draft: the page is written, the clip still has the trial voice
    if (item.draft) title.append(el('span', 'tag', 'ร่าง'), ' ');
    title.append(item.title);
    if (item.kind) title.append(' ', el('span', 'kind', item.kind)); // Grammar, Reading, ...
    row.append(el('span', 'no', numberOf(item)), title, state);
    if (item.gain) row.append(el('span', 'gain', item.gain)); // what the learner can do after the lesson
    if (item.note) row.append(el('span', 'meta', item.note));
    li.append(row);
    return li;
  };
  // A practice task is ticked by the learner; the tick is kept in ielts.practice.
  // changed(ticks) runs once a tick is stored, so the stage it belongs to can count it.
  const practiceRow = (item, ticked, changed) => {
    const li = el('li', 'practice');
    const row = el('label', 'row');
    const box = el('input');
    box.type = 'checkbox';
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
    row.append(no, el('span', 'title', item.title), state);
    li.append(row);
    return li;
  };
  // The pretest, first on the path: a tick box like any practice task, and a link down to the
  // score log for its score. The link sits outside the label, so following it does not tick the box.
  const pretestRow = (item, ticked) => {
    const li = practiceRow(item, ticked);
    const gain = el('p', 'gain', item.gain ? item.gain + ' ' : '');
    const link = el('a', 'to-scores', 'ใส่คะแนนในตารางคะแนนซ้อม');
    link.setAttribute('href', '#scores');
    gain.append(link);
    li.append(gain);
    const list = el('ol', 'lessons pretest');
    list.append(li);
    return list;
  };

  function drawCourse() {
    const next = nextLesson();
    const ticked = ticks();
    if (next) {
      const no = numberOf(next.item), kind = stateOf(next.item).kind;
      const button = $('continue');
      button.setAttribute('href', pageOf(next.item));
      button.textContent = next.allDone ? 'ทบทวนบทที่ ' + no : kind === 'doing' ? 'เรียนต่อ บทที่ ' + no : 'เริ่มบทที่ ' + no;
      $('continue-where').textContent = next.allDone
        ? 'เรียนจบทุกบทที่เปิดแล้ว บทถัดไปยังไม่เปิด'
        : 'ถึงช่วงที่ ' + next.stage.n + ' บทที่ ' + no + ' ' + next.item.title;
    }
    // Drawn again after a restore: the stages the learner has open stay open.
    const openNow = [...stagesBox.querySelectorAll('details.stage[open]')].map((d) => d.dataset.stage);
    stagesBox.textContent = '';
    if (course.pretest) stagesBox.append(pretestRow(course.pretest, ticked));
    course.stages.forEach((stage) => {
      const group = el('details', 'stage');
      group.dataset.stage = stage.n;
      group.open = openNow.includes(String(stage.n)) || (!!next && next.stage === stage);
      const label = el('span', 'st-state', stageState(stage, ticked));
      // the spaces between the parts are for the text read aloud; the layout spaces them itself.
      // The name and the skills are one block, so on a narrow screen the skills wrap under the name.
      const name = el('span', 'st-head');
      name.append(el('span', 'st-name', 'ช่วงที่ ' + stage.n + ' ' + stage.title));
      if (stage.skills) name.append(' ', el('span', 'st-skills', '(' + stage.skills + ')'));
      const head = el('summary');
      head.append(name, ' ', label);
      if (stage.goal) head.append(' ', el('span', 'st-goal', 'เป้า: ' + stage.goal));
      const lessonList = el('ol', 'lessons');
      const taskList = el('ol', 'lessons tasks');
      const recount = (now) => { label.textContent = stageState(stage, now); };
      stage.items.forEach((item) => (item.type === 'lesson' ? lessonList.append(lessonRow(item)) : taskList.append(practiceRow(item, ticked, recount))));
      group.append(head, lessonList);
      if (taskList.children.length) group.append(el('p', 'tasks-head', 'ฝึกกับข้อสอบจริง'), taskList);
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
  const NOT_OURS = 'ไฟล์นี้ไม่ใช่ไฟล์สำรองของสมุดติว IELTS';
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
    return {
      text: 'ความคืบหน้า ' + Object.keys(data).filter((k) => k.startsWith(PREFIX + 'lesson.')).length + ' บท และคะแนนซ้อม ' + scores.length + ' รายการ',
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
    const fileDay = typeof checked.exportedAt === 'string' && !Number.isNaN(saved.getTime()) ? isoDay(saved) : null;
    summary.textContent = '';
    summary.append(
      el('p', '', (fileDay ? 'ไฟล์สำรองวันที่ ' + thaiDay(fileDay) : 'ไฟล์สำรองนี้ไม่บอกวันที่') + ' มี' + inFile.text),
      el('p', '', 'ตอนนี้เบราว์เซอร์นี้มี' + here.text),
      el('p', '', 'ถ้ากู้ ข้อมูลตอนนี้จะถูกแทนที่ด้วยข้อมูลในไฟล์ทั้งหมด'),
      // a lesson page that is still open keeps its own copy of the progress and writes it back when it is left
      el('p', '', 'ถ้ามีหน้าบทเรียนเปิดค้างอยู่ในแท็บอื่น ให้ปิดแท็บบทเรียนนั้นก่อนกู้'),
    );
    // The only dated thing in storage is a score, so that is what can be seen to be newer than the file.
    const newer = !!fileDay && !!here.lastScore && here.lastScore > fileDay;
    warn.textContent = newer ? 'ระวัง ตอนนี้มีคะแนนซ้อมวันที่ ' + thaiDay(here.lastScore) + ' ซึ่งใหม่กว่าไฟล์สำรอง ถ้ากู้ คะแนนนั้นจะหาย' : '';
    warn.hidden = !newer;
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
    if (restore(data)) say(backupMsg, 'กู้ข้อมูลจากไฟล์แล้ว', 'good');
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

  drawCourse();
  drawScores();
})();
