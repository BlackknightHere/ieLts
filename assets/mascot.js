/* Note (โน้ต), the elephant of the site: glasses to read, big ears to listen, a highlighter in the
   trunk to write, and a mouth to speak. One drawing for every place that shows him:
     Mascot.svg()              the whole picture as SVG text; assets/mascot.svg is this text, saved
                               by  node video/mascot.mjs  (video/test/main.test.mjs compares the two)
     Mascot.trunk(tip)         the shape of the trunk when its tip is at {x, y} in the picture
     Mascot.bring(el).look(p)  the picture in the page turns eyes, trunk and pen towards a point */
(function (root) {
  'use strict';
  const SKIN = '#7FA8E6', SHADE = '#6690D3', DEEP = '#4B74B8', EAR = '#FFB9B1', INK = '#16233F', KNIT = '#FFD45C', KNIT_DARK = '#EDB62F';
  const BASE = { x: 320, y: 292 };          // where the trunk leaves the face
  const REST = { x: 150, y: 402 };          // where its tip rests
  const n = (v) => Math.round(v * 10) / 10;

  // The trunk hangs from the face, swings out to the left and turns up at the tip.
  function curve(tip) {
    const a = BASE, d = tip || REST;
    const b = { x: 318 + (d.x - REST.x) * 0.12, y: Math.max(470, d.y + 90) + 26 };
    const c = { x: d.x + 14 + (320 - d.x) * 0.12, y: d.y + 128 };
    return (t) => {
      const u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      const e = [3 * u * u, 6 * u * t, 3 * t * t];
      return {
        x: k[0] * a.x + k[1] * b.x + k[2] * c.x + k[3] * d.x,
        y: k[0] * a.y + k[1] * b.y + k[2] * c.y + k[3] * d.y,
        dx: e[0] * (b.x - a.x) + e[1] * (c.x - b.x) + e[2] * (d.x - c.x),
        dy: e[0] * (b.y - a.y) + e[1] * (c.y - b.y) + e[2] * (d.y - c.y),
      };
    };
  }
  const width = (t) => 50 - 27 * Math.pow(t, 0.8); // half of it: wide at the face, narrow at the tip

  function trunk(tip) {
    const at = curve(tip), left = [], right = [], folds = [];
    const side = (p, w) => { const l = Math.hypot(p.dx, p.dy) || 1; return [p.x + p.dy / l * w, p.y - p.dx / l * w]; };
    for (let i = 0; i <= 28; i++) {
      const t = i / 28, p = at(t);
      left.push(side(p, width(t)).map(n).join(','));
      right.unshift(side(p, -width(t)).map(n).join(','));
    }
    for (const t of [0.34, 0.46, 0.58, 0.7, 0.81]) {
      const p = at(t), q = at(t + 0.025), w = width(t);
      folds.push('M' + side(p, w * 0.98).map(n) + 'Q' + side(q, w * 0.55).map(n) + ' ' + side(p, w * 0.12).map(n));
    }
    const end = at(1);
    return { body: 'M' + left.join('L') + 'A23,23 0 0 1 ' + right[0] + 'L' + right.slice(1).join('L') + 'Z', folds: folds.join(''),
      tip: { x: n(end.x), y: n(end.y) } };
  }

  const mirror = (inner) => inner + '<g transform="matrix(-1 0 0 1 640 0)">' + inner + '</g>';
  const penAt = (tip, turn) => `translate(${n(tip.x)} ${n(tip.y)}) rotate(${n(turn)})`;

  function svg() {
    const t = trunk();
    const ear = (cls) => `<g class="${cls}"><path fill="${SKIN}" stroke="${SHADE}" stroke-width="6" d="M206 142C150 74 46 84 22 180 0 270 44 384 124 398c50 8 78-34 90-88z"/>`
      + `<path fill="${EAR}" d="M186 166C142 116 72 128 54 196c-16 66 18 150 74 162 36 6 54-30 62-70z"/></g>`;
    const eye = (x) => `<circle cx="${x}" cy="236" r="41" fill="#fff"/><g class="m-pupil"><circle cx="${x}" cy="238" r="23" fill="${INK}"/><circle cx="${x + 8}" cy="229" r="8" fill="#fff"/></g>`
      + `<path class="m-lid" fill="${SHADE}" d="M${x - 39} 220a42 42 0 0 1 78 0q-39-18-78 0z"/><circle class="m-blink" cx="${x}" cy="236" r="42" fill="${SHADE}" opacity="0"/>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 680" role="img" aria-label="โน้ต ช้างใส่แว่นถือปากกาเน้นคำ">`
      // the body: a knitted cardigan over a shirt
      + `<g class="m-body"><path fill="${KNIT}" d="M96 680c-8-112 34-214 128-246h192c94 32 136 134 128 246z"/>`
      + `<path fill="${SHADE}" d="M240 380h160v56l-80 66-80-66z"/><path fill="#fff" d="M232 430l88 60 88-60-88 178z"/><path fill="#E3EAF5" d="M232 424l88 66-34 40-66-86zM408 424l-88 66 34 40 66-86z"/><path fill="${KNIT_DARK}" d="M224 432l96 186 96-186 22 10-108 214v24h-20v-24L202 442z"/>`
      + `<path fill="${INK}" d="M304 492h32l4 22-6 56-14 22-14-22-6-56z"/></g>`
      // ears, head
      + `<g class="m-head">${ear('m-ear m-ear-l')}<g transform="matrix(-1 0 0 1 640 0)">${ear('m-ear m-ear-r')}</g>`
      + `<path fill="none" stroke="${DEEP}" stroke-width="9" stroke-linecap="round" d="M314 82q-10-26-30-34M322 80q0-28 10-44M330 84q12-20 32-24"/>`
      + `<path fill="${SKIN}" stroke="${SHADE}" stroke-width="6" d="M320 88c34-34 108-26 140 32 36 64 32 158-6 220-26 42-74 66-134 66s-108-24-134-66c-38-62-42-156-6-220 32-58 106-66 140-32z"/>`
      + `<path fill="none" stroke="${SHADE}" stroke-width="7" stroke-linecap="round" d="M286 132q34 14 68 0M298 154q22 8 44 0"/>`
      + mirror(`<ellipse cx="212" cy="312" rx="26" ry="16" fill="${EAR}" opacity=".85"/>`)
      // the mouth sits beside the trunk
      + `<path class="m-mouth" fill="#7A2438" d="M352 344q46 14 78-20 4 58-40 64-34 2-38-44z"/><path fill="#FF8C86" d="M372 378q18-18 44-10-12 20-28 20-10 0-16-10z"/>`
      + `<path fill="#fff" d="M264 322q-22 34-8 62 26-14 28-54zM376 322q22 34 8 62-26-14-28-54z"/>`
      + eye(248) + eye(392)
      + `<g fill="none" stroke="${INK}" stroke-width="11"><circle cx="248" cy="236" r="47"/><circle cx="392" cy="236" r="47"/><path stroke-linecap="round" d="M294 226q26-16 52 0M201 226l-24-12M439 226l24-12"/></g>`
      + mirror(`<path class="m-brow" fill="none" stroke="${DEEP}" stroke-width="13" stroke-linecap="round" d="M210 170q34-24 70-6"/>`) + '</g>'
      // the notebook under the arm
      + `<g class="m-book"><g transform="rotate(-9 470 580)"><rect x="392" y="486" width="150" height="190" rx="12" fill="#fff"/><rect x="384" y="478" width="150" height="196" rx="12" fill="${INK}"/><rect x="384" y="478" width="24" height="196" rx="10" fill="#2D5BA6"/>`
      + `<rect x="426" y="512" width="86" height="42" rx="6" fill="#fff"/><path stroke="${INK}" stroke-width="6" stroke-linecap="round" d="M440 527h58M440 541h36"/></g>`
      + `<path fill="${KNIT}" stroke="${KNIT_DARK}" stroke-width="6" d="M560 690c4-62-10-120-44-168-38 10-60 40-62 84 6 34 12 60 14 84z"/>`
      + `<path fill="${SKIN}" d="M432 592c0-34 26-56 60-54 30 4 44 28 40 58-4 32-28 48-56 46-28-4-44-22-44-50z"/><path fill="#fff" d="M433 572q17 1 17 13t-17 11q-3-12 0-24zM434 602q16-1 18 10t-10 12q-7-11-8-22z"/></g>`
      // the trunk, over everything, with the highlighter
      + `<g class="m-pen" transform="${penAt(t.tip, -34)}"><rect x="-17" y="-104" width="34" height="128" rx="9" fill="#fff"/><rect class="m-ink" x="-17" y="-62" width="34" height="52" fill="#FFE27A"/><path fill="${INK}" d="M-13-104h26l-5-20H-8z"/><path class="m-ink" fill="#FFE27A" d="M-8-124H8v-10L-8-144z"/></g>`
      + `<path class="m-trunk" fill="${SKIN}" stroke="${SHADE}" stroke-width="5" stroke-linejoin="round" d="${t.body}"/><path class="m-root" fill="${SKIN}" d="M292 252q28-22 56 0c14 12 22 26 24 48h-104c2-22 10-36 24-48z"/>`
      + `<path class="m-folds" fill="none" stroke="${SHADE}" stroke-width="6" stroke-linecap="round" d="${t.folds}"/></svg>`;
  }

  // The picture in the page follows a point: look({x, y}) in window pixels, look(null) to rest.
  // Nothing runs between two moves: the loop stops as soon as he has settled.
  function bring(el) {
    const part = (c) => el.querySelector('.' + c), pupils = el.querySelectorAll('.m-pupil');
    const rest = { x: REST.x, y: REST.y, turn: -34, ex: 0, ey: 0 };
    const now = { ...rest }, speed = { x: 0, y: 0, turn: 0, ex: 0, ey: 0 };
    let goal = rest, frame = 0;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    function draw() {
      const t = trunk(now);
      part('m-trunk').setAttribute('d', t.body);
      part('m-folds').setAttribute('d', t.folds);
      part('m-pen').setAttribute('transform', penAt(t.tip, now.turn));
      pupils.forEach((p) => p.setAttribute('transform', `translate(${n(now.ex)} ${n(now.ey)})`));
    }
    function step() {
      let moving = false;
      for (const k in now) {
        speed[k] = (speed[k] + (goal[k] - now[k]) * 0.09) * 0.72;
        now[k] += speed[k];
        if (Math.abs(speed[k]) > 0.05 || Math.abs(goal[k] - now[k]) > 0.2) moving = true;
      }
      draw();
      frame = moving ? requestAnimationFrame(step) : 0;
    }
    function look(point) {
      if (!point) goal = rest;
      else {
        const m = el.getScreenCTM();
        if (!m) return;
        const x = (point.x - m.e) / m.a, y = (point.y - m.f) / m.d; // the same point in the picture
        const far = Math.hypot(x - 320, y - 236) || 1, pull = Math.min(1, far / 260);
        goal = {
          x: clamp(REST.x + (x - REST.x) * 0.22, 66, 236), y: clamp(REST.y + (y - REST.y) * 0.3, 270, 440), turn: 0,
          ex: (x - 320) / far * 13 * pull, ey: (y - 236) / far * 12 * pull,
        };
        goal.turn = clamp(Math.atan2(x - goal.x, goal.y - y) * 180 / Math.PI, -80, 40);
      }
      if (!frame) frame = requestAnimationFrame(step);
    }
    return { look };
  }

  root.Mascot = { svg, trunk, bring, REST };
})(typeof window === 'undefined' ? globalThis : window);
