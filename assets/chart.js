// Line and bar charts for writing prompts, drawn from the numbers of a table, so a chart can never
// disagree with its table. The page writes:
//   <table class="chart" data-chart="line|bar" data-unit="thousands">
//     first row: a corner cell (what is counted), then the x labels (years, places, ...)
//     every other row: a series name, then one plain number per x label (40 or 12.5: no commas, no units)
// The chart goes where the table was, and the table, unchanged, into a closed "ดูเป็นตาราง" below it.
// A table that is not like that draws nothing and logs one console error (the lint finds it first).
// No network calls; runs before tasks.js and flow.js.
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  // The chart is drawn in these units and scaled to the width it is given (style.css: .chart-svg),
  // its text with it. A phone gets a narrower drawing, so its text is not scaled down as far. The plot
  // is PLOT high; the labels along the bottom take the room they need below it.
  const W = innerWidth < 640 ? 300 : 400, PLOT = 200, TOP = 30, RIGHT = 10, FONT = 14;
  // A label along the bottom: the height of a line, the room between two labels side by side, and how
  // far its box reaches above and below its baseline (the box of a line is FONT * 1.45 high).
  const LINE = 17, GAP = 6, ASCENT = FONT * 1.1, DESCENT = FONT * 0.4;
  // Series are told apart by line style and marker (bars: by fill), and by colour as well.
  const DASH = ['', '8 5', '2 4', '12 4 3 4'];
  const MARK = ['circle', 'square', 'tri', 'diamond'];

  const el = (name, attrs, parent) => {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs).forEach(([k, v]) => { if (v !== '' && v != null) node.setAttribute(k, v); });
    if (parent) parent.append(node);
    return node;
  };
  const r2 = (n) => Math.round(n * 100) / 100;
  // Rounding errors out of a tick value: 0.6000000000000001 is 0.6.
  const tidy = (n) => +n.toPrecision(12);

  // The axis runs from 0 to the first round number at or above the largest value, in about five steps.
  const axis = (max) => {
    if (!(max > 0)) return { top: 1, step: 0.2 };
    const raw = max / 5;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = tidy([1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * (1 - 1e-9)));
    return { top: tidy(Math.ceil(max / step - 1e-9) * step), step };
  };

  // The table read as { kind, corner, xs, series: [{ name, values }] }, or a reason it cannot be drawn.
  const read = (table) => {
    const kind = table.dataset.chart;
    if (kind !== 'line' && kind !== 'bar') return { problem: 'data-chart="' + (kind || '') + '" is not line or bar' };
    const rows = [...table.rows].map((r) => [...r.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()));
    if (rows.length < 2 || rows[0].length < 2) return { problem: 'it needs a row of labels and at least one row of numbers' };
    for (let r = 1; r < rows.length; r++) {
      if (rows[r].length !== rows[0].length) return { problem: 'row ' + (r + 1) + ' has ' + rows[r].length + ' cells, the first row ' + rows[0].length };
      for (let c = 1; c < rows[r].length; c++) {
        if (!/^\d+(\.\d+)?$/.test(rows[r][c])) return { problem: 'cell "' + rows[r][c] + '" (row ' + (r + 1) + ', column ' + (c + 1) + ') is not a number' };
      }
    }
    return { kind, corner: rows[0][0], xs: rows[0].slice(1), series: rows.slice(1).map((r) => ({ name: r[0], values: r.slice(1).map(Number) })) };
  };

  // A label of two words or more may break onto two lines, near its middle.
  const split = (label) => {
    const words = label.split(' ');
    if (words.length < 2) return [label];
    const half = Math.ceil(words.length / 2);
    return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
  };
  // How wide each text is as a label, in the chart's units: as the page's font draws it, and never under
  // 0.6 of the font size a character (the width of a digit), in case that font has not loaded yet.
  const widths = (texts) => {
    const probe = el('svg', { class: 'chart-svg', 'aria-hidden': 'true', style: 'position:absolute;left:0;top:0;width:0;height:0;visibility:hidden' }, document.body || document.documentElement);
    const out = new Map(texts.map((s) => {
      const t = el('text', { class: 'xlab' }, probe);
      t.textContent = s;
      let w = 0;
      try { w = t.getComputedTextLength(); } catch (e) { /* not drawn: the estimate stands */ }
      return [s, Math.max(w, s.length * FONT * 0.6)];
    }));
    probe.remove();
    return out;
  };
  const rad = (deg) => deg * Math.PI / 180;

  // A marker of series k, centred on (x, y): its box is centred there too.
  const marker = (k, x, y, parent) => {
    const look = k % MARK.length;
    const cls = 'pt ' + MARK[look] + ' s' + look;
    switch (MARK[look]) {
      case 'circle': return el('circle', { class: cls, cx: r2(x), cy: r2(y), r: 4.5 }, parent);
      case 'square': return el('rect', { class: cls, x: r2(x - 4.5), y: r2(y - 4.5), width: 9, height: 9 }, parent);
      case 'tri': return el('path', { class: cls, d: `M${r2(x)} ${r2(y - 5.5)}L${r2(x + 6)} ${r2(y + 5.5)}L${r2(x - 6)} ${r2(y + 5.5)}Z` }, parent);
      default: return el('path', { class: cls, d: `M${r2(x)} ${r2(y - 6)}L${r2(x + 6)} ${r2(y)}L${r2(x)} ${r2(y + 6)}L${r2(x - 6)} ${r2(y)}Z` }, parent);
    }
  };

  let count = 0;
  const draw = (table, data) => {
    const id = 'chart' + (++count);
    const { top, step } = axis(Math.max(...data.series.flatMap((s) => s.values)));
    const ticks = [];
    for (let k = 0; k * step <= top + 1e-9; k++) ticks.push(tidy(k * step));
    // Room on the left for the tick labels, and below the plot for the labels along the bottom, each in
    // a slot of its own. A line of a label wider than its slot turns them all: one line each, slanting
    // down to the left from under their point, at 40 degrees or steeper, so that two neighbours stay a
    // box apart. The first may then need a wider margin on the left, to stay in the drawing.
    const TICKS = Math.max(30, Math.max(...ticks.map((t) => String(t).length)) * FONT * 0.6 + 12);
    const n = data.xs.length;
    const labels = data.xs.map(split);
    const wide = widths([...new Set([...data.xs, ...labels.flat()])]);
    const slot = (left) => (W - left - RIGHT) / n;
    const turned = labels.some((parts) => parts.some((part) => wide.get(part) + GAP > slot(TICKS)));
    const steep = (left) => Math.max(40, Math.min(90, Math.asin(Math.min(1, (ASCENT + DESCENT) / slot(left))) * 180 / Math.PI));
    let LEFT = TICKS, BOTTOM = 12 + Math.max(...labels.map((parts) => parts.length)) * LINE, angle = 0, drop = 0;
    if (turned) {
      for (let k = 0; k < 3; k++) {
        const a = rad(steep(LEFT));
        const reach = wide.get(data.xs[0]) * Math.cos(a) + ASCENT * Math.sin(a) + 2;
        LEFT = Math.max(TICKS, (reach - (W - RIGHT) / (2 * n)) / (1 - 1 / (2 * n)));
      }
      angle = steep(LEFT);
      drop = ASCENT * Math.cos(rad(angle)) + 4;
      BOTTOM = drop + Math.max(...data.xs.map((x) => wide.get(x))) * Math.sin(rad(angle)) + DESCENT * Math.cos(rad(angle)) + 4;
    }
    const H = Math.ceil(TOP + PLOT + BOTTOM);
    const plotW = W - LEFT - RIGHT;
    const xOf = (i) => LEFT + (i + 0.5) * plotW / n;
    const yOf = (v) => TOP + PLOT * (1 - v / top);
    const name = data.kind === 'line' ? 'กราฟเส้น' : 'กราฟแท่ง';

    const svg = el('svg', { class: 'chart-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': (name + ' ' + data.corner).trim() + ' ตัวเลขอยู่ในตารางใต้กราฟ' });
    // fills of the bars: solid, hatched, outlined, dotted (the patterns are styled in style.css)
    const defs = el('defs', {}, svg);
    const hatch = el('pattern', { id: id + '-hatch', class: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6 }, hatch);
    el('line', { x1: 0, y1: 0, x2: 0, y2: 6 }, hatch);
    const dots = el('pattern', { id: id + '-dots', class: 'dots', width: 5, height: 5, patternUnits: 'userSpaceOnUse' }, defs);
    el('rect', { width: 5, height: 5 }, dots);
    el('circle', { cx: 2.5, cy: 2.5, r: 1.3 }, dots);
    const FILL = ['', `url(#${id}-hatch)`, '', `url(#${id}-dots)`];

    ticks.forEach((t) => {
      const g = el('g', { class: 'tick' + (t ? '' : ' zero') }, svg);
      el('line', { x1: r2(LEFT), x2: W - RIGHT, y1: r2(yOf(t)), y2: r2(yOf(t)) }, g);
      el('text', { x: r2(LEFT - 8), y: r2(yOf(t) + FONT * 0.35), 'text-anchor': 'end' }, g).textContent = String(t);
    });
    if (table.dataset.unit) el('text', { class: 'unit', x: 2, y: 16 }, svg).textContent = table.dataset.unit;
    data.xs.forEach((label, i) => {
      const x = r2(xOf(i));
      if (turned) {
        const y = r2(TOP + PLOT + drop);
        el('text', { class: 'xlab', x, y, 'text-anchor': 'end', transform: `rotate(${-r2(angle)} ${x} ${y})` }, svg).textContent = label;
        return;
      }
      const text = el('text', { class: 'xlab', x, y: TOP + PLOT + 20, 'text-anchor': 'middle' }, svg);
      const parts = labels[i];
      if (parts.length === 1) { text.textContent = label; return; }
      parts.forEach((part, k) => { el('tspan', { x, dy: k ? LINE : '' }, text).textContent = part; });
    });

    const S = data.series.length;
    const barW = (plotW / data.xs.length) * 0.72 / S;
    data.series.forEach((s, k) => {
      const look = k % MARK.length;
      const g = el('g', { class: 'series s' + look }, svg);
      if (data.kind === 'line') {
        el('polyline', { class: 'line s' + look, points: s.values.map((v, i) => r2(xOf(i)) + ',' + r2(yOf(v))).join(' '), 'stroke-dasharray': DASH[look] }, g);
        s.values.forEach((v, i) => marker(k, xOf(i), yOf(v), g));
      } else {
        s.values.forEach((v, i) => {
          const x = xOf(i) - barW * S / 2 + k * barW;
          el('rect', { class: 'bar s' + look, x: r2(x), y: r2(yOf(v)), width: r2(barW), height: r2(yOf(0) - yOf(v)), fill: FILL[look] }, g);
        });
      }
    });

    // the legend is page text, so it wraps and reads at the size of the page
    const legend = document.createElement('ul');
    legend.className = 'chart-legend';
    data.series.forEach((s, k) => {
      const look = k % MARK.length;
      const li = document.createElement('li');
      const key = el('svg', { class: 'chart-key', viewBox: '0 0 36 16', width: 36, height: 16, 'aria-hidden': 'true' });
      if (data.kind === 'line') {
        el('line', { class: 'line s' + look, x1: 2, x2: 34, y1: 8, y2: 8, 'stroke-dasharray': DASH[look] }, key);
        marker(k, 18, 8, key);
      } else {
        el('rect', { class: 'bar s' + look, x: 9, y: 1, width: 18, height: 14, fill: FILL[look] }, key);
      }
      li.append(key, s.name);
      legend.append(li);
    });

    const box = document.createElement('div');
    box.className = 'chart-box';
    box.append(svg, legend);
    const details = document.createElement('details');
    details.className = 'chart-data';
    details.innerHTML = '<summary>ดูเป็นตาราง</summary><div class="chart-scroll"></div>';
    table.before(box, details);
    details.querySelector('.chart-scroll').append(table);
  };

  document.querySelectorAll('table.chart').forEach((table, n) => {
    const data = read(table);
    if (data.problem) {
      const which = table.id ? '#' + table.id : 'number ' + (n + 1) + ' on the page';
      console.error('chart.js: table ' + which + ': ' + data.problem + '; no chart drawn');
      return;
    }
    draw(table, data);
  });
})();
