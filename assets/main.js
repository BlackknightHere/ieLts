/* The front page of all courses (main.html) and the page of the IELTS course (ielts.html). A part runs
   on the page that has its place: Note and the effects, the contact links, the menu and the login box,
   the sentence and the lesson lists from course.js, the sample clip with its chapters. */
(function () {
  'use strict';
  // Fill these in to open the contact part of the page, for example
  //   { name: 'LINE', text: '@example', href: 'https://line.me/R/ti/p/@example' }
  const CONTACTS = [];

  const WORDS = [
    ['Good', 'adj', 'Good เป็น adjective คำขยาย บอกว่านักเรียนเป็นแบบไหน'],
    ['students', 'noun', 'students เป็น noun คำนาม และเป็นประธาน คือคนที่อ่าน'],
    ['read', 'verb', 'read เป็น verb คำกริยา บอกว่าประธานทำอะไร หาคำนี้ให้เจอก่อนเสมอ'],
    ['long', 'adj', 'long เป็น adjective คำขยาย บอกว่าบทความเป็นแบบไหน'],
    ['texts', 'noun', 'texts เป็น noun คำนาม และเป็นกรรม คือสิ่งที่ถูกอ่าน'],
    ['carefully', 'adv', 'carefully เป็น adverb ขยาย read บอกว่าอ่านอย่างไร'],
  ];
  const INK = { noun: '#8EC5FF', verb: '#FFA69E', adj: '#9BE7A4', adv: '#FFE27A' };
  const CHAT = {
    all: [
      'พื้นยังไม่แน่นก็เริ่มได้ครับ เราเริ่มจากเรื่องพื้นฐานก่อน',
      'ผิดไม่เป็นไร ขอแค่รู้ว่าผิดเพราะอะไร',
      'ตอนนี้เปิดคอร์ส IELTS แล้ว เลื่อนลงไปดูได้เลยครับ',
    ],
    ielts: [
      'บทแรกเริ่มจากชนิดของคำครับ พื้นยังไม่แน่นก็เริ่มได้',
      'ผิดไม่เป็นไร ขอแค่รู้ว่าผิดเพราะอะไร',
      'อ่านยาวไม่ไหว ให้หากริยาก่อน ที่เหลือจะง่ายขึ้นเยอะ',
      'หูใหญ่ขนาดนี้ เรื่อง Listening ไว้ใจผมได้ครับ',
    ],
  };
  // the part of the picture that stands for each stage: eyes, ear, trunk, mouth (x, y, width, height)
  const LOOK = { 1: '180,100,280,280', 2: '398,96,262,262', 3: '40,285,270,270', 4: '312,262,170,170' };
  const WHAT = {
    1: 'ชนิดของคำ โครงประโยค และ grammar ที่ใช้อ่าน แล้วทำโจทย์ Reading เกือบทุกแบบ',
    2: 'ฟังครบสี่ Part หลายสำเนียง แล้วกลับมาฝึกอ่านให้ทันเวลา กับโจทย์ Yes No Not Given',
    3: 'Task 1 กับ Task 2 ตั้งแต่ประโยคแรกจนเขียนเต็มเรื่อง มีคำตอบตัวอย่างให้เทียบ',
    4: 'ตอบครบสาม Part อัดเสียงตัวเองฟัง แล้วเตรียมตัวสำหรับวันสอบ',
  };
  const CHAPTERS = [
    [10.1, 'ประโยค 25 คำ เหลือแค่สามคำ'],
    [37.3, 'หากริยาหลักก่อนเสมอ'],
    [96.9, 'ใครเป็นคนทำ'],
    [124.8, 'ทำกับอะไร'],
    [159.7, 'ถึงตาคุณลองบ้าง'],
    [250.3, 'จุดที่คนพลาดกันบ่อย'],
  ];

  const $ = (id) => document.getElementById(id);
  const make = (tag, props, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
  const store = { // a browser that refuses to keep data must not stop the page
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* the choice lasts for this visit */ } },
  };

  // Each part of the page stands alone: one that fails (a file that did not load) leaves the others working.
  const part = (draw) => { try { draw(); } catch (e) { console.error(e); } };

  /* ---------- contact, menu, login ---------- */
  if ($('contact-list')) part(function contact() {
    for (const c of CONTACTS) $('contact-list').append(make('li', {}, make('a', { className: 'btn dark', href: c.href, textContent: `${c.name} ${c.text}` })));
    $('contact-list').hidden = !CONTACTS.length;
    $('contact-empty').hidden = !!CONTACTS.length;
  });

  document.documentElement.classList.add('js'); // from here on the phone menu may fold: something can open it
  const nav = $('nav'), menu = $('menu');
  const openMenu = (open) => { nav.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); };
  menu.addEventListener('click', () => openMenu(!nav.classList.contains('open')));
  nav.addEventListener('click', (e) => { if (e.target.closest('a,button')) openMenu(false); });
  document.querySelector('[data-open="login"]').addEventListener('click', () => $('login').showModal());
  $('login').addEventListener('click', (e) => { if (e.target === $('login') || e.target.closest('[data-close]')) $('login').close(); });
  // the menu that held the button has closed on a phone, so the keyboard goes to the menu's own button
  $('login').addEventListener('close', () => { if (menu.offsetParent) menu.focus(); });

  /* ---------- hero ---------- */
  part(function hero() {
    const hero = $('hero'), note = $('note'), bubble = $('bubble'), pause = $('pause');
    const sentence = $('sentence');
    let him = { look() {} }, effects = { still() {} }; // the page works without the drawing and without the effects
    part(() => {
      note.innerHTML = Mascot.svg();
      note.firstChild.setAttribute('aria-hidden', 'true');
      him = Mascot.bring(note.firstChild);
    });
    part(() => { effects = Effects.start(hero); });
    const chosen = () => { const kept = store.get('ielts.main.still'); return kept === null ? matchMedia('(prefers-reduced-motion: reduce)').matches : kept === '1'; };
    let still = chosen();
    let demo = []; // timers of the opening, dropped as soon as the visitor does something

    const words = !sentence ? [] : WORDS.map(([text, kind, tells]) => {
      const b = make('button', { type: 'button', className: 'word w-' + kind, textContent: text });
      const show = () => { stopDemo(); mark(b); };
      b.addEventListener('pointerenter', show);
      b.addEventListener('focus', show);
      b.addEventListener('click', show);
      b.kind = kind;
      b.tells = tells;
      return b;
    });
    words.forEach((b, i) => sentence.append(b, i === words.length - 1 ? '.' : ' '));

    function mark(b) {
      if (b.classList.contains('on') && bubble.textContent === b.tells) return;
      b.classList.add('on');
      bubble.textContent = b.tells;
      note.querySelectorAll('.m-ink').forEach((p) => p.setAttribute('fill', INK[b.kind]));
      if (!still) { const r = b.getBoundingClientRect(); him.look({ x: r.left + r.width / 2, y: r.top + r.height / 2 }); }
    }
    function stopDemo() {
      if (!demo.length) return;
      demo.forEach(clearTimeout);
      demo = [];
      words.forEach((b) => b.classList.remove('on'));
    }
    // The opening: he marks the three words that hold the sentence together, once.
    function playDemo() {
      const core = [words[1], words[2], words[4]];
      demo = core.map((b, i) => setTimeout(() => mark(b), 900 + i * 1500));
      demo.push(setTimeout(() => { demo = []; bubble.textContent = 'students read texts แค่สามคำนี้ก็ได้ใจความแล้ว'; him.look(null); }, 900 + 3 * 1500 + 700));
    }

    let chat = 0;
    note.addEventListener('click', () => {
      stopDemo();
      const lines = sentence ? CHAT.ielts : CHAT.all;
      bubble.textContent = lines[chat++ % lines.length];
      if (still) return;
      note.classList.remove('hi');
      void note.offsetWidth; // starts the ears again on a second click
      note.classList.add('hi');
    });
    note.addEventListener('animationend', (e) => { if (e.animationName === 'flap') note.classList.remove('hi'); });
    hero.addEventListener('pointermove', (e) => { if (!still && !demo.length && e.pointerType !== 'touch') him.look({ x: e.clientX, y: e.clientY }); });
    hero.addEventListener('pointerleave', () => { if (!demo.length) him.look(null); });

    function setStill(value) {
      still = value;
      document.documentElement.classList.toggle('still', still);
      effects.still(still);
      pause.textContent = still ? 'เปิดการเคลื่อนไหว' : 'หยุดการเคลื่อนไหว';
      if (still) { stopDemo(); him.look(null); }
    }
    pause.addEventListener('click', () => { setStill(!still); store.set('ielts.main.still', still ? '1' : '0'); });
    setStill(still);
    if (!still && sentence) playDemo();

    // Someone who has begun goes back to the study page, which knows what is done and what comes next.
    let greeted = false;
    const first = { words: $('start').textContent, href: $('start').getAttribute('href'), hello: bubble.textContent };
    function greet() {
      const record = (key) => { try { const v = JSON.parse(store.get(key)); return v && typeof v === 'object' ? v : {}; } catch { return {}; } };
      let begun = false;
      try { begun = Object.keys(localStorage).some((k) => /^ielts\.(lesson|flow)\./.test(k)); } catch { /* no storage: a new visitor */ }
      if (begun) { $('start').textContent = 'กลับไปห้องเรียน IELTS'; $('start').href = 'index.html'; }
      // straight to the page studied last, while it is not finished (a page that was started over has nothing in it)
      const { id } = record('ielts.last'), page = COURSE.stages.flatMap((s) => s.items).find((i) => i.id === id && i.slug);
      const kept = page ? record('ielts.lesson.' + id) : {}, seen = page ? record('ielts.flow.' + id) : {};
      if (page && kept.done !== true && (Object.keys(kept.answers || {}).length || Object.keys(kept.tasks || {}).length || Object.keys(seen.watched || {}).length)) {
        $('start').textContent = page.type === 'drill' ? 'ฝึกต่อจากที่ค้างไว้' : `เรียนต่อ บทที่ ${+id}`;
        $('start').href = `lessons/${page.slug}.html`;
      }
      const { name } = record('ielts.profile');
      if (typeof name === 'string' && name.trim() && !greeted) { greeted = true; bubble.textContent = `สวัสดีครับ คุณ${name.trim().slice(0, 40).replace(/^คุณ\s*(?=[ก-ฮเ-ไA-Za-z])/, '')} กดที่ตัวผมได้นะ เดี๋ยวเล่าให้ฟัง`; }
    }
    greet();
    // Someone signed in or out: the page speaks to them, or to nobody again.
    addEventListener('account:applied', () => {
      $('start').textContent = first.words;
      $('start').setAttribute('href', first.href);
      if (greeted) { greeted = false; bubble.textContent = first.hello; }
      greet();
    });
    // The Back button may bring the page as it was left; what was chosen or begun since then counts.
    addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      greet();
      if (chosen() !== still) setStill(!still);
    });
  });

  /* ---------- courses ---------- */
  part(function numbers() {
    const course = window.COURSE;
    const items = course.stages.flatMap((s) => s.items);
    const questions = items.reduce((sum, i) => sum + (i.questions || 0), 0);
    const lessons = items.filter((i) => i.type === 'lesson'), open = lessons.filter((l) => l.released).length;
    const put = (name, value) => { document.querySelector(`[data-count="${name}"]`).textContent = value.toLocaleString('en-US'); };
    put('lessons', open < lessons.length ? `เปิดแล้ว ${open} จาก ${lessons.length}` : lessons.length);
    put('questions', Math.floor(questions / 100) * 100);
  });

  if ($('course-list')) part(function lessonLists() {
    for (const stage of window.COURSE.stages) {
      const lessons = stage.items.filter((i) => i.type === 'lesson'), drills = stage.items.filter((i) => i.type === 'drill').length;
      const link = (i) => 'lessons/' + i.slug + '.html';
      const list = make('ul', {}, ...lessons.filter((l) => l.slug).map((l) => make('li', {},
        make('a', { href: link(l) }, make('b', { textContent: String(+l.id) }), make('span', { textContent: l.title })))));
      const open = lessons.filter((l) => l.slug), all = open.length === lessons.length;
      $('course-list').append(make('li', {},
        make('span', { className: 'look' }, make('img', { src: `assets/mascot.svg#svgView(viewBox(${LOOK[stage.n]}))`, alt: '', width: 300, height: 300 })),
        make('h3', { textContent: stage.title }),
        make('p', { className: 'skill', textContent: stage.skills }),
        make('p', { className: 'what', textContent: WHAT[stage.n] }),
        make('p', { textContent: (all ? '' : open.length ? `เปิดแล้ว ${open.length} จาก ` : 'ยังไม่เปิด มี ') + `${lessons.length} บทเรียน` + (drills ? ` และแบบฝึก ${drills} ชุด` : '') }),
        ...(open.length ? [make('details', {}, make('summary', { textContent: 'ดูรายชื่อบทเรียน' }), list),
          make('a', { className: 'btn dark', href: link(open[0]), textContent: `เริ่มที่บท ${+open[0].id}` })] : [])));
    }
  });

  /* ---------- sample clip ---------- */
  if ($('clip')) part(function clip() {
    const clip = $('clip');
    const chapters = CHAPTERS.map(([at, title]) => {
      const b = make('button', { type: 'button' }, make('span', { textContent: title }),
        make('time', { textContent: `${Math.floor(at / 60)}:${String(Math.floor(at % 60)).padStart(2, '0')}` }));
      b.addEventListener('click', () => {
        const go = () => { clip.currentTime = at; };
        if (clip.readyState) go(); else clip.addEventListener('loadedmetadata', go, { once: true });
        clip.play().catch(() => { /* the browser wants its own play button pressed: it is on the clip */ });
      });
      $('chapters').append(make('li', {}, b));
      return b;
    });
    clip.addEventListener('timeupdate', () => {
      const now = CHAPTERS.findLastIndex(([at]) => clip.currentTime >= at - 0.05);
      chapters.forEach((b, i) => (i === now ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    });
  });
})();
