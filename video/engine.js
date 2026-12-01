// Deterministic clip engine. window.renderAt(ms) draws the frame for that time and
// returns a signature string, so the renderer can skip frames that did not change.
// Open a lesson page with ?t=12.5 to inspect one frame, or ?play to preview without sound.
//
// Markup:  data-step="3"            show when narration step 3 of this scene starts
//          data-word="their"        ...or when that word is spoken in the step ("noun@2" = 2nd time)
//          data-delay="200"         extra milliseconds (may be negative)
//          data-out="5"             fade out when step 5 starts
//          data-fx="hl|ul|fill|pop|dim|lit|say|bar"   effect; default is fade-and-rise
//          data-dur="step"          effect lasts as long as the step (think-beat countdown bars)
(function () {
  const TL = window.TIMELINE;
  const stage = document.getElementById('stage');
  const easeOut = (x) => 1 - Math.pow(1 - x, 3);
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const squash = (s) => s.toLowerCase().replace(/\s+/g, '');
  const scenes = [];

  function wordTime(sc, stepIndex, spec) {
    const step = sc.steps[stepIndex];
    const [raw, nth] = spec.split('@');
    const target = squash(raw);
    // A whole spoken word wins ("a@2" must not match the a inside "German").
    const exact = step.words.filter((w) => squash(w.w) === target);
    if (exact.length >= (+nth || 1)) return exact[(+nth || 1) - 1].t;
    // Otherwise look across word joins, for Thai phrases the voice service splits up.
    let joined = '';
    const owner = [];
    step.words.forEach((w, i) => {
      const s = squash(w.w);
      for (let k = 0; k < s.length; k++) owner.push(i);
      joined += s;
    });
    let idx = -1;
    for (let n = 0; n < (+nth || 1); n++) {
      idx = joined.indexOf(target, idx + 1);
      if (idx < 0) break;
    }
    if (idx < 0) {
      throw new Error(`scene ${sc.id} step ${stepIndex}: "${spec}" is not spoken there. Spoken words: ${step.words.map((w) => w.w).join(' | ')}`);
    }
    return step.words[owner[idx]].t;
  }

  TL.scenes.forEach((sc, index) => {
    const el = document.getElementById(sc.id);
    if (!el) throw new Error('timeline scene has no markup: ' + sc.id);
    const items = [...el.querySelectorAll('[data-step]')].map((node) => {
      const stepIndex = +node.dataset.step;
      const step = sc.steps[stepIndex];
      if (!step) throw new Error(`scene ${sc.id}: data-step="${node.dataset.step}" has no narration step`);
      const fx = node.dataset.fx || 'rise';
      let at = (node.dataset.word ? wordTime(sc, stepIndex, node.dataset.word) : step.start) * 1000;
      at += +node.dataset.delay || 0;
      let out = null;
      if (node.dataset.out !== undefined) {
        const o = sc.steps[+node.dataset.out];
        if (!o) throw new Error(`scene ${sc.id}: data-out="${node.dataset.out}" has no narration step`);
        out = o.start * 1000;
      }
      const dur = node.dataset.dur === 'step'
        ? (step.end - step.start) * 1000
        : +node.dataset.dur || (fx === 'hl' || fx === 'ul' ? 500 : fx === 'say' ? 180 : 450);
      return { node, at, dur, out, ease: fx === 'bar' ? (x) => x : easeOut };
    });
    scenes.push({ el, sc, items, first: index === 0 });
  });

  window.renderAt = function (ms) {
    const sig = [];
    for (const { el, sc, items, first } of scenes) {
      const a = sc.start * 1000, b = sc.end * 1000;
      let s = 0;
      if (ms >= a && ms < b) {
        const fadeIn = first ? 1 : clamp((ms - a) / 400);
        s = easeOut(Math.min(fadeIn, clamp((b - ms) / 300)));
      }
      el.style.opacity = s.toFixed(3);
      el.style.visibility = s > 0 ? 'visible' : 'hidden';
      if (s <= 0) continue;
      sig.push(sc.id, s.toFixed(3));
      for (const it of items) {
        const p = it.ease(clamp((ms - it.at) / it.dur)).toFixed(3);
        const q = it.out === null ? '0' : easeOut(clamp((ms - it.out) / 300)).toFixed(3);
        it.node.style.setProperty('--p', p);
        it.node.style.setProperty('--q', q);
        sig.push(p, q);
      }
    }
    return sig.join(',');
  };

  const params = new URLSearchParams(location.search);
  if (!params.has('render')) {
    const fit = () => {
      const k = Math.min(innerWidth / 1920, innerHeight / 1080);
      stage.style.transform = `scale(${k})`;
    };
    fit();
    addEventListener('resize', fit);
  }
  if (params.has('play')) {
    const t0 = performance.now();
    const tick = () => {
      const ms = performance.now() - t0;
      window.renderAt(ms);
      if (ms < TL.duration * 1000) requestAnimationFrame(tick);
    };
    tick();
  } else {
    window.renderAt((parseFloat(params.get('t')) || 0) * 1000);
  }
})();
