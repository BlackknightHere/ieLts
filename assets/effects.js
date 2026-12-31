/* The three effects of the front pages, chosen by the owner on 2026-12-30:
     letters   signs of the subjects float behind the hero and keep away from the mouse
     light     a soft light follows the mouse in the hero
     rings     a click anywhere on the page answers with rings on water
   Effects.start(hero) draws the first two in a canvas behind the hero's content and returns
   { still(on) }. Which letters float is written on the hero: data-letters="A ก π". */
(function () {
  'use strict';
  const INKS = ['#8EC5FF', '#FFA69E', '#9BE7A4', '#FFE27A'];
  const FONT = "'IBM Plex Sans Thai',sans-serif";
  const EDGE = 60; // how far outside the hero a letter may go before it turns back
  const rand = (a, b) => a + Math.random() * (b - a);

  let quiet = matchMedia('(prefers-reduced-motion: reduce)').matches; // the page says otherwise with still()
  function start(hero) {
    const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
    canvas.id = 'letters';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    const glyphs = hero.dataset.letters.split(' ');
    const mouse = { x: 0, y: 0, in: false }, light = { x: 0, y: 0, a: 0 };
    let say = null; // where the words of the hero are: letters pass behind them faintly
    let bits = [], W = 0, H = 0, loop = 0, last = 0, seen = true;

    function measure() {
      const w = hero.clientWidth, h = hero.clientHeight, d = Math.min(1.5, devicePixelRatio || 1);
      if (!w || !h) return;
      canvas.width = w * d; canvas.height = h * d;
      c.setTransform(d, 0, 0, d, 0, 0);
      const many = Math.round(Math.min(44, w * h / 19000));
      // a new size keeps the letters that are there and spreads them over the new room
      for (const b of bits) { b.x *= w / W; b.y *= h / H; }
      bits.length = Math.min(bits.length, many);
      while (bits.length < many) {
        const i = bits.length, text = glyphs[i % glyphs.length];
        bits.push({ x: rand(0, w), y: rand(0, h), size: rand(18, text.length > 2 ? 34 : 60), text, ink: INKS[i % 4],
          turn: rand(-0.5, 0.5), spin: rand(-0.12, 0.12), dx: rand(-9, 9), dy: rand(-9, 9), vx: 0, vy: 0, show: 1 });
      }
      W = w; H = h;
      const box = hero.getBoundingClientRect(), t = hero.querySelector('.say').getBoundingClientRect();
      say = { left: t.left - box.left, right: t.right - box.left, top: t.top - box.top, bottom: t.bottom - box.top };
      draw(0);
    }
    function move(b, dt) {
      if (mouse.in) {
        const x = b.x - mouse.x, y = b.y - mouse.y, far = Math.hypot(x, y) || 1;
        if (far < 170) { const f = (1 - far / 170) * 1500 * dt; b.vx += x / far * f; b.vy += y / far * f; }
      }
      const slow = Math.exp(-2 * dt);
      b.vx *= slow; b.vy *= slow;
      b.x += (b.dx + b.vx) * dt; b.y += (b.dy + b.vy) * dt;
      b.turn += (b.spin + b.vx * 0.002) * dt;
      for (const [at, drift, push, end] of [['x', 'dx', 'vx', W], ['y', 'dy', 'vy', H]]) {
        const side = b[at] < -EDGE ? 1 : b[at] > end + EDGE ? -1 : 0;
        if (!side) continue;
        b[at] = side > 0 ? -EDGE : end + EDGE;
        b[drift] = side * Math.abs(b[drift]); b[push] = side * Math.abs(b[push]) / 2;
      }
    }
    function draw(dt) {
      c.clearRect(0, 0, W, H);
      const ease = 1 - Math.exp(-10 * dt);
      light.x += (mouse.x - light.x) * ease; light.y += (mouse.y - light.y) * ease;
      light.a += ((mouse.in ? 1 : 0) - light.a) * ease;
      if (light.a > 0.01 && !quiet) {
        const g = c.createRadialGradient(light.x, light.y, 0, light.x, light.y, 300);
        g.addColorStop(0, `rgba(140,190,255,${0.32 * light.a})`); g.addColorStop(0.45, `rgba(140,190,255,${0.12 * light.a})`); g.addColorStop(1, 'rgba(140,190,255,0)');
        c.fillStyle = g;
        c.fillRect(light.x - 300, light.y - 300, 600, 600);
      }
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const b of bits) {
        if (dt) move(b, dt);
        const behind = b.x > say.left - 20 && b.x < say.right + 20 && b.y > say.top && b.y < say.bottom;
        b.show += ((behind ? 0.4 : 1) - b.show) * (dt ? 1 - Math.exp(-3 * dt) : 1);
        c.save();
        c.translate(b.x, b.y); c.rotate(b.turn);
        c.globalAlpha = (0.14 + b.size / 280) * b.show; c.fillStyle = b.ink; c.font = `700 ${b.size}px ${FONT}`;
        c.fillText(b.text, 0, 0);
        c.restore();
      }
    }
    function step(now) {
      draw(Math.min(0.04, (now - last) / 1000));
      last = now;
      loop = requestAnimationFrame(step);
    }
    // It runs only while the hero is on screen and the visitor has not stopped it.
    function run() {
      const wanted = seen && !quiet;
      if (wanted && !loop) { last = performance.now(); loop = requestAnimationFrame(step); }
      if (!wanted && loop) { cancelAnimationFrame(loop); loop = 0; }
    }
    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const r = hero.getBoundingClientRect();
      mouse.x = e.clientX - r.left; mouse.y = e.clientY - r.top;
      if (!mouse.in && light.a < 0.05) { light.x = mouse.x; light.y = mouse.y; } // it lights up where the mouse came in
      mouse.in = true;
    });
    hero.addEventListener('pointerleave', () => { mouse.in = false; });
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(hero);
    new ResizeObserver(measure).observe(hero);
    measure();
    if (document.fonts) document.fonts.load(`700 40px ${FONT}`, 'Aก').then(() => draw(0), () => { /* the system font will do */ });
    return {
      still(on) {
        quiet = on;
        if (on) document.querySelectorAll('.ring').forEach((r) => r.remove());
        run();
        draw(0);
      },
    };
  }

  /* ---------- rings ---------- */
  function rings(e) {
    if (quiet || !(e.clientX || e.clientY) || e.target.closest('video')) return;
    const onBlue = e.target.closest('.hero,.bar,.foot,.look');
    for (let i = 0; i < 3; i++) {
      const ring = document.createElement('i');
      ring.className = 'ring' + (onBlue ? '' : ' dark');
      ring.style.left = e.clientX + 'px';
      ring.style.top = e.clientY + 'px';
      (e.target.closest('dialog') || document.body).append(ring);
      ring.animate([{ transform: 'scale(0)', opacity: 0.85 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 1100, delay: i * 150, easing: 'cubic-bezier(.2,.6,.3,1)', fill: 'both' }).onfinish = () => ring.remove();
    }
  }
  // A mouse is answered as it goes down. A finger is answered on the tap: when it goes down it may be about to scroll.
  let pointer = 'mouse'; // Safari before 18.2 does not name the pointer on a click: the press before it did
  document.addEventListener('pointerdown', (e) => {
    pointer = e.pointerType;
    if (pointer === 'mouse' && e.button === 0) rings(e);
  });
  document.addEventListener('click', (e) => { if ((e.pointerType || pointer) !== 'mouse') rings(e); });

  window.Effects = { start };
})();
