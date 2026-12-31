// Shared behaviour for the home page and lesson pages. No network calls, except for a learner who is
// signed in (the last lines): everything works when the files are opened straight from disk.
(function () {
  const store = {
    // Missing, unreadable and a stored "null" all give the fallback.
    get(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
    },
    // False when the browser keeps nothing (storage full, or blocked): the page goes on without it.
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
    },
  };
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const lessonKey = (id) => 'ielts.lesson.' + id;
  // The stored progress of a lesson, or null when nothing usable is stored. Storage can hold
  // anything (an older version, a damaged value, a hand edit), so the shape is checked here.
  const readLesson = (id) => {
    const state = store.get(lessonKey(id), null);
    return plain(state) && plain(state.answers) ? state : null;
  };
  const rightCount = (state) => Object.values(state.answers).filter((a) => plain(a) && a.ok === true).length;
  const fmt = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  // A countdown of `seconds`, shown in `el` as m:ss. The time left is read from Date.now, so a tab in
  // the background or a busy phone never makes it run slow. `onEnd` runs once, at 0:00.
  const timer = (el, seconds, onEnd) => {
    const end = Date.now() + seconds * 1000;
    const left = () => Math.max(0, Math.ceil((end - Date.now()) / 1000));
    const stop = () => clearInterval(id);
    const tick = () => {
      const s = left();
      el.textContent = fmt(s);
      if (!s) { stop(); if (onEnd) onEnd(); }
    };
    const id = setInterval(tick, 250);
    tick();
    return { stop, left };
  };

  // ---- home: highlighter demo ----
  const demo = document.querySelector('.demo');
  if (demo) {
    demo.querySelectorAll('.legend button').forEach((btn) => {
      btn.addEventListener('click', () => {
        const on = btn.getAttribute('aria-pressed') === 'true';
        demo.querySelectorAll('.legend button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
        if (on) { demo.removeAttribute('data-only'); } else { btn.setAttribute('aria-pressed', 'true'); demo.dataset.only = btn.dataset.type; }
      });
    });
  }

  // ---- home: lesson progress ----
  // home.js draws the lesson list from course.js. It reads stored progress through the same
  // checks as a lesson page, so the two cannot disagree about what counts as started or right.
  // timer is here for the timed screens of the lessons (sets below, and the writing and speaking tasks).
  // touch: the page studied last, for the continue button (ielts.last). Called when something is done on
  // a page (an answer, a task, a clip section watched), not when it is only opened.
  const touch = (id) => store.set('ielts.last', { id, at: Date.now() });
  window.IELTS = { readLesson, rightCount, timer, touch };

  // ---- lesson: the clip player of the step-by-step view ----
  // The player is the same on every lesson, so a lesson page carries only a placeholder that
  // names its clip (data-clip), and the player is built here. This must run before the code
  // below, and flow.js, look for the video.
  const PLAYER = `
      <div class="frame">
        <video preload="metadata" playsinline></video>
        <button type="button" class="bigplay" aria-label="เล่นคลิปช่วงนี้"></button>
      </div>
      <p class="caption">กดเล่น แล้วบทพูดจะขึ้นตรงนี้</p>
      <div class="controls">
      <div class="segbar">
        <button type="button" class="pp">เล่น</button>
        <div class="seek" role="slider" tabindex="0" aria-label="ตำแหน่งในคลิปช่วงนี้" aria-valuemin="0" aria-valuemax="60" aria-valuenow="0"><span></span></div>
        <span class="segtime">0:00 / 0:00</span>
        <button type="button" class="again">ดูซ้ำ</button>
      </div>
      <div class="tools">
        <div class="speed" role="group" aria-label="ความเร็ว">
          <span>ความเร็ว</span>
          <button type="button" data-rate="0.75" aria-pressed="false">0.75</button>
          <button type="button" data-rate="1" aria-pressed="true">1</button>
          <button type="button" data-rate="1.25" aria-pressed="false">1.25</button>
          <button type="button" data-rate="1.5" aria-pressed="false">1.5</button>
        </div>
        <label><input type="checkbox" class="caption-toggle" autocomplete="off" checked> แสดงบทพูด</label>
      </div>
      </div>
    `;
  document.querySelectorAll('.player[data-clip]').forEach((box) => {
    box.innerHTML = PLAYER;
    box.querySelector('video').setAttribute('src', box.dataset.clip);
  });

  // ---- lesson: clip, captions, transcript ----
  const video = document.querySelector('.player video');
  if (video) {
    const cues = window.CLIP_CUES || [];
    const caption = document.querySelector('.player .caption');
    const toggle = document.querySelector('.player .caption-toggle');
    const list = document.querySelector('.transcript ol'); // only the full-page view has the transcript
    const buttons = [];
    if (list) cues.forEach((cue) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      const t = document.createElement('time'); t.textContent = fmt(cue.start);
      const s = document.createElement('span'); s.textContent = cue.text;
      if (cue.lang === 'en') { s.className = 'en'; s.lang = 'en'; }
      b.append(t, s);
      b.addEventListener('click', () => { video.currentTime = cue.start + 0.01; video.play(); });
      li.append(b); list.append(li); buttons.push(b);
    });
    // The caption shows the sentence being spoken and lights each word as it is said.
    let current = -1;
    let pieces = [];
    const showCue = (i) => {
      const cue = cues[i];
      caption.textContent = '';
      caption.lang = cue.lang === 'en' ? 'en' : 'th';
      caption.classList.toggle('en', cue.lang === 'en');
      pieces = (cue.parts || [[cue.start, cue.text]]).map(([at, text]) => {
        const s = document.createElement('span');
        s.textContent = text;
        caption.append(s);
        return { at, el: s };
      });
    };
    const sync = () => {
      const t = video.currentTime;
      let i = -1;
      // A caption stays a little after its sentence, but never over the start of the next one.
      cues.forEach((cue, k) => { if (t >= cue.start - 0.05 && t <= cue.end + 0.4) i = k; });
      if (i !== current) {
        if (current >= 0 && buttons[current]) buttons[current].removeAttribute('aria-current');
        current = i;
        if (i >= 0) { if (buttons[i]) buttons[i].setAttribute('aria-current', 'true'); showCue(i); }
      }
      let last = -1;
      pieces.forEach((p, k) => { const said = t >= p.at - 0.03; p.el.classList.toggle('said', said); if (said) last = k; });
      pieces.forEach((p, k) => p.el.classList.toggle('now', k === last && current >= 0));
    };
    let raf = 0;
    const loop = () => { sync(); raf = requestAnimationFrame(loop); };
    video.addEventListener('play', () => { cancelAnimationFrame(raf); loop(); });
    video.addEventListener('pause', () => { cancelAnimationFrame(raf); sync(); });
    video.addEventListener('ended', () => cancelAnimationFrame(raf));
    video.addEventListener('timeupdate', sync);
    video.addEventListener('seeked', sync);
    // Viewing preferences are remembered in this browser: speed, and whether the spoken text shows.
    const kept = store.get('ielts.player', null);
    const prefs = plain(kept) ? kept : {};
    const speedButtons = [...document.querySelectorAll('.player .speed button')];
    const setRate = (rate) => {
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
      speedButtons.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.rate === rate)));
    };
    if (speedButtons.some((b) => +b.dataset.rate === prefs.rate)) setRate(prefs.rate);
    speedButtons.forEach((btn) => btn.addEventListener('click', () => {
      prefs.rate = +btn.dataset.rate;
      setRate(prefs.rate);
      store.set('ielts.player', prefs);
    }));
    toggle.checked = prefs.captions !== false;
    caption.hidden = !toggle.checked;
    toggle.addEventListener('change', () => {
      caption.hidden = !toggle.checked;
      prefs.captions = toggle.checked;
      store.set('ielts.player', prefs);
    });

    // The one-page view plays the whole clip, so it remembers a single position.
    // (The step-by-step view keeps a position per section in flow.js.)
    if (!document.querySelector('.flow')) {
      const posKey = 'ielts.clip.' + (video.getAttribute('src') || '').split('/').pop();
      const left = store.get(posKey, 0);
      const restore = () => { if (left > 3 && left < video.duration - 5) video.currentTime = Math.max(0, left - 2); };
      if (video.readyState >= 1) restore(); else video.addEventListener('loadedmetadata', restore, { once: true });
      let played = false, lastKeep = 0;
      const keep = (now) => {
        if (!played) return;
        if (now || Date.now() - lastKeep > 1000) { lastKeep = Date.now(); store.set(posKey, +video.currentTime.toFixed(1)); }
      };
      video.addEventListener('play', () => { played = true; });
      video.addEventListener('timeupdate', () => keep(false));
      video.addEventListener('pause', () => keep(true));
      addEventListener('pagehide', () => keep(true));
    }
  }

  // ---- lesson: exercises ----
  const practice = document.querySelector('[data-lesson]');
  if (practice) {
    const key = lessonKey(practice.dataset.lesson);
    const stored = () => readLesson(practice.dataset.lesson) || { answers: {}, done: false };
    let state = stored();
    // Pages may leave the answer buttons out; they are the same for every question of a kind.
    practice.querySelectorAll('.q .choices:empty').forEach((box) => {
      ['noun', 'verb', 'adjective', 'adverb'].forEach((v) => {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.v = v; b.textContent = v;
        box.append(b);
      });
    });
    practice.querySelectorAll('.q .actions:empty').forEach((box) => {
      [['check', 'ตรวจ'], ['reveal', 'ดูเฉลย']].forEach(([cls, label]) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = cls; b.textContent = label;
        box.append(b);
      });
    });
    const questions = [...practice.querySelectorAll('.q')];
    const scoreNum = practice.querySelector('.score .num');
    const doneBtn = practice.querySelector('.mark-done');
    const markText = doneBtn.textContent.trim(); // a lesson says เรียน, a practice page says ฝึก
    const missedBox = practice.querySelector('.missed'); // on pages whose last part sums up the practice
    // Start over sets this: from then on nothing is saved until the page loads again, so a save that
    // comes late (typing, leaving the page) cannot write the old answers back over the empty record.
    let resetting = false;
    const raw = () => { try { return localStorage.getItem(key); } catch (e) { return null; } };
    let known = raw(); // the record as this page last read or wrote it
    const save = () => { // false when it could not be stored
      if (resetting) return true;
      const ok = store.set(key, state);
      if (ok) { known = raw(); touch(practice.dataset.lesson); }
      return ok;
    };
    // A save writes the whole record this page read when it opened, so a copy of the page that is out
    // of date must not save: one brought back by Back or Forward (the browser kept it as it was), or one
    // open in another tab while this lesson is saved there or a backup is restored on the home page
    // (clear() names no key). Such a copy saves nothing more and reloads, to show what is stored. Back
    // to a page nothing was stored over leaves it as it was, with its countdown or its recording going.
    // The learner's voice lives only in the page, and so does work the browser refused to store: a page
    // that holds either (or is recording) stays, and reads the record again instead. Every save after
    // that changes one answer or task in it. (lesson:record tells tasks.js to show the newer tasks.)
    const stale = () => {
      if (practice.querySelector('.task .take, .task.is-live, .task-unsaved:not([hidden])')) {
        state = stored();
        known = raw();
        window.dispatchEvent(new CustomEvent('lesson:record'));
        return;
      }
      resetting = true;
      location.reload();
    };
    // flow.js keeps the place in the lesson in a record of its own: it asks stopped() before each save,
    // and calls stale() when another copy has moved on.
    window.IELTS.stopped = () => resetting;
    window.IELTS.stop = () => { resetting = true; };
    window.IELTS.stale = stale;
    // (a copy that Start over had stopped loads again too, or it would never save)
    addEventListener('pageshow', (e) => { if (e.persisted && (resetting || raw() !== known)) stale(); });
    addEventListener('storage', (e) => { if (e.key === key || e.key === null) stale(); });

    // One record per question, under its data-id: { v, ok, tries }. "tries" counts the answers
    // the learner submitted. A record without "ok" is a question that was tried, or opened again,
    // but not finished: it loads open. Answers stored before tries were counted have only { v, ok }.
    // A question of a set in exam mode keeps only what was picked or typed: { v }.
    const record = (id) => (plain(state.answers[id]) ? state.answers[id] : null);
    const finished = (id) => { const r = record(id); return !!r && typeof r.ok === 'boolean'; };
    const triesOf = (id) => { const r = record(id); return r && Number.isFinite(r.tries) && r.tries > 0 ? Math.floor(r.tries) : 0; };
    const put = (id, rec) => { state.answers[id] = rec; save(); refresh(); };
    // Typed answers are compared without regard to capital letters or extra spaces, on both sides.
    const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
    const reopen = new Map(); // question element -> puts the question back to unanswered on the page
    const inSet = new Map(); // question of a set -> { blank(), check() } for the set's one check button

    // ---- lesson: sets of questions ----
    // A set (.qset) is answered as in the exam: picks and typed words are only kept, and one button
    // checks them all (exam mode). After that the set shows every key and explanation, and its
    // transcript (review mode). The mode comes from what is stored, so a reload keeps it: a set is in
    // review mode once any of its questions has a verdict or a counted try. Trying a question again
    // keeps a count, so only Start over returns a set to exam mode.
    const sets = [...practice.querySelectorAll('.qset')];
    const turns = new Map(); // set -> what changes with its mode, each called with true for review
    const setMode = (set, review) => {
      set.dataset.mode = review ? 'review' : 'exam';
      turns.get(set).forEach((turn) => turn(review));
    };

    // A timed set (data-minutes) counts down once the learner starts it: with its button, or by
    // playing the set's recording. Running out only says so; the learner checks when ready.
    const countdown = (set) => {
      const row = document.createElement('div');
      row.className = 'set-timer';
      row.innerHTML = '<span>เวลา <b class="set-clock"></b></span><button type="button" class="timer-start">เริ่มจับเวลา</button>'
        + '<span class="set-timer-msg" hidden>หมดเวลา ถ้าเป็นห้องสอบต้องหยุดตรงนี้ ตอบต่อได้ แล้วกดตรวจเมื่อพร้อม</span>';
      set.prepend(row);
      const seconds = Math.max(0, parseFloat(set.dataset.minutes) || 0) * 60;
      const clock = row.querySelector('.set-clock');
      const startBtn = row.querySelector('.timer-start');
      clock.textContent = fmt(seconds);
      let running = null;
      const begin = () => {
        if (running || set.dataset.mode !== 'exam') return;
        startBtn.hidden = true;
        running = timer(clock, seconds, () => { row.querySelector('.set-timer-msg').hidden = false; });
      };
      startBtn.addEventListener('click', begin);
      turns.get(set).push((review) => { row.hidden = review; if (review && running) running.stop(); });
      return { begin };
    };

    // ---- lesson: the recording of a set, and its transcript ----
    // Built from window.LISTEN (written by video/listen.mjs) before the questions are, so that a
    // question's data-ref finds its evidence span in the transcript. Before the check the recording
    // only plays and pauses, as in the exam; after it the bar can be sought and every line of the
    // transcript plays from its start.
    const listen = (set, timed) => {
      const recording = ((window.LISTEN || {}).recordings || {})[set.dataset.rec];
      const box = document.createElement('div');
      box.className = 'listen';
      box.innerHTML = `
        <p class="listen-error" hidden>เปิดไฟล์เสียงไม่ได้ ลองโหลดหน้าใหม่ ถ้ายังไม่ได้ ข้ามชุดนี้ไปก่อนได้ คำถามยังตอบได้ตามปกติ</p>
        <div class="listen-bar">
          <button type="button" class="listen-play">เริ่มฟัง</button>
          <div class="listen-seek" role="slider" aria-label="ตำแหน่งในเสียง" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"><span></span></div>
          <span class="listen-time">0:00 / 0:00</span>
        </div>
        <p class="listen-note"></p>
        <audio preload="metadata"></audio>`;
      const timerRow = set.querySelector('.set-timer'); // the timer stays above the player
      if (timerRow) timerRow.after(box); else set.prepend(box);
      const audio = box.querySelector('audio');
      const bar = box.querySelector('.listen-bar');
      const play = box.querySelector('.listen-play');
      const seek = box.querySelector('.listen-seek');
      const time = box.querySelector('.listen-time');
      const note = box.querySelector('.listen-note');
      const fail = () => { box.querySelector('.listen-error').hidden = false; bar.hidden = true; note.hidden = true; };
      if (!recording) { fail(); return; }

      const script = document.createElement('div');
      script.className = 'listen-script';
      script.innerHTML = '<h3>บทพูด กดบรรทัดไหน เสียงเล่นจากตรงนั้น</h3><ol></ol>';
      const lines = recording.lines.map((line) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'line';
        const who = document.createElement('span');
        who.className = 'who'; who.textContent = line.name;
        const say = document.createElement('span');
        say.className = 'say en'; say.lang = 'en';
        say.innerHTML = line.html; // listen.mjs escapes the words; its only markup is the evidence spans
        b.append(who, say);
        b.addEventListener('click', () => { audio.currentTime = line.start; audio.play().catch(() => {}); });
        const li = document.createElement('li');
        li.append(b);
        script.querySelector('ol').append(li);
        return b;
      });
      set.querySelector('.set-body').append(script);

      let review = false;
      const length = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : +recording.duration || 0);
      const paint = () => {
        const t = audio.currentTime, len = length();
        seek.querySelector('span').style.width = (len ? Math.min(1, t / len) * 100 : 0).toFixed(2) + '%';
        time.textContent = fmt(t) + ' / ' + fmt(len);
        seek.setAttribute('aria-valuemax', Math.round(len));
        seek.setAttribute('aria-valuenow', Math.round(t));
        // the line being heard is the last one that has started
        let now = -1;
        if (t > 0) recording.lines.forEach((line, i) => { if (t >= line.start) now = i; });
        lines.forEach((b, i) => { if (i === now) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
        // In exam mode the recording is heard once: after its end the button waits for the check.
        const heard = !review && audio.ended;
        play.disabled = heard;
        play.textContent = heard ? 'ฟังจบแล้ว' : !audio.paused ? 'หยุดชั่วคราว' : t > 0 && !audio.ended ? 'เล่นต่อ' : review ? 'เล่น' : 'เริ่มฟัง';
      };
      let raf = 0;
      const follow = () => { paint(); if (!audio.paused) raf = requestAnimationFrame(follow); };
      audio.addEventListener('play', () => { cancelAnimationFrame(raf); follow(); if (timed) timed.begin(); });
      ['pause', 'ended', 'seeked', 'loadedmetadata'].forEach((type) => audio.addEventListener(type, paint));
      audio.addEventListener('error', fail);
      play.addEventListener('click', () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
      // Seeking is for review: in exam mode the recording is heard once, as in the test room.
      const seekTo = (t) => { if (review) audio.currentTime = Math.min(length(), Math.max(0, t)); };
      seek.addEventListener('click', (e) => {
        const r = seek.getBoundingClientRect();
        seekTo((e.clientX - r.left) / r.width * length());
      });
      seek.addEventListener('keydown', (e) => {
        if (!review || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
        e.preventDefault();
        seekTo(audio.currentTime + (e.key === 'ArrowRight' ? 5 : -5));
      });
      turns.get(set).push((isReview) => {
        review = isReview;
        script.hidden = !review;
        if (review) { seek.tabIndex = 0; seek.removeAttribute('aria-disabled'); } else { seek.removeAttribute('tabindex'); seek.setAttribute('aria-disabled', 'true'); }
        note.textContent = review ? 'ตรวจแล้ว ตอนนี้เลื่อนแถบเสียงได้ และกดบรรทัดในบทพูดเพื่อฟังซ้ำ'
          : 'ฟังรอบเดียวเหมือนสอบจริง หยุดพักได้ แต่ย้อนไม่ได้จนกว่าจะกดตรวจ';
        paint();
      });
      audio.setAttribute('src', recording.src);
    };

    // One button checks the whole set. A first press while answers are blank only says how many
    // (a choose-N question with fewer than N picks is blank); pressing again checks, blanks counted wrong.
    const checkAll = (set, main) => {
      const row = document.createElement('div');
      row.className = 'set-check';
      row.innerHTML = '<button type="button" class="check-all"></button><p class="set-msg" aria-live="polite"></p>';
      main.append(row);
      const btn = row.querySelector('.check-all');
      let asked = false, askedAt = 0;
      const ask = () => { asked = false; btn.textContent = 'ตรวจคำตอบทั้งชุด'; };
      ask();
      // any change to the answers asks again before checking with blanks
      set.addEventListener('input', ask);
      set.addEventListener('click', (e) => { if (e.target.closest('.choices button')) ask(); });
      btn.addEventListener('click', () => {
        // the second press of a double click would pass the warning unread
        if (asked && Date.now() - askedAt < 600) return;
        const qs = [...set.querySelectorAll('.q')];
        const blanks = qs.filter((q) => inSet.get(q).blank()).length;
        if (blanks && !asked) { asked = true; askedAt = Date.now(); btn.textContent = 'ยังว่าง ' + blanks + ' ข้อ กดอีกครั้งเพื่อตรวจ'; return; }
        qs.forEach((q) => { state.answers[q.dataset.id] = inSet.get(q).check(); });
        save();
        const audio = set.querySelector('audio');
        if (audio) audio.pause();
        setMode(set, true);
        refresh();
      });
      turns.get(set).push((review) => { btn.hidden = review; });
    };

    sets.forEach((set) => {
      turns.set(set, []);
      // The page's own content stays as written, in .set-main; the transcript goes beside it.
      const main = document.createElement('div');
      main.className = 'set-main';
      main.append(...set.childNodes);
      const body = document.createElement('div');
      body.className = 'set-body';
      body.append(main);
      set.append(body);
      const timed = set.dataset.minutes ? countdown(set) : null;
      if (set.dataset.rec) listen(set, timed);
      checkAll(set, main);
      setMode(set, [...set.querySelectorAll('.q')].some((q) => finished(q.dataset.id) || triesOf(q.dataset.id) > 0));
    });

    questions.forEach((q) => {
      const id = q.dataset.id, answer = q.dataset.answer;
      const why = q.querySelector('.why');
      const whyHtml = why.innerHTML; // the explanation as the page wrote it, before a verdict or a hint goes in
      const ref = q.dataset.ref && document.getElementById(q.dataset.ref);
      // In exam mode a question of a set keeps only what is picked or typed, and is checked with the set.
      const set = q.closest('.qset');
      const exam = () => !!set && set.dataset.mode === 'exam';
      // data-pick="N": N buttons together make one answer, its values sorted and joined by one space
      const need = Math.max(1, parseInt(q.dataset.pick, 10) || 1);
      const key = (answer || '').split(' ').filter(Boolean).sort();
      // The buttons of a set or of a choose-N question name a key as they print it: lettered ones
      // (every value one letter, a to z) by the letter in capitals, others (TRUE / FALSE / NOT GIVEN)
      // by their text. data-answer-label names it outright; other questions name it as the page wrote it.
      const buttons = [...q.querySelectorAll('.choices button')];
      const lettered = buttons.every((b) => /^[a-z]$/.test(b.dataset.v || ''));
      const nameOf = (v) => {
        if (lettered) return v.toUpperCase();
        const b = buttons.find((x) => x.dataset.v === v);
        return b ? b.textContent.replace(/\s+/g, ' ').trim() : v;
      };
      const named = need > 1 || (!!set && buttons.length > 0);
      const label = q.dataset.answerLabel || (named ? (need > 1 ? key : [answer]).map(nameOf).join(' และ ') : answer);
      const keep = (v) => { if (v) state.answers[id] = { v }; else delete state.answers[id]; save(); };
      // `picks` is a line under the verdict that a choose-N question gets when it is wrong;
      // `own` is the learner's word, named after the key when a set marks a gap wrong
      const explain = (ok, picks, own) => {
        why.innerHTML = whyHtml;
        const lead = document.createElement('b');
        lead.className = 'verdict';
        lead.textContent = ok ? 'ถูก ' : 'ยังไม่ถูก คำตอบคือ ' + label + (own ? ' · คุณตอบ ' + own : '') + ' ';
        if (picks) {
          const line = document.createElement('span');
          line.className = 'picks';
          line.textContent = picks;
          why.prepend(line);
        }
        why.prepend(lead);
        why.hidden = false;
        q.classList.toggle('is-right', ok);
        q.classList.toggle('is-wrong', !ok);
        if (ref) ref.classList.add('evidence');
      };
      const forget = () => {
        why.hidden = true;
        why.innerHTML = whyHtml;
        q.classList.remove('is-right', 'is-wrong');
        if (ref) ref.classList.remove('evidence');
      };
      if (q.querySelector('.choices')) {
        const btns = buttons;
        // Picks not yet checked, in the order they were made: one past N drops the oldest.
        let picks = [];
        const press = () => btns.forEach((b) => b.setAttribute('aria-pressed', String(picks.includes(b.dataset.v))));
        const picked = () => picks.slice().sort().join(' ');
        const settle = (value) => {
          if (need > 1) return settleMany(value ? String(value).split(' ') : []);
          const ok = value === answer;
          btns.forEach((b) => {
            b.disabled = true;
            b.removeAttribute('aria-pressed');
            if (b.dataset.v === answer) b.classList.add('correct');
            if (b.dataset.v === value) b.classList.add('chosen', ok ? 'right' : 'wrong');
          });
          explain(ok);
          return ok;
        };
        // Each picked letter is marked right or wrong, and a right one not picked is shown as missed.
        const settleMany = (chosen) => {
          const ok = chosen.slice().sort().join(' ') === key.join(' ');
          btns.forEach((b) => {
            const v = b.dataset.v, right = key.includes(v);
            b.disabled = true;
            b.removeAttribute('aria-pressed');
            if (right) b.classList.add('correct');
            if (chosen.includes(v)) b.classList.add('chosen', right ? 'right' : 'wrong');
            else if (right) b.classList.add('missing');
          });
          const said = chosen.filter((v) => btns.some((b) => b.dataset.v === v)).sort();
          const missed = key.filter((v) => !said.includes(v));
          const parts = [];
          if (said.length) parts.push('ที่เลือก ' + said.map((v) => nameOf(v) + (key.includes(v) ? ' ถูก' : ' ผิด')).join(', '));
          if (missed.length) parts.push('ยังขาด ' + missed.map(nameOf).join(', '));
          explain(ok, ok ? '' : parts.join(' · '));
          return ok;
        };
        btns.forEach((b) => b.addEventListener('click', () => {
          const v = b.dataset.v;
          if (exam() || need > 1) {
            picks = picks.includes(v) ? picks.filter((p) => p !== v) : picks.concat(v).slice(-need);
            press();
            if (exam()) { keep(picked()); return; }
            if (picks.length < need) return; // a choose-N question is checked at its Nth pick
          }
          const value = need > 1 ? picked() : v;
          const ok = settle(value);
          put(id, { v: value, ok, tries: triesOf(id) + 1 });
        }));
        if (finished(id)) settle(record(id).v);
        else if (exam()) {
          const saved = record(id);
          // one pick is stored as its value, which may hold a space; only choose-N picks are joined by spaces
          if (saved && typeof saved.v === 'string') {
            picks = need > 1 ? saved.v.split(' ').filter((v) => btns.some((b) => b.dataset.v === v)).slice(-need)
              : btns.some((b) => b.dataset.v === saved.v) ? [saved.v] : [];
          }
          press();
        } else if (need > 1) press();
        if (set) inSet.set(q, {
          blank: () => picks.length < need,
          check: () => { const value = picked(); return { v: value, ok: settle(value), tries: triesOf(id) + 1 }; },
        });
        reopen.set(q, () => {
          forget();
          picks = [];
          btns.forEach((b) => { b.disabled = false; b.classList.remove('correct', 'chosen', 'right', 'wrong', 'missing'); });
          if (need > 1) press();
        });
      } else {
        const input = q.querySelector('input');
        const check = q.querySelector('.check');
        const reveal = q.querySelector('.reveal');
        // data-answer is the answer shown to the learner; data-accept lists other forms that also count, split by |
        const accepted = [answer].concat((q.dataset.accept || '').split('|')).map(norm).filter(Boolean);
        // The word a set marked wrong. The box then shows the key, so the verdict names the word.
        // A blank names nothing, nor does a key shown with ดูเฉลย (stored as the key itself).
        const ownWord = (r) => (set && r.ok === false && typeof r.v === 'string' && norm(r.v) && norm(r.v) !== norm(answer) ? r.v.trim() : '');
        const lock = (ok, own) => {
          input.disabled = true; check.disabled = true; reveal.disabled = true;
          explain(ok, '', own);
        };
        const tryAnswer = () => {
          const value = norm(input.value);
          if (!value) { input.focus(); return; }
          const tries = triesOf(id) + 1;
          if (accepted.includes(value)) { lock(true); put(id, { v: input.value.trim(), ok: true, tries }); return; }
          // Not right yet: the gap stays open, and a hint stands in for the explanation.
          q.classList.add('is-wrong');
          why.textContent = q.dataset.hint || 'ยังไม่ถูก ลองอีกครั้ง หรือกดดูเฉลย';
          why.hidden = false;
          put(id, { tries });
        };
        check.addEventListener('click', tryAnswer);
        // in exam mode Enter does nothing: the set is checked as a whole
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (!exam()) tryAnswer(); } });
        const keepTyped = () => { if (exam()) keep(input.value); };
        input.addEventListener('input', keepTyped);
        input.addEventListener('change', keepTyped);
        reveal.addEventListener('click', () => {
          input.value = answer; lock(false);
          put(id, { v: answer, ok: false, tries: triesOf(id) });
        });
        if (finished(id)) {
          const saved = record(id);
          input.value = saved.ok && typeof saved.v === 'string' ? saved.v : answer;
          lock(saved.ok, ownWord(saved));
        } else if (exam()) {
          const saved = record(id);
          if (saved && typeof saved.v === 'string') input.value = saved.v;
        }
        // Checked with its set: a wrong word is locked with the key, with no second try.
        if (set) inSet.set(q, {
          blank: () => !norm(input.value),
          check: () => {
            const value = input.value.trim();
            const ok = accepted.includes(norm(value));
            if (!ok) input.value = answer;
            lock(ok, ownWord({ v: value, ok }));
            return { v: value, ok, tries: triesOf(id) + 1 };
          },
        });
        reopen.set(q, () => {
          forget();
          input.disabled = false; check.disabled = false; reveal.disabled = false;
          input.value = '';
        });
      }
    });

    // ---- lesson: the questions to try again ----
    // The wording of a question, with its gap drawn as a line.
    const wording = (q) => {
      const out = document.createElement('span');
      const text = q.querySelector('.q-text');
      if (!text) return out;
      const copy = text.cloneNode(true);
      copy.querySelectorAll('.n').forEach((n) => n.remove());
      copy.querySelectorAll('input, .gap').forEach((n) => n.replaceWith('____'));
      out.textContent = copy.textContent.replace(/\s+/g, ' ').trim();
      if (text.lang) { out.lang = text.lang; out.classList.toggle('en', text.lang === 'en'); }
      return out;
    };
    // Trying again forgets the answer but keeps the count of tries, then shows the question:
    // on its own screen in the step-by-step view (flow.js listens), or where it is on a one-page view.
    const retry = (q) => {
      reopen.get(q)();
      put(q.dataset.id, { tries: triesOf(q.dataset.id) });
      const screen = q.closest('.flow .screen');
      if (screen) {
        window.dispatchEvent(new CustomEvent('lesson:goto', { detail: screen.dataset.screen }));
        if (q.closest('.qset')) q.scrollIntoView({ block: 'start', behavior: 'instant' }); // a set is many windows long
        return;
      }
      q.scrollIntoView({ block: 'center' });
      const first = q.querySelector('.choices button, input');
      if (first) first.focus({ preventScroll: true });
    };
    // Lists the questions answered wrong or revealed, and those tried or opened again and still open: the
    // weak points of the home page count the same ones. Empty until the first answer.
    const listMissed = () => {
      if (!missedBox) return;
      const answered = questions.filter((q) => finished(q.dataset.id) || triesOf(q.dataset.id) > 0);
      const missed = answered.filter((q) => record(q.dataset.id).ok !== true);
      missedBox.textContent = '';
      missedBox.hidden = !answered.length;
      if (!answered.length) return;
      if (!missed.length) {
        const none = document.createElement('p');
        none.textContent = 'ไม่มีข้อที่พลาด';
        missedBox.append(none);
        return;
      }
      const head = document.createElement('h3');
      head.textContent = 'ข้อที่พลาด';
      const list = document.createElement('ul');
      missed.forEach((q) => {
        const no = questions.indexOf(q) + 1;
        const row = document.createElement('li');
        const what = document.createElement('span');
        what.className = 'what';
        const label = document.createElement('b');
        label.textContent = 'ข้อ ' + no;
        what.append(label, ' ', wording(q));
        const again = document.createElement('button');
        again.type = 'button'; again.className = 'retry'; again.textContent = 'ลองใหม่';
        again.setAttribute('aria-label', 'ลองใหม่ ข้อ ' + no);
        again.addEventListener('click', () => retry(q));
        row.append(what, again);
        list.append(row);
      });
      missedBox.append(head, list);
    };
    const refresh = () => {
      // Only questions of this page count: storage may still hold answers to questions a lesson no longer has.
      const right = questions.filter((q) => { const a = state.answers[q.dataset.id]; return plain(a) && a.ok === true; }).length;
      scoreNum.textContent = right + ' / ' + questions.length;
      doneBtn.textContent = state.done ? 'บันทึกแล้ว' : markText;
      doneBtn.disabled = !!state.done;
      listMissed();
      // a checked set says how many of its questions are right now
      sets.forEach((set) => {
        const qs = [...set.querySelectorAll('.q')];
        const right = qs.filter((q) => (record(q.dataset.id) || {}).ok === true).length;
        set.querySelector('.set-msg').textContent = set.dataset.mode === 'review'
          ? 'ชุดนี้ถูก ' + right + ' จาก ' + qs.length + ' ข้อ อ่านเหตุผลทุกข้อ ทั้งข้อถูกและข้อผิด' : '';
      });
    };

    // ---- lesson: what the write and speak tasks keep (tasks.js) ----
    // Kept in the same record, under "tasks", by task id (data-task). This file stays the only writer
    // of the record, so Start over (resetting, above) also stops a task's late save from writing the
    // old text back. A "tasks" that is not a plain object is ignored, and replaced at the next save.
    window.IELTS.task = (id) => (plain(state.tasks) && plain(state.tasks[id]) ? state.tasks[id] : null);
    // saveTask gives false when the browser stored nothing.
    window.IELTS.saveTask = (id, rec) => {
      if (resetting) return true;
      if (!plain(state.tasks)) state.tasks = {};
      state.tasks[id] = rec;
      return save();
    };

    doneBtn.addEventListener('click', () => { state.done = true; save(); refresh(); });
    // Start over clears written and spoken work too, so with any of it saved it asks first.
    practice.querySelector('.reset').addEventListener('click', () => {
      const work = plain(state.tasks) && Object.values(state.tasks).some(plain);
      if (work && !confirm('ล้างคำตอบ และงานเขียนหรืองานพูดที่บันทึกไว้ในหน้านี้ทั้งหมด แน่ใจไหม')) return;
      resetting = true;
      // with an account, the time tells the other devices that their older answers are cleared too
      store.set(key, { answers: {}, done: false, ...(store.get('account.sync', null) ? { reset: Date.now() } : {}) });
      // starting over also forgets the step and clip positions of the step-by-step view (flow.js saves
      // nothing from here on, see stopped() above)
      try { localStorage.removeItem('ielts.flow.' + practice.dataset.lesson); } catch (e) { /* nothing to clear */ }
      location.href = location.pathname;
    });
    refresh();
  }

  // ---- a learner who is signed in (account.js) ----
  // Pages with a login button name the account files themselves. On the others they are fetched only
  // when someone is signed in here, so that what is done on the page reaches the account.
  const here = document.currentScript && document.currentScript.src.replace(/app\.js.*$/, '');
  addEventListener('DOMContentLoaded', () => {
    if (!here || document.querySelector('script[src$="account.js"]') || !store.get('account.sync', null)) return;
    ['account-config.js', 'sync.js', 'account.js'].forEach((file) => {
      const s = document.createElement('script');
      s.src = here + file;
      s.async = false; // in this order
      document.head.append(s);
    });
  });
  // Someone signed in or out in another tab: this page holds the progress of someone else, and must not save it.
  const uid = (raw) => { try { return JSON.parse(raw).uid; } catch (e) { return null; } };
  addEventListener('storage', (e) => {
    if (e.key !== 'account.sync' || uid(e.oldValue) === uid(e.newValue)) return;
    if (window.IELTS.stop) window.IELTS.stop();
    location.reload();
  });
})();
