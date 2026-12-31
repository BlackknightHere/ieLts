// The learner's account: the login box, and the progress kept in step between this browser and the
// account. The site works from localStorage exactly as it does without an account; this file only
// compares and copies (the rules are in sync.js, the service in firebase.js).
//
// Pages without a lesson or a test take over what the account has. A lesson page and the full test hold
// their state in memory, so they only send: nothing changes under the learner's hands.
//
// Stored outside "ielts.", so never in a backup file or in the account:
//   account.sync        { uid, known } who is signed in here, and the marks sync.js compares with
//   account.held.<uid>  progress of an account that could not be sent before another one came in
//   account.held.guest  progress made here by someone without an account
// Loaded by the pages with a login button, and by app.js on the others for someone signed in.
(function () {
  if (window.Account) return;
  const R = window.SyncRules, SYNC = 'account.sync', HELD = 'account.held.';
  const HERE = document.currentScript.src.replace(/account\.js.*$/, '');
  const TICK = window.ACCOUNT_TICK || 60000, WAIT = 25000, LIMIT = 900000; // Firestore takes 1 MiB for a document
  const studying = !!document.querySelector('[data-lesson]') || !!window.MOCK;
  const service = window.ACCOUNT_BACKEND || (window.ACCOUNT_CONFIG && location.protocol !== 'file:' ? window.ACCOUNT_CONFIG : null);

  // status: off, out, asking (whose progress is this), in, or wait (signed in here before, the service has not answered yet)
  const state = { status: service ? 'out' : 'off', saving: 'idle', at: 0, email: '' };
  const listeners = [];
  const tell = () => { listeners.forEach((fn) => fn(state)); draw(); };

  // ---- storage ----
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const drop = (k) => { try { localStorage.removeItem(k); } catch (e) { /* storage is blocked: there is nothing in it */ } };
  const json = (k) => { try { const v = JSON.parse(get(k)); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch (e) { return null; } };
  const mine = () => { // the progress in this browser, as raw strings
    const out = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (R.owns(k)) out[k] = localStorage.getItem(k); } } catch (e) { /* blocked */ }
    return out;
  };
  const tag = () => { const t = json(SYNC); return t && typeof t.uid === 'string' ? { uid: t.uid, known: t.known && typeof t.known === 'object' ? t.known : {}, turn: t.turn || 0 } : null; };
  // turn goes up when a backup is restored: a round that began before it may no longer write its marks
  const setTag = (uid, known, turn = 0) => put(SYNC, JSON.stringify({ uid, known, turn }));
  const changed = (keys) => { if (keys.length) window.dispatchEvent(new CustomEvent('account:applied', { detail: { keys } })); };

  // Puts the progress in this browser aside under `who` and empties it. False when there is no room:
  // then nothing is touched.
  const setAside = (who) => {
    const now = mine(), keys = Object.keys(now);
    if (keys.length) {
      const before = json(HELD + who) || {};
      keys.forEach((k) => { if (R.sound(now[k])) before[k] = R.sound(before[k]) ? R.merge(k, now[k], before[k]) : now[k]; });
      if (!put(HELD + who, JSON.stringify(before))) return false;
    }
    keys.forEach(drop);
    return true;
  };
  const bringBack = (who) => {
    const held = json(HELD + who);
    if (!held) return;
    const all = Object.keys(held).filter((k) => R.owns(k) && R.sound(held[k])).every((k) => { const now = R.sound(get(k)); return put(k, now ? R.merge(k, now, held[k]) : held[k]); });
    if (all) drop(HELD + who);
  };

  // ---- keeping in step ----
  // A test being taken here is left alone: its page would stop, with the clock running.
  const busyTest = (key, raw) => {
    if (key !== 'ielts.mocktest' || !raw) return false;
    try { return Object.values(JSON.parse(raw).skills).some((s) => s && !s.handedAt && s.endAt > Date.now()); } catch (e) { return false; }
  };
  const seenNow = () => JSON.stringify(Object.entries(mine()).sort().map(([k, v]) => [k, R.mark(v)]));
  let backend = null, user = null, seen = '', running = null;
  const alone = (job) => (navigator.locks ? navigator.locks.request('account.sync', job) : Promise.resolve().then(job)); // one tab at a time
  const orWait = (promise) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('timeout')), WAIT); promise.then(ok, no).finally(() => clearTimeout(t)); });

  // The lesson of this page was started over on another device: the page takes that, as long as nothing was
  // done on it since it opened. Answers given on top of the old ones would be cleared with them later.
  const lesson = document.querySelector('[data-lesson]'), ownKey = lesson && 'ielts.lesson.' + lesson.dataset.lesson, atOpen = ownKey && get(ownKey);
  const resetIn = (raw) => { try { return JSON.parse(raw).reset || 0; } catch (e) { return 0; } };
  const startedOver = (k, raw) => k === ownKey && get(k) === atOpen && resetIn(raw) > resetIn(atOpen);

  const once = async (uid) => {
    const start = tag();
    if (!start || start.uid !== uid) throw new Error('someone else is signed in here now');
    const local = mine(), known = { ...start.known };
    let goal = {}, over = false;
    try {
      await orWait(backend.change(uid, (remote) => { // may run more than once: another device wrote in between
        if (over) return {}; // too late: this round was given up
        goal = R.plan(local, remote, start.known);
        const send = {};
        Object.keys(goal).forEach((k) => { if (goal[k] !== remote[k]) send[k] = goal[k]; });
        if (JSON.stringify({ ...remote, ...send }).length * 3 > LIMIT && new Blob([JSON.stringify({ ...remote, ...send })]).size > LIMIT) throw Object.assign(new Error('full'), { code: 'full' });
        // The answer may never come back (the page is closed). What is sent as it is here counts as known,
        // so the next round does not take it for a change made elsewhere.
        const now = tag();
        if (!now || now.uid !== uid || now.turn !== start.turn) return {};
        Object.keys(send).forEach((k) => {
          if (send[k] !== local[k]) return;
          const [agreed = '', ...sent] = start.known[k] || [], m = R.mark(send[k]);
          known[k] = [agreed, ...sent.filter((x) => x !== m).slice(-1), m];
        });
        setTag(uid, known, start.turn);
        return send;
      }));
    } finally { over = true; }
    const now = tag();
    if (!now || now.uid !== uid) return; // signed out meanwhile
    if (now.turn !== start.turn) throw new Error('a backup was restored meanwhile'); // the next round compares everything
    const applied = [];
    Object.keys(goal).forEach((k) => {
      if (goal[k] !== local[k]) {
        // A key that does not get the common value, for whatever reason, keeps its old marks: next time it is compared again.
        if ((studying && !startedOver(k, goal[k])) || get(k) !== (local[k] ?? null) || busyTest(k, local[k]) || !put(k, goal[k])) return;
        applied.push(k);
      }
      known[k] = [R.mark(goal[k])];
    });
    setTag(uid, known, start.turn);
    changed(applied);
    if (studying && applied.length && window.IELTS && IELTS.stale) IELTS.stale(); // the page loads again, empty
  };

  // One round at a time, in this page and across tabs. Gives true when all is in the account.
  const sync = () => {
    if (state.status !== 'in' || !user) return Promise.resolve(false);
    if (running) return running.then(() => (seenNow() === seen && state.saving === 'done' ? true : sync()));
    const uid = user.uid, before = seenNow();
    state.saving = 'busy'; tell();
    running = alone(() => once(uid))
      .then(() => { state.saving = 'done'; state.at = Date.now(); seen = before; return true; },
        (e) => { state.saving = e && e.code === 'full' ? 'full' : 'failed'; console.warn('account:', e && (e.code || e.message)); return false; })
      .then((ok) => { running = null; tell(); return ok; });
    return running;
  };
  const behind = () => state.saving === 'failed' || seenNow() !== seen;

  // ---- who is signed in ----
  const enter = (own) => {
    const t = tag(), { uid, name } = user;
    if (!t || t.uid !== uid) {
      // what is here belongs to another account, or to someone without one
      if ((t || !own) && !setAside(t ? t.uid : 'guest')) return refuse();
      if (!setTag(uid, {})) return refuse();
      bringBack(uid);
    }
    state.status = 'in'; state.email = user.email || name;
    if (dialog && dialog.open) dialog.close();
    changed(['*']);
    sync().then(() => {
      if (state.status !== 'in' || studying || !name || get('ielts.profile')) return;
      if (put('ielts.profile', JSON.stringify({ name: name.slice(0, 40), at: 1 }))) { changed(['ielts.profile']); sync(); }
    });
  };
  const refuse = () => { say = 'พื้นที่เก็บข้อมูลของเบราว์เซอร์เต็มหรือถูกปิด จึงเข้าสู่ระบบไม่ได้ ความคืบหน้าในเครื่องยังอยู่ครบ'; return leave(false); };
  // Is there anything here worth asking about? (A lesson that was only opened leaves an empty place.)
  const begun = () => Object.keys(mine()).some((k) => {
    if (/^ielts\.(lesson|mocks|mocktest|practice)/.test(k)) return true;
    const v = json(k) || {};
    return k === 'ielts.profile' ? !!v.name : k.startsWith('ielts.flow.') && Object.keys(v.watched || {}).length > 0;
  });

  const arrived = (u) => {
    const t = tag();
    user = u;
    if (!u) { state.status = 'out'; state.saving = 'idle'; tell(); return; } // a tag may still be here: the session ran out, and the progress waits
    if (!t && begun()) { state.status = 'asking'; tell(); if (!box().open) open(); return; }
    enter(true);
  };
  // tidy: the learner asked to sign out, so the progress leaves with them.
  const leave = async (tidy) => {
    try { await backend.leave(); } catch (e) { say = words(e); tell(); return; }
    const t = tag();
    if (tidy && t) {
      const kept = state.saving !== 'done' && !setAside(t.uid); // not all sent: it waits here for the same account
      if (kept) say = 'ออกจากระบบแล้ว แต่งานล่าสุดยังส่งไม่ครบ จึงยังอยู่ในเครื่องนี้';
      else { drop(SYNC); Object.keys(mine()).forEach(drop); bringBack('guest'); }
      changed(['*']);
    }
    user = null; state.status = 'out'; state.saving = 'idle'; tell();
  };
  const signOut = async () => {
    const t = tag();
    if (user && t && t.uid !== user.uid) { location.reload(); return; } // another tab changed who is signed in
    say = ''; await sync(); if (behind()) await sync(); if (behind()) state.saving = 'failed'; await leave(true);
  };

  let loading = null;
  const connect = () => {
    if (loading || !service) return loading;
    const get1 = window.ACCOUNT_BACKEND ? Promise.resolve(window.ACCOUNT_BACKEND)
      : new Promise((ok, no) => { const s = document.createElement('script'); s.src = HERE + 'firebase.js'; s.onload = ok; s.onerror = () => no(new Error('offline')); document.head.append(s); })
        .then(() => window.AccountFirebase(service));
    loading = orWait(Promise.resolve(get1)).then((b) => { backend = b; b.watch(arrived); tell(); },
      () => { loading = null; if (tag()) state.saving = 'failed'; else say = 'ต่อกับระบบสมาชิกไม่ได้ เช็กอินเทอร์เน็ตแล้วลองอีกครั้ง'; tell(); });
    return loading;
  };

  // ---- the login box ----
  const WORDS = {
    'auth/invalid-credential': 'อีเมลหรือรหัสผ่านไม่ถูก', 'auth/wrong-password': 'อีเมลหรือรหัสผ่านไม่ถูก', 'auth/user-not-found': 'อีเมลหรือรหัสผ่านไม่ถูก',
    'auth/invalid-email': 'อีเมลนี้เขียนไม่ถูกรูปแบบ', 'auth/missing-email': 'ใส่อีเมลก่อน', 'auth/missing-password': 'ใส่รหัสผ่านก่อน',
    'auth/email-already-in-use': 'อีเมลนี้มีบัญชีแล้ว ลองเข้าสู่ระบบแทน', 'auth/weak-password': 'รหัสผ่านสั้นไป ใช้อย่างน้อย 6 ตัว', 'auth/password-does-not-meet-requirements': 'รหัสผ่านนี้เดาง่ายไป ลองยาวขึ้น',
    'auth/popup-blocked': 'เบราว์เซอร์กันหน้าต่างของ Google ไว้ อนุญาตหน้าต่างนี้แล้วกดอีกครั้ง', 'auth/popup-closed-by-user': '', 'auth/cancelled-popup-request': '',
    'auth/network-request-failed': 'ต่ออินเทอร์เน็ตไม่ได้ ลองอีกครั้ง', 'auth/too-many-requests': 'ลองหลายครั้งเกินไป รอสักครู่แล้วลองใหม่', 'auth/user-disabled': 'บัญชีนี้ถูกปิดไว้',
  };
  const words = (e) => { const code = (e && e.code) || ''; return code in WORDS ? WORDS[code] : 'ทำไม่สำเร็จ ลองอีกครั้ง' + (code ? ' (' + code + ')' : ''); };
  let say = '', good = false, joining = false, dialog = null, drawn = '';

  const box = () => {
    if (dialog) return dialog;
    dialog = document.getElementById('login');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.id = 'login';
      dialog.setAttribute('aria-labelledby', 'login-title');
      document.body.append(dialog);
      dialog.addEventListener('click', (e) => { if (e.target === dialog || e.target.closest('[data-close]')) dialog.close(); });
    }
    dialog.classList.add('acct');
    // closed without an answer: not signed in after all
    dialog.addEventListener('close', () => { if (state.status === 'asking') leave(false); });
    dialog.addEventListener('submit', (e) => {
      e.preventDefault();
      const email = dialog.querySelector('[name=email]').value.trim(), password = dialog.querySelector('[name=password]').value;
      act(() => (joining ? backend.join(email, password) : backend.enter(email, password)));
    });
    dialog.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b) return;
      const email = (dialog.querySelector('[name=email]') || { value: '' }).value.trim();
      ({
        google: () => act(() => backend.google()), // called in the click itself, or Safari blocks the window
        switch: () => { joining = !joining; say = ''; draw(true); dialog.querySelector('[name=email]').value = email; },
        // the same words whether there is such an account or not
        reset: () => act(() => (email ? backend.reset(email) : Promise.reject({ code: 'auth/missing-email' })), 'ถ้าอีเมลนี้มีบัญชี เราส่งลิงก์ตั้งรหัสผ่านใหม่ไปแล้ว ดูในกล่องจดหมายและจดหมายขยะ'),
        mine: () => enter(true),
        other: () => enter(false),
        save: () => sync(),
        out: () => { busy(true); signOut().then(() => { busy(false); if (!say) dialog.close(); }); },
      })[b.dataset.act]();
    });
    return dialog;
  };
  const busy = (on) => dialog.querySelectorAll('button:not([data-close]),input').forEach((c) => { c.disabled = on; });
  const act = (go, done = '') => {
    if (!backend) return;
    busy(true); say = ''; good = false; note();
    go().then(() => { say = done; good = !!done; if (!done && state.status === 'in') dialog.close(); }, (e) => { say = words(e); }).then(() => { busy(false); note(); });
  };
  const note = () => { const p = dialog && dialog.querySelector('.acct-msg'); if (p) { p.textContent = say; p.classList.toggle('good', good); } };

  const saved = () => ({
    idle: state.status === 'wait' ? 'กำลังต่อกับบัญชี' : '', busy: 'กำลังบันทึกขึ้นบัญชี', full: 'ข้อมูลใหญ่เกินที่บัญชีเก็บได้ ความคืบหน้ายังอยู่ในเครื่องนี้ บันทึกไฟล์สำรองไว้ด้วย',
    failed: 'ส่งขึ้นบัญชีไม่ได้ ความคืบหน้ายังอยู่ในเครื่องนี้ จะลองใหม่เอง',
    done: 'บันทึกบนบัญชีแล้ว ' + new Date(state.at).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
  }[state.saving]);

  const PANEL = {
    wait: () => `<h2 id="login-title">บัญชีของคุณ</h2>
      <p class="acct-saved" role="status"></p>
      <p class="acct-links"><button type="button" data-close>ปิด</button></p>`,
    out: () => `<h2 id="login-title">${joining ? 'สมัครบัญชี' : 'เข้าสู่ระบบ'}</h2>
      <p>${tag() ? 'หมดเวลาเข้าสู่ระบบ เข้าใหม่ด้วยบัญชีเดิม ความคืบหน้าในเครื่องนี้ยังอยู่ครบ' : 'เก็บความคืบหน้าไว้กับบัญชี แล้วเรียนต่อจากเครื่องไหนก็ได้'}</p>
      <button type="button" class="acct-main" data-act="google">ใช้บัญชี Google</button>
      <p class="acct-or">หรือใช้อีเมล</p>
      <form novalidate>
        <label>อีเมล<input name="email" type="email" autocomplete="email"></label>
        <label>รหัสผ่าน${joining ? ' (อย่างน้อย 6 ตัว)' : ''}<input name="password" type="password" autocomplete="${joining ? 'new-password' : 'current-password'}"></label>
        <button type="submit">${joining ? 'สมัครบัญชี' : 'เข้าสู่ระบบ'}</button>
      </form>
      <p class="acct-msg" role="status"></p>
      <p class="acct-links"><button type="button" data-act="switch">${joining ? 'มีบัญชีแล้ว เข้าสู่ระบบ' : 'ยังไม่มีบัญชี สมัครเลย'}</button>${joining ? '' : '<button type="button" data-act="reset">ลืมรหัสผ่าน</button>'}<button type="button" data-close>ปิด</button></p>
      <p class="acct-small">เราเก็บอีเมล ชื่อ และความคืบหน้าการเรียนของคุณ เพื่อให้เรียนต่อข้ามเครื่องได้</p>`,
    asking: () => `<h2 id="login-title">ความคืบหน้าในเครื่องนี้เป็นของคุณไหม</h2>
      <p>เครื่องนี้มีบทที่เรียนไว้ก่อนเข้าสู่ระบบ ถ้าเป็นของคุณ เราจะรวมเข้ากับบัญชี ถ้าเป็นของคนอื่น เราจะเก็บแยกไว้ และคืนให้ตอนคุณออกจากระบบ</p>
      <button type="button" class="acct-main" data-act="mine">ของฉัน รวมเข้าบัญชี</button>
      <button type="button" data-act="other">ของคนอื่น เก็บแยกไว้</button>
      <p class="acct-msg" role="status"></p>`,
    in: () => `<h2 id="login-title">บัญชีของคุณ</h2>
      <p class="acct-who"></p><p class="acct-saved" role="status"></p>
      <p class="acct-msg" role="status"></p>
      <button type="button" data-act="save">บันทึกตอนนี้</button>
      <button type="button" data-act="out">ออกจากระบบ</button>
      <p class="acct-small">ออกจากระบบแล้ว ความคืบหน้าจะไม่อยู่ในเครื่องนี้ แต่ยังอยู่ในบัญชี</p>
      <p class="acct-links"><button type="button" data-close>ปิด</button></p>`,
  };

  const known = () => state.status === 'in' || state.status === 'wait';
  function draw(again) {
    if (state.status === 'off') return;
    document.querySelectorAll('[data-open="login"]').forEach((b) => { b.textContent = known() ? 'บัญชีของฉัน' : 'เข้าสู่ระบบ'; });
    const line = document.getElementById('account');
    if (line) {
      if (!line.firstChild) line.append(Object.assign(document.createElement('span'), { className: 'saved' }), Object.assign(document.createElement('button'), { type: 'button', className: 'link', onclick: open }));
      line.firstChild.textContent = known() ? saved() : tag() ? 'หมดเวลาเข้าสู่ระบบ' : '';
      line.lastChild.textContent = known() ? 'บัญชีของฉัน' : 'เข้าสู่ระบบ';
    }
    const side = document.getElementById('kept-where');
    if (side) side.hidden = state.status === 'in';
    if (!dialog) return;
    const face = state.status + !!tag();
    if (again || drawn !== face) { 
      const inside = drawn && dialog.contains(document.activeElement);
      dialog.innerHTML = PANEL[state.status]();
      drawn = face;
      const title = dialog.querySelector('h2');
      title.tabIndex = -1;
      if (inside) title.focus(); // the button that was pressed is gone: a screen reader hears the new heading
    }
    if (state.status === 'out') dialog.querySelectorAll('[data-act="google"],[type=submit],[data-act="reset"]').forEach((b) => { b.disabled = !backend; });
    if (state.status === 'in') dialog.querySelector('.acct-who').textContent = state.email;
    if (known()) dialog.querySelector('.acct-saved').textContent = saved();
    note();
  }
  function ready() { say = ''; box(); draw(); connect(); } // the service is fetched now, so the Google button can open its window in the click
  function open() {
    ready();
    if (!dialog.open) dialog.showModal();
  }

  window.Account = { state, open, signOut, sync, on: (fn) => listeners.push(fn) };
  if (!service) return;

  document.addEventListener('click', (e) => { if (e.target.closest('[data-open="login"]')) ready(); }, true); // before main.js shows the box
  // a backup was restored: what it holds is merged with the account, it does not replace it
  window.addEventListener('progress:restored', async () => {
    const t = tag();
    if (!t) return;
    setTag(t.uid, {}, t.turn + 1); // at once, before any round can take the old file for the newest change
    if (running) await running;
    sync();
  });
  // another tab signed in or out: this page shows someone else's progress now
  const uidIn = (raw) => { try { return JSON.parse(raw).uid; } catch (e) { return null; } };
  window.addEventListener('storage', (e) => { if (!window.IELTS && e.key === SYNC && uidIn(e.oldValue) !== uidIn(e.newValue)) location.reload(); });
  setInterval(() => { if (state.status === 'wait' && !loading) connect(); else if (state.status === 'in' && !running && behind()) sync(); }, TICK);
  addEventListener('online', () => (loading ? sync() : tag() && connect()));
  document.addEventListener('visibilitychange', () => { if (state.status === 'in' && (document.hidden ? behind() : !studying && Date.now() - state.at > 5 * 60000)) sync(); });
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    if (user && (tag() || {}).uid !== user.uid) location.reload(); else sync(); // someone else may have signed in since
  });
  if (tag()) { state.status = 'wait'; connect(); }
  draw();
})();
