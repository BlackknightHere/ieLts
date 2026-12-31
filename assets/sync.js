// How the progress in this browser and the progress in the learner's account become one. Rules only:
// no page, no storage, no network (video/test/sync.test.mjs). account.js does the rest.
//
// Values are the raw strings of localStorage. For each key account.js keeps marks: first that of the
// value both sides last had, then those of values sent since, which the account may or may not have got.
// The account has not changed when its value is among them, so what is here counts. What is here has not
// changed when it is the first of them, so the account counts. Otherwise the two are merged by kind.
// A key missing on one side is never a removal: emptied storage must not empty the account.
(function () {
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const obj = (o) => (plain(o) ? o : {});
  const list = (o) => (Array.isArray(o) ? o : []);
  const num = (n) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

  const OWNED = /^ielts\.((lesson|flow)\.[\w-]+|mocks|mocktest|practice|profile|last)$/;
  const owns = (key) => OWNED.test(key);

  // A short mark of a value (cyrb53): enough to see whether it changed.
  const mark = (raw) => {
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < raw.length; i++) { const c = raw.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '.' + raw.length;
  };

  // The value, or null for one that is missing or damaged.
  const sound = (raw) => {
    if (typeof raw !== 'string') return null;
    try { const v = JSON.parse(raw); return v && typeof v === 'object' ? raw : null; } catch (e) { return null; }
  };
  // Text that is equal for equal content, whatever the order of the keys.
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join() + ']'
    : plain(v) ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join() + '}' : JSON.stringify(v));

  // Every key of both objects; `pick` decides where both have it.
  const both = (a, b, pick) => {
    const out = {};
    Object.keys({ ...b, ...a }).forEach((k) => { out[k] = !(k in b) ? a[k] : !(k in a) ? b[k] : pick(a[k], b[k]); });
    return out;
  };
  // a unless b is higher by the first of `by` that tells them apart
  const higher = (by) => (a, b) => {
    if (!plain(b)) return a;
    if (!plain(a)) return b;
    for (const f of by) { const x = f(a), y = f(b); if (x !== y) return y > x ? b : a; }
    return a;
  };

  const answer = higher([(r) => num(r.tries), (r) => typeof r.ok === 'boolean', (r) => r.ok === true]);
  const task = higher([(r) => (typeof r.at === 'string' ? r.at : ''), (r) => r.sent === true || r.done === true]);
  const later = higher([(r) => num(r.at)]);
  const written = (r) => Object.keys(obj(r.answers)).length + Object.values(obj(r.texts)).join('').length + Object.keys(obj(r.tasks)).length;
  const attempt = higher([(r) => num(r.startedAt), (r) => num(r.handedAt) > 0, written]);

  const KINDS = {
    lesson(a, b) {
      if (num(a.reset) !== num(b.reset)) return num(a.reset) > num(b.reset) ? a : b; // started over since
      const out = { ...b, ...a, answers: both(obj(a.answers), obj(b.answers), answer), done: a.done === true || b.done === true };
      if (plain(a.tasks) || plain(b.tasks)) out.tasks = both(obj(a.tasks), obj(b.tasks), task);
      return out;
    },
    flow(a, b) {
      const began = Object.keys(obj(a.watched)).length || Object.keys(obj(a.times)).length; // or it was only opened here
      return { ...(began ? { ...b, ...a } : { ...a, ...b }), times: both(obj(a.times), obj(b.times), (x, y) => Math.max(num(x), num(y))),
        watched: both(obj(a.watched), obj(b.watched), (x, y) => x === true || y === true) };
    },
    practice: (a, b) => ({ ...b, ...a }),
    // rows have no id: each row stands as often as on the side that has it most
    mocks(a, b) {
      const left = list(a).map(canon);
      return list(a).concat(list(b).filter((row) => { const i = left.indexOf(canon(row)); if (i >= 0) left.splice(i, 1); return i < 0; }));
    },
    mocktest(a, b) {
      const seen = new Set();
      const history = [...list(a.history), ...list(b.history)].filter((h) => plain(h) && !seen.has(h.at + h.skill) && seen.add(h.at + h.skill))
        .sort((x, y) => num(y.at) - num(x.at)).slice(0, 10);
      const skills = both(obj(a.skills), obj(b.skills), attempt);
      // an attempt cleared for a new one is in the history, and does not come back from the other side
      Object.keys(skills).forEach((k) => { if (!plain(skills[k]) || (skills[k].handedAt && seen.has(skills[k].handedAt + k))) delete skills[k]; });
      return { ...b, ...a, skills, history };
    },
    profile: later,
    last: later,
  };

  // Both strings are sound. Gives a or b itself where the result says the same.
  const merge = (key, a, b) => {
    const x = JSON.parse(a), y = JSON.parse(b), m = KINDS[key.split('.')[1]](x, y), is = canon(m);
    return is === canon(x) ? a : is === canon(y) ? b : JSON.stringify(m);
  };

  // What each key should be on both sides: { key: raw }. known: { key: [agreed, sent, sent later] }
  const plan = (local, remote, known) => {
    const out = {};
    Object.keys({ ...local, ...remote }).filter(owns).forEach((key) => {
      const l = sound(local[key]), r = sound(remote[key]), marks = list(known[key]);
      if (l === null && r === null) return;
      if (l === null || r === null) { out[key] = l === null ? r : l; return; }
      const atL = marks.lastIndexOf(mark(l)), atR = marks.lastIndexOf(mark(r));
      out[key] = l === r ? l : atR < 0 ? (atL === 0 ? r : merge(key, l, r)) : atL < 0 || atL > atR ? l : r;
    });
    return out;
  };

  window.SyncRules = { owns, mark, sound, merge, plan };
})();
