// Writing and speaking tasks. The page writes the parts that are the lesson's own (the prompt or the
// cue card or the questions, the checklist, the model answer); this file builds the rest: the box to
// type in, the word count, the timers, the recorder, and what shows after sending or speaking.
//   <div class="task write" data-task="t1" data-min-words="150" data-minutes="20">
//     .prompt (may hold a <table class="chart">), ul.checklist, .model
//   <div class="task speak" data-task="p2" data-prep="60" data-talk="120" data-model-rec="r2">
//     .cue (prepare, then one talk time) or ol.prompts (no preparation; each li its own talk time,
//     data-talk on the li or on the task), ul.checklist, .model
// What is kept goes through app.js (window.IELTS.task / saveTask), in the lesson's own record:
//   write { text, sent, checks, at, left? }   speak { notes, done, checks, at }   (checks: ticked item
//   indexes; left: seconds left on a countdown that was started)
// Recordings of the learner's voice are never kept: they play until the page is closed, and can be
// downloaded. No network calls. Runs after app.js and chart.js, before flow.js: a task that was sent
// or done is marked .is-done before flow.js asks whether its screen is answered.
(function () {
  const all = [...document.querySelectorAll('.task[data-task]')];
  if (!all.length) return;
  const IELTS = window.IELTS;
  const load = (id) => (IELTS.task ? IELTS.task(id) : null); // a page without a lesson record keeps nothing
  const keep = (id, rec) => !IELTS.saveTask || IELTS.saveTask(id, rec); // false when the browser stored nothing
  const lesson = (document.querySelector('[data-lesson]') || { dataset: {} }).dataset.lesson || 'lesson';
  const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const spoken = (sec) => {
    const s = Math.round(sec);
    return s < 60 ? s + ' วินาที' : Math.floor(s / 60) + ' นาที' + (s % 60 ? ' ' + (s % 60) + ' วินาที' : '');
  };
  const words = (s) => (String(s).match(/\S+/g) || []).length; // as the exam counts: anything between spaces
  const num = (v, fallback) => { const n = parseFloat(v); return Number.isFinite(n) && n >= 0 ? n : fallback; };
  const stamp = () => new Date().toISOString();
  // Tells flow.js a task was sent or done: a speaking task can end without a click, when its time runs out.
  const tell = (id) => window.dispatchEvent(new CustomEvent('lesson:task', { detail: id }));
  // The screen a task is on, by the id flow.js knows it by (read late: flow.js names unnamed screens).
  const screenOf = (task) => { const sc = task.closest('.screen'); return sc ? sc.dataset.screen : null; };
  const kindLine = (task, text) => { const sc = task.closest('.screen'); const k = sc && sc.querySelector('.kind'); if (k) k.textContent = text; };

  // Saves a record at most once a second while the learner types, and on leaving or hiding the page (an
  // iPad may drop a hidden tab without another word) only when something typed is not saved yet, or
  // moving() says something changes by itself. (After Start over app.js saves nothing at all.)
  const saver = (write, moving = () => false) => {
    let dirty = false, last = 0, later = 0;
    const now = () => { clearTimeout(later); later = 0; dirty = false; last = Date.now(); write(); };
    const soon = () => {
      dirty = true;
      if (later) return;
      const wait = last + 1000 - Date.now();
      if (wait <= 0) now(); else later = setTimeout(now, wait);
    };
    const flush = () => { if (dirty || moving()) now(); };
    addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    return { now, soon, waiting: () => dirty };
  };

  const items = (list) => [...list.children].filter((li) => li.tagName === 'LI');

  // The checklist: each item becomes a tick box with the item as its label. read() gives the ticked
  // indexes, show() sets the ticks from a stored record.
  const checklist = (list, saved, changed) => {
    const boxes = !list ? [] : items(list).map((li) => {
      const label = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.autocomplete = 'off'; // as on the box to write in: the browser puts no old tick back
      // the words stay together in one element: the label is a row, and would make a column of each part
      const line = document.createElement('span');
      line.append(...li.childNodes);
      label.append(box, line);
      li.append(label);
      box.addEventListener('change', changed);
      return box;
    });
    const show = (ticked) => boxes.forEach((b, i) => { b.checked = Array.isArray(ticked) && ticked.includes(i); });
    show(saved);
    return { read: () => boxes.map((b, i) => (b.checked ? i : -1)).filter((i) => i >= 0), show };
  };
  // Another copy of the lesson stored something newer, and this page stays because it holds a recording
  // or work that is not saved (app.js, stale). A save writes the whole task, so the fields take up what
  // is stored now; a task with typing not saved yet keeps its own.
  const refill = (id, store, unsaved, show) => window.addEventListener('lesson:record', () => {
    if (!store.waiting() && unsaved.hidden) show(load(id) || {});
  });
  const string = (v) => (typeof v === 'string' ? v : '');
  const put = (box, v) => { if (box.value !== v) box.value = v; }; // writing the same words again would move the cursor

  // The model answer stays hidden until its button is pressed, and says how many words it has
  // (labels of its blocks, .blk, are not counted).
  const modelPart = (model, btn) => {
    if (!model) { btn.hidden = true; return; }
    const copy = model.cloneNode(true);
    copy.querySelectorAll('.blk').forEach((n) => n.remove());
    copy.querySelectorAll('p, li').forEach((n) => n.append(' '));
    const count = document.createElement('p');
    count.className = 'model-count';
    count.textContent = 'ตัวอย่างนี้ ' + words(copy.textContent) + ' คำ';
    model.append(count);
    model.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => {
      model.hidden = !model.hidden;
      btn.textContent = model.hidden ? 'ดูตัวอย่างคำตอบ' : 'ซ่อนตัวอย่างคำตอบ';
      btn.setAttribute('aria-expanded', String(!model.hidden));
      if (model.hidden) model.querySelectorAll('audio').forEach((a) => a.pause());
    });
  };

  // The two columns of a task: the lesson's prompt (left on a wide screen) and the work (right).
  // Returns a finder for the elements of the work column.
  const columns = (task, brief, work) => {
    const b = document.createElement('div');
    b.className = 'task-brief';
    b.append(...brief.filter(Boolean));
    const w = document.createElement('div');
    w.className = 'task-work';
    w.innerHTML = work;
    task.prepend(b, w);
    return (sel) => w.querySelector(sel);
  };

  // ---- write ----
  const writeTask = (task) => {
    const id = task.dataset.task;
    const min = Math.round(num(task.dataset.minWords, 0));
    const minutes = num(task.dataset.minutes, 0);
    const prompt = task.querySelector('.prompt');
    const list = task.querySelector('.checklist');
    const model = task.querySelector('.model');
    const saved = load(id) || {};
    const text = string(saved.text);
    let sent = saved.sent === true;
    kindLine(task, 'งานเขียน' + (min ? ' · อย่างน้อย ' + min + ' คำ' : '') + (minutes ? ' · ' + spoken(minutes * 60) : ''));

    // autocomplete="off": on Back a browser writes the text it remembers of a page into the box, over the
    // newer one stored since, and the next letter typed would save it.
    const $ = columns(task, [prompt], `
      <p class="task-restored" hidden>เก็บงานที่พิมพ์ค้างไว้ให้แล้ว พิมพ์ต่อได้เลย</p>
      <textarea class="task-text" lang="en" autocomplete="off" spellcheck="false" autocorrect="off" aria-label="พิมพ์คำตอบ" placeholder="พิมพ์คำตอบที่นี่"></textarea>
      <div class="task-meta">
        <span>นับได้ <b class="task-count">0</b> คำ${min ? ' (ต้องอย่างน้อย ' + min + ')' : ''}</span>
        <span class="task-time">เวลา <b class="task-clock"></b></span>
        <button type="button" class="task-timer">เริ่มจับเวลา</button>
      </div>
      <p class="task-timeup" hidden></p>
      <p class="task-unsaved" hidden>เบราว์เซอร์นี้เก็บงานให้ไม่ได้ (ที่เก็บเต็มหรือถูกปิดไว้) คัดลอกงานไปเก็บที่อื่นก่อนปิดหน้านี้</p>
      <div class="task-actions"><button type="button" class="task-send main">ส่งงาน</button><p class="task-msg" aria-live="polite"></p></div>
      <div class="task-after" hidden>
        <h3>ตรวจงานของตัวเอง ติ๊กข้อที่ทำแล้ว</h3>
        <div class="task-actions">
          <button type="button" class="model-toggle">ดูตัวอย่างคำตอบ</button>
          <button type="button" class="ai-copy">คัดลอกไปให้ AI ตรวจ</button>
        </div>
        <p class="ai-msg" aria-live="polite"></p>
        <textarea class="ai-text" readonly hidden aria-label="ข้อความที่จะวางในแชต AI"></textarea>
      </div>`);
    const box = $('.task-text'), count = $('.task-count'), msg = $('.task-msg'), send = $('.task-send');
    const after = $('.task-after');
    if (list) after.querySelector('h3').after(list);
    if (model) after.append(model);
    modelPart(model, $('.model-toggle'));

    const full = minutes * 60;
    let clock = null, left = Number.isFinite(saved.left) && saved.left >= 0 && saved.left < full && !sent ? saved.left : full;
    const unsaved = $('.task-unsaved');
    const store = saver(() => {
      const now = clock ? clock.left() : left;
      unsaved.hidden = keep(id, { text: box.value, sent, checks: ticks.read(), at: stamp(), ...(now < full ? { left: now } : {}) });
    }, () => clock && box.value); // the time left runs on without a key pressed
    const ticks = checklist(list, saved.checks, store.now);
    box.value = text;
    const recount = () => { count.textContent = words(box.value); };
    recount();
    $('.task-restored').hidden = !text || sent;

    // The countdown starts with its button; it pauses with it, on sending, and when the screen changes.
    // A press within 600 ms of the last is the second half of a double click: it would undo the first.
    const clockEl = $('.task-clock'), timerBtn = $('.task-timer'), timeUp = $('.task-timeup');
    // The time left is kept with the text, so a tab the browser let go comes back where it was, paused.
    let pressed = 0;
    clockEl.textContent = fmt(left);
    if (left < full) timerBtn.textContent = 'จับเวลาต่อ';
    timeUp.textContent = 'หมดเวลา ' + spoken(full) + 'แล้ว เขียนต่อได้ แต่ในห้องสอบต้องจบตรงนี้';
    if (!minutes) { $('.task-time').hidden = true; timerBtn.hidden = true; }
    const runOut = () => { timerBtn.hidden = true; timeUp.hidden = false; };
    if (minutes && !left) runOut();
    const pause = () => {
      if (!clock) return;
      left = clock.left();
      clock.stop();
      clock = null;
      timerBtn.textContent = 'จับเวลาต่อ';
      if (box.value) store.now(); // an empty box leaves no record behind
    };
    timerBtn.addEventListener('click', () => {
      if (Date.now() - pressed < 600) return;
      pressed = Date.now();
      if (clock) { pause(); return; }
      timerBtn.textContent = 'หยุดจับเวลา';
      clock = IELTS.timer(clockEl, left, () => { clock = null; left = 0; runOut(); if (box.value) store.now(); });
    });
    window.addEventListener('lesson:screen', (e) => { if (e.detail !== screenOf(task)) pause(); });

    // Sending under the minimum asks first; the text stays editable after sending, and is kept.
    const showSent = () => {
      send.textContent = 'ส่งแล้ว';
      send.disabled = true;
      msg.textContent = unsaved.hidden ? 'ส่งแล้ว แก้งานต่อได้ งานที่แก้เก็บให้เอง' : 'ส่งแล้ว';
      after.hidden = false;
      task.classList.add('is-done');
    };
    let asked = false, askedAt = 0;
    box.addEventListener('input', () => {
      recount();
      asked = false;
      if (!sent) msg.textContent = '';
      store.soon();
    });
    send.addEventListener('click', () => {
      if (sent || (asked && Date.now() - askedAt < 600)) return; // the second press of a double click would pass the question unread
      const n = words(box.value);
      if (n < min && !asked) {
        asked = true; askedAt = Date.now();
        msg.textContent = 'ยังไม่ถึง ' + min + ' คำ (มี ' + n + ' คำ) กดส่งอีกครั้งถ้าจะส่งเลย';
        return;
      }
      sent = true;
      store.now();
      pause();
      $('.task-restored').hidden = true;
      showSent();
      tell(id);
    });
    if (sent) showSent();
    refill(id, store, unsaved, (rec) => {
      put(box, string(rec.text));
      recount();
      ticks.show(rec.checks);
      if (rec.sent === true && !sent) { sent = true; pause(); showSent(); }
    });

    // Copy for AI (decision 6 of the plan): the instructions, the prompt with its table, and the text,
    // to paste into the learner's own AI chat. The site sends nothing anywhere itself.
    const BREAK = '\uE000';
    const promptText = () => {
      if (!prompt) return '';
      const copy = prompt.cloneNode(true);
      copy.querySelectorAll('.chart-box, summary').forEach((n) => n.remove());
      copy.querySelectorAll('table').forEach((t) => t.replaceWith(BREAK + [...t.rows]
        .map((r) => [...r.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')).join(BREAK) + BREAK));
      copy.querySelectorAll('p, li, h3, h4').forEach((n) => n.append(BREAK));
      return copy.textContent.split(BREAK).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
    };
    const forAI = () => 'ช่วยตรวจงานเขียน IELTS Academic Writing ชิ้นนี้ ชี้ข้อผิดไวยากรณ์ทีละจุด บอกจุดที่ประโยคหรือย่อหน้าต่อกันไม่ลื่นหรือใช้คำเชื่อมผิด ชี้คำที่ใช้ผิดหรือซ้ำบ่อยพร้อมคำที่ตรงกว่า และบอกว่าตอบโจทย์ครบไหม อย่าเขียนใหม่ให้ทั้งชิ้น'
      + ' อธิบายเป็นภาษาไทยสั้น ๆ ถ้าเป็นงานเต็ม Task ให้บอกคะแนนโดยประมาณตามเกณฑ์ 4 ข้อด้วย'
      + '\n\nโจทย์:\n' + promptText() + '\n\nงานของฉัน (' + words(box.value) + ' คำ):\n' + box.value;
    const aiMsg = $('.ai-msg'), aiText = $('.ai-text');
    $('.ai-copy').addEventListener('click', async () => {
      const all = forAI();
      aiText.hidden = true;
      try {
        await navigator.clipboard.writeText(all);
        aiMsg.textContent = 'คัดลอกแล้ว ไปวางในแชต AI ได้เลย';
      } catch (e) {
        // no clipboard, or the browser refused: show the text selected, to copy by hand
        aiText.value = all;
        aiText.hidden = false;
        aiText.focus();
        aiText.select();
        aiText.setSelectionRange(0, aiText.value.length); // Safari on the iPad ignores select() on a readonly box
        aiMsg.textContent = 'คัดลอกเองไม่ได้ เลือกข้อความด้านล่างไว้ให้แล้ว กด Ctrl+C หรือกดค้างแล้วเลือกคัดลอก';
      }
    });
  };

  // ---- speak ----
  // Asks for the microphone; null when there is none, the learner refuses, or the browser cannot record.
  const microphone = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') return null;
    try { return await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { return null; }
  };
  const release = (stream) => { if (stream) stream.getTracks().forEach((t) => t.stop()); };
  // Every browser on the iPad is WebKit, and names Apple as its vendor. Its recorder ends without
  // handing over what it holds when the microphone is taken away, so there it hands over every second.
  // Elsewhere it hands over once, at the end: Edge writes no length into a recording made in pieces.
  const PIECES = /Apple/.test(navigator.vendor) ? 1000 : undefined;
  // Speaking touches nothing, and an iPad turns its screen off after two minutes: the cue card would go
  // dark mid-talk, and the microphone may go with it. Where the browser can, the screen is kept on.
  const screenOn = () => {
    let lock = null; // a promise of the lock, while one is wanted
    const off = () => { const held = lock; lock = null; if (held) held.then((l) => l && l.release()).catch(() => {}); };
    const on = () => {
      off();
      if (navigator.wakeLock) lock = (async () => navigator.wakeLock.request('screen'))().catch(() => null);
    };
    // the system drops the lock when the page is hidden
    document.addEventListener('visibilitychange', () => { if (lock && !document.hidden) on(); });
    return { on, off };
  };

  const speakTask = (task) => {
    const id = task.dataset.task;
    const cue = task.querySelector('.cue');
    const list = task.querySelector('ol.prompts');
    const prompts = list ? items(list) : [];
    const checks = task.querySelector('.checklist');
    const model = task.querySelector('.model');
    // a cue card: one talk time after the preparation; a list: one talk time per prompt, no preparation
    const talkAll = num(task.dataset.talk, list ? 30 : 120);
    const times = list ? prompts.map((li) => num(li.dataset.talk, talkAll)) : [talkAll];
    const total = times.reduce((a, b) => a + b, 0);
    const prep = list ? 0 : num(task.dataset.prep, 0);
    const saved = load(id) || {};
    let done = saved.done === true;
    kindLine(task, 'งานพูด' + (list ? ' · ' + prompts.length + ' คำถาม' : (prep ? ' · เตรียม ' + spoken(prep) : '') + ' · พูด ' + spoken(talkAll)));

    let notes = null, label = null;
    if (!list) {
      notes = document.createElement('textarea');
      notes.className = 'task-notes';
      notes.lang = 'en';
      notes.autocomplete = 'off';
      notes.spellcheck = false;
      notes.id = 'notes-' + id;
      label = document.createElement('label');
      label.className = 'notes-label';
      label.htmlFor = notes.id;
      label.textContent = 'จดโน้ตเป็นคำสั้น ๆ';
    }
    const $ = columns(task, [cue, list, label, notes], `
      <p class="task-nomic" hidden>เปิดไมค์ไม่ได้ ตัวจับเวลายังใช้ได้ ให้อัดเสียงด้วยแอปอัดเสียงในโทรศัพท์แทน แล้วฟังตรวจเอง</p>
      <p class="task-unsaved" hidden>เบราว์เซอร์นี้เก็บงานให้ไม่ได้ (ที่เก็บเต็มหรือถูกปิดไว้) โน้ตกับข้อที่ติ๊กจะหายเมื่อปิดหน้านี้</p>
      <div class="task-run">
        <p class="task-phase" aria-live="polite"></p>
        <p class="task-clock"></p>
        <p class="task-rec" hidden>กำลังอัดเสียง</p>
        <div class="task-actions">
          <button type="button" class="task-start main"></button>
          <button type="button" class="task-skip" hidden>พร้อมพูดแล้ว</button>
          <button type="button" class="task-next" hidden>ข้อต่อไป</button>
          <button type="button" class="task-stop" hidden>พูดเสร็จ</button>
        </div>
      </div>
      <div class="task-after" hidden>
        <div class="task-takes" hidden>
          <h3>ฟังเสียงตัวเอง</h3>
          <ol class="take-list"></ol>
          <p class="takes-note">เสียงไม่ถูกเก็บไว้ ฟังได้จนกว่าจะปิดหรือโหลดหน้านี้ใหม่ ถ้าอยากเก็บให้กดดาวน์โหลด</p>
        </div>
        <h3>ฟังแล้วติ๊กข้อที่ทำได้</h3>
        <div class="task-actions"><button type="button" class="model-toggle">ดูตัวอย่างคำตอบ</button></div>
      </div>`);
    const after = $('.task-after');
    if (checks) after.querySelector('.task-takes + h3').after(checks);
    if (model) after.append(model);
    modelPart(model, $('.model-toggle'));
    // a model read aloud, from the lesson's recordings (listen.js), when the task names one
    const heard = ((window.LISTEN || {}).recordings || {})[task.dataset.modelRec];
    if (model && heard) {
      const row = document.createElement('p');
      row.className = 'model-audio';
      const audio = document.createElement('audio');
      audio.controls = true;
      audio.preload = 'metadata'; // the player shows how long it is
      audio.setAttribute('src', heard.src);
      row.append('ฟังตัวอย่างคำตอบ', audio);
      model.prepend(row);
    }

    const unsaved = $('.task-unsaved');
    const store = saver(() => { unsaved.hidden = keep(id, { notes: notes ? notes.value : '', done, checks: ticks.read(), at: stamp() }); });
    const ticks = checklist(checks, saved.checks, store.now);
    if (notes) {
      notes.value = string(saved.notes);
      notes.addEventListener('input', store.soon);
    }

    const phaseEl = $('.task-phase'), clockEl = $('.task-clock'), recEl = $('.task-rec'), nomicEl = $('.task-nomic');
    const startBtn = $('.task-start'), skipBtn = $('.task-skip'), nextBtn = $('.task-next'), stopBtn = $('.task-stop');
    const takeList = $('.take-list');
    // phase: idle, wait (for the microphone), prep, talk. "run" counts the start presses: an answer
    // about the microphone that comes after the learner has left the screen is let go.
    let phase = 'idle', run = 0, clock = null, stream = null, take = null, step = 0, talkFrom = 0, takes = 0;
    // Each button takes the place of the one just pressed, or of the one there when a time runs out, so
    // a press within 600 ms of that change was meant for the button before: it is ignored.
    let switched = 0;
    const fresh = () => Date.now() - switched < 600;
    const stopClock = () => { if (clock) clock.stop(); clock = null; };
    const mark = (i) => prompts.forEach((li, k) => { if (k === i) li.setAttribute('aria-current', 'true'); else li.removeAttribute('aria-current'); });
    const show = (...shown) => {
      switched = Date.now();
      [startBtn, skipBtn, nextBtn, stopBtn].forEach((b) => { b.hidden = !shown.includes(b); });
    };
    // The model read aloud and the learner's earlier takes, which must not play while they talk.
    const hush = () => task.querySelectorAll('audio').forEach((a) => a.pause());
    const light = screenOn();
    const idle = () => {
      phase = 'idle';
      task.classList.remove('is-live');
      light.off();
      stopClock();
      mark(-1);
      show(startBtn);
      recEl.hidden = true;
      startBtn.disabled = false;
      startBtn.textContent = done || takes ? 'พูดใหม่อีกรอบ' : list ? 'เริ่ม' : prep ? 'เริ่มเตรียม ' + spoken(prep) : 'เริ่ม';
      clockEl.textContent = fmt(prep || times[0]);
      phaseEl.textContent = list ? 'กดเริ่ม แล้วตอบทีละข้อ' + (times.every((t) => t === times[0]) ? ' ข้อละ ' + spoken(times[0]) : '')
        : prep ? 'กดเริ่มเตรียม แล้วมีเวลา ' + spoken(prep) + ' จดโน้ตเป็นคำสั้น ๆ' : 'กดเริ่ม แล้วพูดได้ ' + spoken(talkAll);
    };

    // One recording for the whole talk, whatever the recorder records (Safari: mp4, others: webm or ogg).
    const record = () => {
      let rec;
      try { rec = new MediaRecorder(stream); rec.start(PIECES); } catch (e) { release(stream); stream = null; return; }
      take = { rec, stream, chunks: [], secs: 0, drop: false };
      const t = take;
      const heard = (on) => { recEl.textContent = on ? 'กำลังอัดเสียง' : 'ไมค์ถูกพักไว้ ช่วงนี้เสียงไม่ถูกอัด'; };
      heard(t.stream.getAudioTracks().every((track) => !track.muted)); // it may be away since the preparation
      // iPadOS may take the microphone in the middle of a talk (Siri, a call): the recorder fails, or
      // its track ends, or it stops by itself. The talk then ends as with พูดเสร็จ, keeping what was said.
      // As the talk begins there is nothing to keep: it goes on without the microphone.
      const lost = () => {
        if (take !== t || phase !== 'talk') return;
        if (Date.now() - talkFrom >= 1000) { finish(false); return; }
        t.drop = true;
        take = stream = null;
        release(t.stream); // which also stops a recorder that is still going
        recEl.hidden = true;
        nomicEl.hidden = false;
        phaseEl.textContent += ' (ไม่ได้อัดเสียง)';
      };
      rec.addEventListener('error', lost);
      t.stream.getAudioTracks().forEach((track) => {
        track.addEventListener('ended', lost);
        // the system holds the microphone for a moment, and gives it back
        track.addEventListener('mute', () => { if (take === t) heard(false); });
        track.addEventListener('unmute', () => { if (take === t) heard(true); });
      });
      rec.addEventListener('dataavailable', (e) => { if (e.data && e.data.size) t.chunks.push(e.data); });
      rec.addEventListener('stop', () => {
        lost(); // a recorder that stopped by itself: the talk ends first, so the take has its length
        release(t.stream);
        if (t.drop) return;
        if (!t.chunks.length) { // the microphone was taken before anything was handed over
          if (phase === 'idle') phaseEl.textContent = 'ไมค์ถูกตัด เสียงรอบนี้ไม่ถูกเก็บไว้ กดพูดใหม่อีกรอบได้';
          return;
        }
        const type = rec.mimeType || (t.chunks[0] && t.chunks[0].type) || '';
        const url = URL.createObjectURL(new Blob(t.chunks, type ? { type } : {})); // kept until the page is closed
        const n = ++takes;
        const li = document.createElement('li');
        li.className = 'take';
        li.innerHTML = '<span class="take-name"></span><audio controls preload="metadata"></audio><a class="take-save">ดาวน์โหลด</a>';
        li.querySelector('.take-name').textContent = 'รอบ ' + n + ' · ' + fmt(t.secs);
        li.querySelector('audio').src = url;
        const save = li.querySelector('.take-save');
        save.href = url;
        save.download = 'ielts-' + lesson + '-' + id + '-' + n + '.' + (/mp4/.test(type) ? 'mp4' : /ogg/.test(type) ? 'ogg' : 'webm');
        takeList.append(li);
        $('.task-takes').hidden = false;
      }, { once: true }); // WebKit may say "stop" twice
    };
    const showDone = () => { after.hidden = false; task.classList.add('is-done'); };
    // The talk ends at the end of its time (byTime), on 'พูดเสร็จ', or when the screen changes.
    // One that ends within its first second was no talk: nothing is kept, and the task stays as it was.
    const finish = (byTime) => {
      const secs = Math.min(total, (Date.now() - talkFrom) / 1000);
      if (secs < 1) {
        if (take) { take.drop = true; if (take.rec.state !== 'inactive') take.rec.stop(); take = null; }
        stream = null;
        idle();
        return;
      }
      const recorded = !!take;
      const left = clockEl.textContent; // the clock stays where the talk ended
      stopClock();
      if (take) { take.secs = secs; if (take.rec.state !== 'inactive') take.rec.stop(); take = null; }
      stream = null;
      done = true;
      store.now();
      idle();
      phaseEl.textContent = byTime ? (recorded ? 'ครบเวลา หยุดอัดให้แล้ว' : 'ครบเวลาแล้ว') : 'หยุดแล้ว พูดไป ' + fmt(secs);
      clockEl.textContent = left;
      showDone();
      tell(id);
    };
    // One talk time: the card's, or prompt i's. The last one ends the talk.
    const ask = (i) => {
      stopClock();
      switched = Date.now(); // ข้อต่อไป may hide, and พูดเสร็จ take its place
      step = i;
      mark(i); // a cue card has no prompts to mark
      nextBtn.hidden = !list || i >= times.length - 1;
      phaseEl.textContent = (list ? 'ข้อ ' + (i + 1) + ' จาก ' + times.length + ' · ตอบได้ ' + spoken(times[i]) : 'พูดได้เลย ' + spoken(talkAll))
        + (take ? '' : ' (ไม่ได้อัดเสียง)');
      clock = IELTS.timer(clockEl, times[i], () => { clock = null; if (i < times.length - 1) ask(i + 1); else finish(true); });
    };
    const talk = () => {
      phase = 'talk';
      hush(); // started during the preparation, it would be recorded
      if (stream) record();
      if (!take) nomicEl.hidden = false;
      show(stopBtn);
      recEl.hidden = !take;
      talkFrom = Date.now();
      ask(0);
    };
    const prepare = () => {
      phase = 'prep';
      show(skipBtn);
      phaseEl.textContent = 'เตรียม ' + spoken(prep) + ' จดโน้ตเป็นคำสั้น ๆ';
      clock = IELTS.timer(clockEl, prep, () => { clock = null; talk(); });
    };
    // The microphone is asked for on the start press, before any time runs, so the time to answer
    // the browser's question is not taken from the preparation or the talk.
    startBtn.addEventListener('click', async () => {
      if (phase !== 'idle' || fresh()) return;
      hush();
      const mine = ++run;
      phase = 'wait';
      task.classList.add('is-live'); // app.js does not load the page again under a talk
      light.on(); // asked for on the press itself, as the browser wants
      startBtn.disabled = true;
      phaseEl.textContent = 'รออนุญาตใช้ไมค์ ถ้ามีหน้าต่างถาม ให้กดอนุญาต';
      const got = await microphone();
      if (mine !== run) { release(got); return; } // the screen changed meanwhile
      stream = got;
      nomicEl.hidden = !!got;
      startBtn.disabled = false;
      if (prep) prepare(); else talk();
    });
    skipBtn.addEventListener('click', () => { if (phase === 'prep' && !fresh()) talk(); });
    nextBtn.addEventListener('click', () => { if (phase === 'talk' && step < times.length - 1 && !fresh()) ask(step + 1); });
    stopBtn.addEventListener('click', () => { if (phase === 'talk' && !fresh()) finish(false); });
    // Leaving the screen ends a talk (its recording is kept) and puts a preparation back to the start.
    window.addEventListener('lesson:screen', (e) => {
      if (e.detail === screenOf(task) || phase === 'idle') return;
      if (phase === 'talk') { finish(false); return; }
      run += 1;
      release(stream);
      stream = null;
      idle();
    });

    idle();
    switched = 0; // nothing was pressed before the page opened
    if (done) showDone();
    refill(id, store, unsaved, (rec) => {
      if (notes) put(notes, string(rec.notes));
      ticks.show(rec.checks);
      if (rec.done === true && !done) { done = true; showDone(); }
    });
  };

  all.forEach((task) => (task.classList.contains('speak') ? speakTask(task) : writeTask(task)));
})();
