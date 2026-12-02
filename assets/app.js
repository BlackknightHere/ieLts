// Shared behaviour for the home page and lesson pages. No network calls: everything
// works when the files are opened straight from disk.
(function () {
  const store = {
    // Missing, unreadable and a stored "null" all give the fallback.
    get(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; } catch (e) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* private mode: progress just is not kept */ }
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
  window.IELTS = { readLesson, rightCount };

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
        <label><input type="checkbox" class="caption-toggle" checked> แสดงบทพูด</label>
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
      for (let k = 0; k < cues.length; k++) { if (t >= cues[k].start - 0.05 && t <= cues[k].end + 0.4) { i = k; break; } }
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
    const state = readLesson(practice.dataset.lesson) || { answers: {}, done: false };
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
    const missedBox = practice.querySelector('.missed'); // on pages whose last part sums up the practice
    const save = () => store.set(key, state);

    // One record per question, under its data-id: { v, ok, tries }. "tries" counts the answers
    // the learner submitted. A record without "ok" is a question that was tried, or opened again,
    // but not finished: it loads open. Answers stored before tries were counted have only { v, ok }.
    const record = (id) => (plain(state.answers[id]) ? state.answers[id] : null);
    const finished = (id) => { const r = record(id); return !!r && typeof r.ok === 'boolean'; };
    const triesOf = (id) => { const r = record(id); return r && Number.isFinite(r.tries) && r.tries > 0 ? Math.floor(r.tries) : 0; };
    const put = (id, rec) => { state.answers[id] = rec; save(); refresh(); };
    // Typed answers are compared without regard to capital letters or extra spaces, on both sides.
    const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
    const reopen = new Map(); // question element -> puts the question back to unanswered on the page

    questions.forEach((q) => {
      const id = q.dataset.id, answer = q.dataset.answer;
      const why = q.querySelector('.why');
      const whyHtml = why.innerHTML; // the explanation as the page wrote it, before a verdict or a hint goes in
      const ref = q.dataset.ref && document.getElementById(q.dataset.ref);
      const explain = (ok) => {
        why.innerHTML = whyHtml;
        const lead = document.createElement('b');
        lead.className = 'verdict';
        lead.textContent = ok ? 'ถูก ' : 'ยังไม่ถูก คำตอบคือ ' + (q.dataset.answerLabel || answer) + ' ';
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
        const btns = [...q.querySelectorAll('.choices button')];
        const settle = (value) => {
          const ok = value === answer;
          btns.forEach((b) => {
            b.disabled = true;
            if (b.dataset.v === answer) b.classList.add('correct');
            if (b.dataset.v === value) b.classList.add('chosen', ok ? 'right' : 'wrong');
          });
          explain(ok);
          return ok;
        };
        btns.forEach((b) => b.addEventListener('click', () => {
          const ok = settle(b.dataset.v);
          put(id, { v: b.dataset.v, ok, tries: triesOf(id) + 1 });
        }));
        if (finished(id)) settle(record(id).v);
        reopen.set(q, () => {
          forget();
          btns.forEach((b) => { b.disabled = false; b.classList.remove('correct', 'chosen', 'right', 'wrong'); });
        });
      } else {
        const input = q.querySelector('input');
        const check = q.querySelector('.check');
        const reveal = q.querySelector('.reveal');
        // data-answer is the answer shown to the learner; data-accept lists other forms that also count, split by |
        const accepted = [answer].concat((q.dataset.accept || '').split('|')).map(norm).filter(Boolean);
        const lock = (ok) => {
          input.disabled = true; check.disabled = true; reveal.disabled = true;
          explain(ok);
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
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryAnswer(); } });
        reveal.addEventListener('click', () => {
          input.value = answer; lock(false);
          put(id, { v: answer, ok: false, tries: triesOf(id) });
        });
        if (finished(id)) {
          const saved = record(id);
          input.value = saved.ok && typeof saved.v === 'string' ? saved.v : answer;
          lock(saved.ok);
        }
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
      if (screen) { window.dispatchEvent(new CustomEvent('lesson:goto', { detail: screen.dataset.screen })); return; }
      q.scrollIntoView({ block: 'center' });
      const first = q.querySelector('.choices button, input');
      if (first) first.focus({ preventScroll: true });
    };
    // Lists the questions answered wrong or revealed. Empty until the first answer.
    const listMissed = () => {
      if (!missedBox) return;
      const answered = questions.filter((q) => finished(q.dataset.id));
      const missed = answered.filter((q) => record(q.dataset.id).ok === false);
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
      doneBtn.textContent = state.done ? 'บันทึกแล้วว่าเรียนจบ' : 'บันทึกว่าเรียนบทนี้จบแล้ว';
      doneBtn.disabled = !!state.done;
      listMissed();
    };

    doneBtn.addEventListener('click', () => { state.done = true; save(); refresh(); });
    practice.querySelector('.reset').addEventListener('click', () => {
      store.set(key, { answers: {}, done: false });
      // starting over also forgets the step and clip positions of the step-by-step view
      try { localStorage.removeItem('ielts.flow.' + practice.dataset.lesson); } catch (e) { /* nothing to clear */ }
      location.href = location.pathname;
    });
    refresh();
  }
})();
