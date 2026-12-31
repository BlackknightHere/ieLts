// Guided lesson: one screen at a time. A screen is a section of the clip with its key
// point, a single practice question, a set of questions checked together, a writing or speaking
// task (tasks.js), or the finish screen. The clip and the passage are
// single elements that move into whichever screen is showing. A practice page has no clip:
// everything about the clip below is skipped when the page has none.
(function () {
  const flow = document.querySelector('.flow');
  if (!flow) return;

  const screens = [...flow.querySelectorAll('.screen')];
  if (!screens.length) return;
  // Progress is kept by screen id (data-screen), not by position, so a lesson can gain or lose a
  // screen without moving the learner's place. A screen the page forgot to name gets a positional id.
  screens.forEach((sc, i) => { if (!sc.dataset.screen) sc.dataset.screen = 's' + (i + 1); });
  const ids = screens.map((sc) => sc.dataset.screen);
  const asks = screens.filter((s) => s.dataset.type === 'ask');
  const sets = screens.filter((s) => s.dataset.type === 'set');
  const shared = {};
  flow.querySelectorAll('[data-shared]').forEach((el) => { shared[el.dataset.shared] = el; });
  const clip = shared.clip || null;
  const video = clip && clip.querySelector('video');
  const scenes = window.CLIP_SCENES || {};
  const storeKey = 'ielts.flow.' + flow.dataset.lesson;

  // ---- remembered progress (this browser only): the screen to resume from, the second each
  // clip section was left at, and which sections were watched to the end ----
  const saved = { v: 2, screen: ids[0], times: {}, watched: {} };
  // Earlier versions kept a bare step number, or the same three fields keyed by the screen's
  // position on the page. Those are converted here, once, using the order of the screens; the
  // next save writes the current shape. Anything that names no screen of this page is dropped.
  (function restore() {
    let stored;
    try { stored = JSON.parse(localStorage.getItem(storeKey)); } catch (e) { return; }
    if (typeof stored === 'number') stored = { index: stored };
    if (!stored || typeof stored !== 'object') return;
    const byPosition = stored.v !== 2;
    const idOf = (key) => (byPosition ? (/^\d+$/.test(key) ? ids[+key] : undefined) : (ids.includes(key) ? key : undefined));
    const each = (entries, keep) => {
      if (!entries || typeof entries !== 'object') return;
      Object.keys(entries).forEach((key) => { const id = idOf(key); if (id) keep(id, entries[key]); });
    };
    saved.screen = idOf(String(byPosition ? stored.index : stored.screen)) || ids[0];
    each(stored.times, (id, t) => { if (typeof t === 'number' && t >= 0 && isFinite(t)) saved.times[id] = t; });
    each(stored.watched, (id, w) => { if (w === true) saved.watched[id] = true; });
  })();
  let lastSave = 0;
  const raw = () => { try { return localStorage.getItem(storeKey); } catch (e) { return null; } };
  let known = raw(); // the place as this page last read or wrote it
  // A page that app.js has stopped (it is about to load again, or the learner started over) saves nothing.
  // The steps still work on a page where app.js failed, so neither of its two calls is taken for granted.
  const { stopped = () => false, stale = () => {} } = window.IELTS || {};
  const save = () => {
    if (stopped()) return;
    try { localStorage.setItem(storeKey, JSON.stringify(saved)); known = raw(); } catch (e) { /* progress is simply not kept */ }
  };
  // Another tab took over clips watched on another device: they are kept with the ones of this page.
  addEventListener('storage', (e) => {
    if (e.key !== storeKey || !e.newValue) return;
    try { Object.entries(JSON.parse(e.newValue).watched).forEach(([id, w]) => { if (w === true && ids.includes(id)) saved.watched[id] = true; }); } catch (err) { /* damaged: nothing to take */ }
  });
  // Brought back by Back after another copy of the lesson moved on: load again, at the newer place.
  addEventListener('pageshow', (e) => { if (e.persisted && raw() !== known) stale(); });

  const meter = flow.querySelector('.progress');
  const meterFill = meter.querySelector('span');
  const countEl = flow.querySelector('.count');
  const prevBtn = flow.querySelector('.flow-nav .prev');
  const nextBtn = flow.querySelector('.flow-nav .next');
  const nextText = nextBtn.textContent;

  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  const spoken = (sec) => {
    const s = Math.round(sec);
    return s < 60 ? s + ' วินาที' : Math.floor(s / 60) + ' นาที' + (s % 60 ? ' ' + (s % 60) + ' วินาที' : '');
  };
  // A screen names one or more scenes; it plays from the first one's start to the last one's end.
  // Scenes fade in for 0.4s and out for 0.3s around silence, so trim both ends: the still
  // frame shown before playing is then the new scene, not a ghost of the previous one.
  const range = (sc) => {
    const names = (sc.dataset.scenes || '').trim().split(/\s+/);
    const a = scenes[names[0]], b = scenes[names[names.length - 1]];
    return a && b ? { start: a[0] > 0 ? a[0] + 0.45 : 0, end: b[1] - 0.4 } : { start: 0, end: video.duration || 0 };
  };

  meter.setAttribute('aria-valuemax', screens.length);
  screens.forEach((sc) => {
    const kind = sc.querySelector('.kind');
    if (sc.dataset.type === 'ask') kind.textContent = 'ฝึก ข้อ ' + (asks.indexOf(sc) + 1) + ' จาก ' + asks.length;
    if (sc.dataset.type === 'set') kind.textContent = (sc.querySelector('.qset[data-rec]') ? 'ฝึกฟัง' : 'ฝึก') + ' ชุด ' + (sets.indexOf(sc) + 1) + ' · ' + sc.querySelectorAll('.q').length + ' ข้อ';
    if (sc.dataset.type === 'learn') kind.textContent = screens.slice(screens.indexOf(sc)).some((s) => s.querySelector('.q, .task')) ? 'อ่านก่อนฝึก' : 'อ่านหลังฝึก';
    if (sc.dataset.type === 'watch' && video) { const r = range(sc); kind.textContent = 'ดูคลิป ' + spoken(r.end - r.start); }
  });

  // ---- clip section player ----
  let seg = null, raf = 0, index = 0;
  // Keep the position of the section on screen. Written at most once a second while playing,
  // and at once when pausing, changing step or leaving the page.
  // "touched" is true once the learner has played or moved the clip on this screen: a section that
  // was only opened keeps the position it had, instead of sliding back by the two-second rewind.
  let touched = false;
  const remember = (now) => {
    if (touched && seg && video.currentTime > seg.start + 1 && video.currentTime < seg.end - 0.5) saved.times[ids[index]] = +video.currentTime.toFixed(1);
    if (now || Date.now() - lastSave > 1000) { lastSave = Date.now(); save(); }
  };
  let openSection = null; // shows a watch screen's section of the clip; stays null on a page without a clip
  if (video) {
    const playBtn = clip.querySelector('.pp');
    const bigPlay = clip.querySelector('.bigplay');
    const againBtn = clip.querySelector('.again');
    const seek = clip.querySelector('.seek');
    const seekFill = seek.querySelector('span');
    const segTime = clip.querySelector('.segtime');

    const setTime = (t) => {
      if (video.readyState >= 1) video.currentTime = t;
      else video.addEventListener('loadedmetadata', () => { video.currentTime = t; }, { once: true });
    };
    const paint = () => {
      if (!seg) return;
      const t = Math.min(Math.max(video.currentTime, seg.start), seg.end);
      const len = seg.end - seg.start;
      seekFill.style.width = ((t - seg.start) / len * 100).toFixed(2) + '%';
      segTime.textContent = clock(t - seg.start) + ' / ' + clock(len);
      seek.setAttribute('aria-valuemax', Math.round(len));
      seek.setAttribute('aria-valuenow', Math.round(t - seg.start));
    };
    const finished = () => {
      delete saved.times[ids[index]];
      saved.watched[ids[index]] = true;
      save();
      if (window.IELTS && !stopped()) IELTS.touch(flow.dataset.lesson);
      video.pause();
      nextBtn.classList.add('ready');
    };
    const follow = () => {
      cancelAnimationFrame(raf);
      const tick = () => {
        paint();
        if (seg && video.currentTime >= seg.end) { finished(); return; }
        remember(false);
        if (!video.paused) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    const play = () => {
      if (seg && video.currentTime >= seg.end - 0.05) video.currentTime = seg.start;
      video.play().catch(() => {}); // the browser may refuse to start before the first click; the play button stays visible
    };
    const toggle = () => (video.paused ? play() : video.pause());
    video.addEventListener('play', () => { touched = true; clip.classList.add('is-playing'); playBtn.textContent = 'หยุด'; follow(); });
    video.addEventListener('pause', () => { clip.classList.remove('is-playing'); playBtn.textContent = 'เล่น'; paint(); remember(true); });
    video.addEventListener('seeked', paint);
    video.addEventListener('click', toggle);
    playBtn.addEventListener('click', toggle);
    bigPlay.addEventListener('click', toggle);
    againBtn.addEventListener('click', () => { if (seg) { delete saved.times[ids[index]]; video.currentTime = seg.start; play(); } });
    seek.addEventListener('click', (e) => {
      if (!seg) return;
      const box = seek.getBoundingClientRect();
      touched = true;
      video.currentTime = seg.start + Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (seg.end - seg.start);
    });
    seek.addEventListener('keydown', (e) => {
      if (!seg || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault(); e.stopPropagation();
      touched = true;
      video.currentTime = Math.min(seg.end, Math.max(seg.start, video.currentTime + (e.key === 'ArrowRight' ? 5 : -5)));
    });
    openSection = (sc, startClip) => {
      seg = range(sc);
      // Carry on from where this section was left, two seconds earlier so the sentence makes sense.
      const left = saved.times[sc.dataset.screen];
      const resume = left > seg.start + 1 && left < seg.end - 1;
      setTime(resume ? Math.max(seg.start, left - 2) : seg.start + 0.02);
      paint();
      if (startClip) play();
    };
  }
  addEventListener('pagehide', () => remember(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) remember(true); });

  // ---- moving between screens ----
  // "visit" opens a screen without making it the place to resume from (a ?step= link does that).
  // "back" is set while a question reopened from the finish screen is showing: Next returns there.
  let back = -1;
  function show(i, startClip, visit) {
    remember(true); // the section being left keeps its position
    seg = null;
    touched = false;
    back = -1;
    index = Math.max(0, Math.min(screens.length - 1, i));
    if (video) video.pause();
    flow.querySelectorAll('audio').forEach((a) => a.pause()); // the recording of a set stops with its screen
    screens.forEach((sc, k) => { sc.hidden = k !== index; });
    const sc = screens[index];
    // the stylesheet sizes the stage by kind: watch (wide), read (questions beside a passage), learn, ask, set, write, speak, done
    flow.dataset.kind = (sc.dataset.type === 'ask' || sc.dataset.type === 'set') && sc.querySelector('[data-use="passage"]') ? 'read' : sc.dataset.type;
    sc.querySelectorAll('[data-use]').forEach((slot) => {
      const node = shared[slot.dataset.use];
      if (!node) return;
      if (node.parentNode !== slot) slot.appendChild(node); // moving it would lose the place it is scrolled to
      node.hidden = false;
    });
    if (openSection && sc.dataset.type === 'watch') openSection(sc, startClip);
    meterFill.style.width = ((index + 1) / screens.length * 100) + '%';
    meter.setAttribute('aria-valuenow', index + 1);
    countEl.textContent = 'ขั้นที่ ' + (index + 1) + ' จาก ' + screens.length;
    prevBtn.disabled = index === 0;
    nextBtn.hidden = index === screens.length - 1;
    nextBtn.textContent = nextText;
    nextBtn.classList.toggle('ready', answered(sc) || !!saved.watched[ids[index]]);
    if (!visit) saved.screen = ids[index];
    save();
    window.scrollTo(0, 0);
    const heading = sc.querySelector('h2');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    // Says which screen now shows, for scripts with something to stop on the screen being left (a
    // recording of the learner's own voice, on a speaking task). The recording of a set was paused
    // above; a set's countdown is not stopped: it keeps running, as the time does in the exam.
    window.dispatchEvent(new CustomEvent('lesson:screen', { detail: ids[index] }));
  }
  // A question screen is finished once its buttons or its input are locked; a set once it is
  // checked (app.js marks it data-mode="review", and keeps it so when a question is tried again);
  // a write or speak screen once its task is sent or done (tasks.js marks it .is-done, on load too).
  // A learn screen is only read, so Next is ready at once.
  function answered(sc) {
    if (sc.dataset.type === 'learn') return true;
    if (sc.dataset.type === 'set') {
      const qsets = [...sc.querySelectorAll('.qset')];
      return qsets.length > 0 && qsets.every((s) => s.dataset.mode === 'review');
    }
    if (sc.dataset.type === 'write' || sc.dataset.type === 'speak') {
      const tasks = [...sc.querySelectorAll('.task')];
      return tasks.length > 0 && tasks.every((t) => t.classList.contains('is-done'));
    }
    return sc.dataset.type === 'ask' && !!sc.querySelector('.q .choices button:disabled, .q input:disabled');
  }
  const forward = () => (back >= 0 ? show(back, false) : show(index + 1, true));

  prevBtn.addEventListener('click', () => show(index - 1, false));
  nextBtn.addEventListener('click', forward);
  flow.addEventListener('click', () => setTimeout(() => { if (answered(screens[index])) nextBtn.classList.add('ready'); }, 0));
  flow.addEventListener('keyup', (e) => { if (e.key === 'Enter' && answered(screens[index])) nextBtn.classList.add('ready'); });
  // a speaking task can end without a click, when its time runs out (tasks.js says so)
  window.addEventListener('lesson:task', () => { if (answered(screens[index])) nextBtn.classList.add('ready'); });
  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, [role="slider"]') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight' && index < screens.length - 1) forward();
    if (e.key === 'ArrowLeft' && index > 0) show(index - 1, false);
  });
  // Another script may ask for a screen by its id: app.js does, to reopen a missed question
  // from the finish screen. Next then leads back to the finish screen.
  window.addEventListener('lesson:goto', (e) => {
    const to = ids.indexOf(e.detail), from = index;
    if (to < 0 || to === from) return;
    show(to, false);
    if (screens[from].dataset.type === 'done') { back = from; nextBtn.textContent = 'กลับไปจอสุดท้าย'; }
  });

  // A ?step= link is a visit to that screen; without one the lesson opens where the learner left it.
  const asked = parseInt(new URLSearchParams(location.search).get('step'), 10);
  if (Number.isFinite(asked)) show(asked - 1, false, true);
  else show(ids.indexOf(saved.screen), false);
})();
