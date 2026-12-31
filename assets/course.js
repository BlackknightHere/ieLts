// The whole course as one path in lesson order: first the pretest, then four stages by skill,
// with its practice pages and its tasks from real test papers standing where their lessons are done.
// The home page (home.js) draws each stage from this as one list, in this order. A plain script, no network: it works when the files are opened straight from disk.
//
// Every lesson has a kind (Grammar, Reading, Listening, Writing, Speaking or เตรียมสอบ) and a gain:
// one line under its title on the home page that says what the learner can do after it.
//
// To release a lesson, give it its page, its number of questions and its number of clip screens:
//   lesson('02', 'title', 'Grammar', 'gain', { slug: '02-sentence-structure', questions: 16, clips: 9 })
// The page is site/lessons/<slug>.html, "questions" is the number of .q blocks on it and "clips"
// the number of clip screens (.screen[data-type="watch"]). The home page counts the questions
// answered and the clip sections watched against these two numbers. A lesson with write or speak
// tasks (.task) gives their number too, as tasks: 1, so its bar is not full before they are handed in.
// A lesson without these is listed by title only and is not a link.
//
// A lesson whose page is written but whose clip still has the trial voice also gets draft: true.
// It can be opened and studied; the home page marks it "ร่าง", and the checks (video/lint.mjs)
// let its clip be a preview build. Take draft away once the clip is built with the final voice.
//
// Practice ids (p-w0 to p-w12) are the keys of the ticks kept in the browser and in backup files.
// They came from the old week numbers; keep them as they are, or stored ticks are lost.
(function () {
  const lesson = (id, title, kind, gain, page) => ({
    type: 'lesson', id, title, kind, gain,
    slug: page ? page.slug : null,
    released: !!page,
    draft: !!(page && page.draft),
    questions: page ? page.questions : null,
    clips: page ? page.clips : null,
    tasks: page && page.tasks ? page.tasks : 0,
    note: page && page.note ? page.note : null, // one line under the gain line
  });
  // A practice page (หน้าฝึก): a page like a lesson, without a clip. Its id is 51 to 73: it names the page,
  // its recordings and its stored record, and is never shown. "tasks" is its number of write and speak tasks.
  // "skill" is what its answers count for in the learner's weak points (a lesson counts for its kind).
  const drill = (id, title, gain, page) => ({
    type: 'drill', id, title, gain, slug: page.slug, released: true, draft: false,
    questions: page.questions, tasks: page.tasks || 0, clips: 0, skill: page.skill, note: page.note || null,
  });
  // A practice task is done on paper, from a real test; the learner ticks it on the home page.
  const practice = (id, title, gain) => (gain ? { type: 'practice', id, title, gain } : { type: 'practice', id, title });

  window.COURSE = {
    pretest: practice('p-w0', 'ทดสอบก่อนเรียน', 'ข้อสอบตัวอย่างทางการ 1 ชุด จับเวลา เป็นคะแนนตั้งต้น'),
    stages: [
      { n: 1, title: 'อ่านให้ออก', skills: 'Reading กับ Grammar', goal: 'Reading ถูก 15 จาก 40', items: [
        lesson('01', 'ชนิดของคำ: เดาคำตอบก่อนหา', 'Grammar', 'ดูช่องว่างแล้วบอกได้ว่าต้องเติมคำชนิดไหน ก่อนไปหาในบทความ', {
          slug: '01-word-types', questions: 17, clips: 8,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 30 นาที',
        }),
        lesson('02', 'โครงประโยค ประธาน กริยา กรรม', 'Grammar', 'ย่อประโยคยาว 20 คำ ให้เหลือ ใคร ทำอะไร กับอะไร', {
          slug: '02-sentence-skeleton', questions: 18, clips: 9,
          note: 'เรียนทีละขั้น 30 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 35 นาที',
        }),
        drill('51', 'ศัพท์วิชาการ ชุดที่ 1', 'รู้คำที่เจอบ่อยในบทความ 25 คำ กับคู่คำเหมือน 5 คู่', { slug: '51-vocab-1', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('03', 'อ่านเร็วแบบ skim scan และหาคำสำคัญ', 'Reading', 'หาคำตอบโดยไม่อ่านทุกคำ ไปที่คำถามก่อน แล้วกวาดตาหาคำเด่น', {
          slug: '03-skim-scan-keywords', questions: 16, clips: 8,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('04', 'ข้อเติมคำ ONE WORD ONLY ครบทุกขั้น', 'Reading', 'ทำข้อเติมคำครบทุกขั้น ตั้งแต่อ่านคำสั่งจนตรวจก่อนเขียน', {
          slug: '04-gap-fill', questions: 20, clips: 9,
          note: 'เรียนทีละขั้น 30 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 20 ข้อ ใช้ราว 30 นาที',
        }),
        drill('61', 'อ่านยาว 1', 'บทความราว 450 คำ เติมประโยค โน้ต ตาราง และผังลำดับ', { slug: '61-long-reading-1', skill: 'Reading', questions: 8, note: 'ใช้ราว 30 นาที' }),
        lesson('05', 'present และ past simple', 'Grammar', 'ดูกริยาแล้วบอกได้ว่าเป็นเรื่องตอนนี้ หรือเรื่องที่จบไปแล้ว', {
          slug: '05-present-past-simple', questions: 19, clips: 8,
          note: 'เรียนทีละขั้น 29 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 19 ข้อ ใช้ราว 30 นาที',
        }),
        drill('52', 'ศัพท์วิชาการ ชุดที่ 2', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '52-vocab-2', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('06', 'perfect, continuous และ future: ดูกริยาช่วยแล้วบอกเวลา', 'Grammar', 'เจอกริยาหลายคำ แล้วบอกได้ว่าเกิดเมื่อไหร่', {
          slug: '06-perfect-continuous-future', questions: 18, clips: 8,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 30 นาที',
        }),
        lesson('07', 'ประธานกับกริยาสอดคล้อง', 'Grammar', 'หาประธานตัวจริง แล้วเลือก is, are หรือกริยาเติม s ได้ถูก', {
          slug: '07-subject-verb-agreement', questions: 19, clips: 7,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 19 ข้อ ใช้ราว 30 นาที',
        }),
        drill('53', 'ศัพท์วิชาการ ชุดที่ 3', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '53-vocab-3', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('08', 'True False Not Given', 'Reading', 'ตัดสิน TRUE, FALSE, NOT GIVEN ตามขั้นตอน', {
          slug: '08-true-false-not-given', questions: 18, clips: 7,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 35 นาที',
        }),
        practice('p-w1', 'ฝึกอ่านครั้งที่ 1: Reading 1 บทความ ไม่จับเวลา', 'เลือกบทความที่มีข้อ True False Not Given (มักเป็นบทความที่ 1) ทำข้อนั้นกับข้อเติมคำ ข้อแบบอื่นข้ามไปก่อน'),
        lesson('09', 'คำนาม พหูพจน์ a an the', 'Grammar', 'รู้ว่าคำนามตัวไหนเติม s ได้ และ a, an, the บอกอะไร', {
          slug: '09-nouns-articles', questions: 18, clips: 8,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 30 นาที',
        }),
        lesson('10', 'กลุ่มคำนามและคำหลัก', 'Grammar', 'มองกลุ่มคำนามยาว ๆ เป็นก้อนเดียว แล้วหาคำหลักของมัน', {
          slug: '10-noun-groups', questions: 18, clips: 8,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 30 นาที',
        }),
        drill('54', 'ศัพท์วิชาการ ชุดที่ 4', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '54-vocab-4', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('11', 'คำเหมือน การถอดความ และตระกูลคำ', 'Reading', 'จับคู่คำในโจทย์กับคำความหมายเดียวกันในบทความ', {
          slug: '11-synonyms-paraphrase', questions: 21, clips: 8,
          note: 'เรียนทีละขั้น 32 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 21 ข้อ ใช้ราว 35 นาที',
        }),
        lesson('12', 'Matching headings', 'Reading', 'จับใจความของย่อหน้า แล้วเลือกหัวข้อที่ตรง', {
          slug: '12-matching-headings', questions: 16, clips: 7,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 30 นาที',
        }),
        drill('62', 'อ่านยาว 2', 'บทความราว 680 คำ เลือกหัวข้อย่อหน้า True False Not Given และเติมสรุปจากรายการคำ', { slug: '62-long-reading-2', skill: 'Reading', questions: 11, note: 'ใช้ราว 40 นาที' }),
        practice('p-w2', 'ฝึกอ่านครั้งที่ 2: Reading 1 บทความ ไม่จับเวลา', 'เลือกบทความที่มีข้อเลือกหัวข้อย่อหน้า ทำข้อนั้น ข้อเติมคำ และ True False Not Given ข้อแบบอื่นข้ามไปก่อน'),
        lesson('13', 'ประโยคซับซ้อน', 'Grammar', 'อ่านประโยคหลายท่อนที่เชื่อมด้วย because, although, when', {
          slug: '13-complex-sentences', questions: 19, clips: 7,
          note: 'เรียนทีละขั้น 29 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 19 ข้อ ใช้ราว 35 นาที',
        }),
        drill('55', 'ศัพท์วิชาการ ชุดที่ 5', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '55-vocab-5', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('14', 'relative clause และคำอ้างอิง', 'Grammar', 'รู้ว่า which, who, that และ it, this, they ชี้ไปที่คำไหน', {
          slug: '14-relative-clauses', questions: 17, clips: 8,
          note: 'เรียนทีละขั้น 28 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 35 นาที',
        }),
        lesson('15', 'Multiple choice และ matching information', 'Reading', 'ทำข้อเลือกตอบ และหาว่าข้อมูลอยู่ย่อหน้าไหน', {
          slug: '15-multiple-choice', questions: 18, clips: 7,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 35 นาที',
        }),
        drill('56', 'ศัพท์วิชาการ ชุดที่ 6', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '56-vocab-6', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('16', 'Matching features sentence endings และ short answer', 'Reading', 'จับคู่ชื่อกับข้อความ ต่อท้ายประโยค และตอบสั้น', {
          slug: '16-matching-features', questions: 19, clips: 5,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 5 ช่วงสลับกับแบบฝึก 19 ข้อ ใช้ราว 40 นาที',
        }),
        drill('63', 'อ่านยาว 3 จับเวลา 20 นาที', 'บทความราว 870 คำ จับคู่ชื่อ ต่อท้ายประโยค (มีตัวเกิน) เลือกสองข้อ และเติมภาพ', { slug: '63-long-reading-3', skill: 'Reading', questions: 13, note: 'ใช้ราว 30 นาที' }),
        practice('p-w3', 'ฝึกอ่านครั้งที่ 3: Reading 1 บทความ ไม่จับเวลา', 'เลือกบทความที่ 1 หรือ 2 ทำทุกข้อ ยกเว้น Yes No Not Given ที่สอนในบท 28'),
        practice('p-w4', 'ฝึกอ่านครั้งที่ 4: Reading 1 บทความ จับเวลา 20 นาที เป้าถูก 15 จาก 40 เมื่อเทียบเต็มชุด', 'เลือกบทความที่ 1 หรือ 2 ที่ไม่มีข้อ Yes No Not Given แล้วทำทุกข้อ เป้าคือถูก 5 ข้อขึ้นไป จากราว 13 ข้อ'),
      ] },
      { n: 2, title: 'ฟังให้ทัน', skills: 'Listening', goal: 'Reading และ Listening ถูก 19 จาก 40', items: [
        lesson('17', 'Passive voice', 'Grammar', 'อ่านประโยคที่ประธานถูกกระทำ เช่น was built ได้ถูกความหมาย', {
          slug: '17-passive-voice', questions: 18, clips: 7,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 30 นาที',
        }),
        lesson('18', 'Listening ภาพรวมและการเดาคำตอบล่วงหน้า', 'Listening', 'รู้รูปแบบข้อสอบฟัง และเดาคำตอบจากโจทย์ก่อนเสียงเริ่ม', {
          slug: '18-listening-overview', questions: 15, clips: 8,
          note: 'เรียนทีละขั้น 19 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 15 ข้อ มีเสียงฟัง 1 ชุด ใช้ราว 35 นาที',
        }),
        drill('57', 'ศัพท์วิชาการ ชุดที่ 7', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '57-vocab-7', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('19', 'Part 1 ฟอร์ม ตัวเลข การสะกด', 'Listening', 'จดชื่อ ตัวเลข วันที่ และตัวสะกดใน Part 1 ให้ทัน', {
          slug: '19-part1-forms', questions: 20, clips: 6,
          note: 'เรียนทีละขั้น 16 ขั้น คลิปสั้น 6 ช่วงสลับกับแบบฝึก 20 ข้อ มีเสียงฟัง 3 ชุด ใช้ราว 40 นาที',
        }),
        drill('64', 'ฟังแล้วสะกด', 'วัน เดือน ลำดับที่ และคำที่สะกดผิดบ่อย ฟังแล้วพิมพ์', { slug: '64-spelling', skill: 'Listening', questions: 20, note: 'ใช้ราว 20 นาที' }),
        lesson('20', 'Part 2 แผนที่ แผนผัง ตัวเลือก', 'Listening', 'ตามเสียงบนแผนที่และแผนผัง และเลือกตัวเลือกใน Part 2', {
          slug: '20-part2-maps', questions: 13, clips: 7,
          note: 'เรียนทีละขั้น 15 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 13 ข้อ มีเสียงฟัง 2 ชุด ใช้ราว 35 นาที',
        }),
        lesson('21', 'การเปรียบเทียบ', 'Grammar', 'อ่านและฟังการเปรียบเทียบ more than, the most, as ... as', {
          slug: '21-comparisons', questions: 19, clips: 9,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 19 ข้อ มีเสียงฟัง 1 ชุด ใช้ราว 40 นาที',
        }),
        drill('58', 'ศัพท์วิชาการ ชุดที่ 8', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '58-vocab-8', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('22', 'ทบทวนด้วยบทพูดและตัวหลอก', 'Listening', 'ทบทวนด้วยบทพูด รู้ว่าทำไมถูก ทำไมผิด และตัวหลอกมาแบบไหน', {
          slug: '22-transcript-review', questions: 14, clips: 6,
          note: 'เรียนทีละขั้น 16 ขั้น คลิปสั้น 6 ช่วงสลับกับแบบฝึก 14 ข้อ มีเสียงฟัง 1 ชุด ใช้ราว 35 นาที',
        }),
        lesson('23', 'Part 3 สนทนากลุ่ม', 'Listening', 'ตามบทสนทนาหลายคนใน Part 3 ว่าใครเห็นด้วยกับอะไร', {
          slug: '23-part3-discussion', questions: 12, clips: 7,
          note: 'เรียนทีละขั้น 14 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 12 ข้อ มีเสียงฟัง 2 ชุด ใช้ราว 35 นาที',
        }),
        drill('65', 'ฟังเต็ม Part 1 และ Part 2', 'วิธีทำตาราง แล้วฟังฟอร์มแบบตาราง ตอบสั้น แผนที่ที่เดินขึ้นเหนือ และข้อจับคู่', { slug: '65-listening-parts-1-2', skill: 'Listening', questions: 20, note: 'ใช้ราว 30 นาที' }),
        practice('p-w5', 'ฝึกฟังครั้งที่ 1: Listening Part 1 ถึง 2 และ Reading 1 บทความจับเวลา', 'Reading เลือกบทความที่ 1 หรือ 2 ที่ไม่มีข้อ Yes No Not Given (สอนในบท 28)'),
        lesson('24', 'การแก้คำพูดและกับดักใน Part 3', 'Listening', 'จับตอนผู้พูดแก้คำพูดตัวเอง ซึ่งเป็นกับดักหลักของ Part 3', {
          slug: '24-part3-corrections', questions: 15, clips: 5,
          note: 'เรียนทีละขั้น 14 ขั้น คลิปสั้น 5 ช่วงสลับกับแบบฝึก 15 ข้อ มีเสียงฟัง 2 ชุด ใช้ราว 35 นาที',
        }),
        lesson('25', 'Preposition เวลา สถานที่ แนวโน้ม', 'Grammar', 'อ่านและใช้ in, on, at กับเวลา สถานที่ และแนวโน้มได้ถูก', {
          slug: '25-prepositions', questions: 20, clips: 8,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 20 ข้อ มีเสียงฟัง 1 ชุด ใช้ราว 35 นาที',
        }),
        lesson('26', 'Part 4 เติมโน้ตจากการบรรยาย', 'Listening', 'เติมโน้ตจากการบรรยายยาวใน Part 4 โดยตามหัวข้อย่อย', {
          slug: '26-part4-lecture', questions: 15, clips: 6,
          note: 'เรียนทีละขั้น 15 ขั้น คลิปสั้น 6 ช่วงสลับกับแบบฝึก 15 ข้อ มีเสียงฟัง 1 ชุด ใช้ราว 35 นาที',
        }),
        drill('66', 'ฟังเต็ม Part 3 และ Part 4', 'วิธีทำผังลำดับ แล้วฟังผังลำดับ เลือกสองข้อ จับคู่ เติมประโยค และเติมสรุปจากการบรรยาย', { slug: '66-listening-parts-3-4', skill: 'Listening', questions: 19, note: 'ใช้ราว 30 นาที' }),
        practice('p-w6', 'ฝึกฟังครั้งที่ 2: Listening Part 3 ถึง 4 และ Reading 1 บทความจับเวลา', 'Reading เลือกบทความที่ 1 หรือ 2 ที่ไม่มีข้อ Yes No Not Given (สอนในบท 28)'),
        lesson('27', 'แบ่งเวลา Reading 3 บทความใน 60 นาที', 'Reading', 'แบ่งเวลา 60 นาทีให้ 3 บทความ และรู้ว่าข้อไหนควรข้ามไปก่อน', {
          slug: '27-reading-timing', questions: 17, clips: 9,
          note: 'เรียนทีละขั้น 22 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 17 ข้อ มีชุดจับเวลา 1 ชุด ใช้ราว 40 นาที',
        }),
        lesson('28', 'Yes No Not Given', 'Reading', 'แยกข้อที่ถามความเห็นของผู้เขียน ออกจาก True False Not Given', {
          slug: '28-yes-no-not-given', questions: 19, clips: 7,
          note: 'เรียนทีละขั้น 29 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 19 ข้อ ใช้ราว 40 นาที',
        }),
        drill('76', 'อ่านยาว 4 จับเวลา 20 นาที', 'บทความแสดงความเห็นราว 850 คำ หาว่าข้อมูลอยู่ย่อหน้าไหน Yes No Not Given และเลือกตอบ', { slug: '76-long-reading-4', skill: 'Reading', questions: 14, note: 'ใช้ราว 35 นาที' }),
        practice('p-w7', 'ฝึกฟังครั้งที่ 3: Reading เต็ม 60 นาที และ Listening เต็มชุด เป้าถูก 19 จาก 40'),
      ] },
      { n: 3, title: 'เขียนให้ได้', skills: 'Writing', goal: 'เขียนครบ 2 Task ใน 60 นาที', items: [
        lesson('29', 'คำบอกแนวโน้มและ tense ใน Task 1', 'Writing', 'บรรยายกราฟขึ้นลงด้วยคำและ tense ที่ถูก', {
          slug: '29-trend-language', questions: 16, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ และเขียน 3 ประโยค 1 ชิ้น ใช้ราว 40 นาที',
        }),
        lesson('30', 'โครงบล็อกของ Task 1', 'Writing', 'เขียน Task 1 ตามโครงสำเร็จ ให้จบใน 20 นาที', {
          slug: '30-task1-blocks', questions: 12, clips: 7, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 23 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 12 ข้อ มีงานเขียนจับเวลา 20 นาที 1 ชิ้น ใช้ราว 55 นาที',
        }),
        lesson('31', 'Task 1 เปรียบเทียบข้อมูล', 'Writing', 'เลือกข้อมูลเด่นมาเปรียบเทียบ ไม่ไล่ทุกตัวเลข', {
          slug: '31-task1-comparing', questions: 16, clips: 9, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 29 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 16 ข้อ และงานเขียน 1 ชิ้น ใช้ราว 45 นาที',
        }),
        drill('59', 'ศัพท์วิชาการ ชุดที่ 9', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '59-vocab-9', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        drill('67', 'เขียน Task 1 เปอร์เซ็นต์และสองกราฟ', 'ทวนประโยคเปอร์เซ็นต์จากบท 31 สอนเชื่อมสองกราฟ แล้วเขียน 150 คำ และแก้ 1 ย่อหน้า', { slug: '67-task1-percentages', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 55 นาที' }),
        lesson('32', 'Task 1 กระบวนการและแผนที่', 'Writing', 'บรรยายขั้นตอนการผลิต และแผนที่ที่เปลี่ยนไป', {
          slug: '32-task1-process-map', questions: 14, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 14 ข้อ มีงานเขียน 1 ชิ้น ใช้ราว 40 นาที',
        }),
        drill('68', 'เขียน Task 1 แผนที่', 'ทวนภาพรวมกับโครงแผนที่จากบท 32 แล้วเขียน 150 คำ และแก้ 1 ย่อหน้า', { slug: '68-task1-map', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 55 นาที' }),
        drill('77', 'เขียน Task 1 ตารางและกระบวนการ', 'คำตอบตัวอย่างเต็มแบบละ 1 ชิ้น แล้วเขียนเองแบบละ 150 คำ', { slug: '77-task1-table-process', skill: 'Writing', questions: 6, tasks: 2, note: 'ใช้ราว 75 นาที แบ่งทำสองวันได้' }),
        practice('p-w8', 'ฝึกเขียนครั้งที่ 1: Task 1 จับเวลา 20 นาที และ Reading 1 บทความ', 'Task 1 เลือกโจทย์ตารางหรือกระบวนการ แล้วทำ Listening Part 1 เพิ่ม และลองคุยอังกฤษกับคนจริงราว 15 นาที ทุก 7 วัน (ตั้งแต่บทที่ 41 จะคุยถี่ขึ้น)'),
        lesson('33', 'คำเชื่อม', 'Grammar', 'เชื่อมประโยคด้วย however, therefore, in addition ให้ถูกที่', {
          slug: '33-linking-words', questions: 17, clips: 7, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 17 ข้อ มีงานเขียนย่อหน้าสั้น 1 ชิ้น ใช้ราว 40 นาที',
        }),
        lesson('34', 'ชนิดโจทย์ Task 2 และโครง 4 ย่อหน้า', 'Writing', 'แยกชนิดโจทย์ Task 2 และวางโครง 4 ย่อหน้า', {
          slug: '34-task2-types', questions: 14, clips: 6, tasks: 2, draft: true,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 6 ช่วงสลับกับแบบฝึก 14 ข้อ มีงานเขียนบทนำ 2 ชิ้น ใช้ราว 40 นาที',
        }),
        lesson('35', 'วางแผน 5 นาที', 'Writing', 'วางแผนคำตอบ Task 2 ใน 5 นาทีก่อนลงมือเขียน', {
          slug: '35-planning', questions: 12, clips: 7, tasks: 2, draft: true,
          note: 'เรียนทีละขั้น 24 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 12 ข้อ และงานเขียน 2 ชิ้น ใช้ราว 45 นาที',
        }),
        drill('60', 'ศัพท์วิชาการ ชุดที่ 10', 'รู้คำเพิ่มอีก 25 คำ กับคู่คำเหมือน 5 คู่ และทวนคำจากชุดก่อน', { slug: '60-vocab-10', skill: 'ศัพท์', questions: 20, note: 'ใช้ราว 30 นาที แบ่งทำสองวันได้' }),
        lesson('36', 'ประโยคซับซ้อนในงานเขียน', 'Writing', 'เขียนประโยคซับซ้อนให้ถูก เพื่อคะแนนไวยากรณ์', {
          slug: '36-complex-sentences-writing', questions: 16, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ มีงานเขียน 1 ชิ้น ใช้ราว 40 นาที',
        }),
        lesson('37', 'Conditionals', 'Grammar', 'ใช้ if เล่าเงื่อนไขและผลที่ตามมา', {
          slug: '37-conditionals', questions: 17, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ มีงานเขียน 4 ประโยค 1 ชิ้น ใช้ราว 35 นาที',
        }),
        lesson('38', 'Modal และการพูดแบบไม่ฟันธง', 'Grammar', 'ใช้ may, might, could พูดแบบไม่ฟันธงในงานเขียน', {
          slug: '38-modals-hedging', questions: 24, clips: 7, draft: true,
          note: 'เรียนทีละขั้น 34 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 24 ข้อ ใช้ราว 40 นาที',
        }),
        lesson('39', 'รายการตรวจข้อผิดของตัวเอง', 'Writing', 'ตรวจงานเขียนของตัวเองด้วยรายการข้อผิดที่ทำบ่อย', {
          slug: '39-error-checklist', questions: 15, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 15 ข้อ แล้วเขียน Task 2 เต็ม 1 ชิ้น ใช้ราว 85 นาที',
        }),
        drill('74', 'เรียงความ band 5 กับ band 6', 'อ่านสองฉบับที่ตอบโจทย์เดียวกัน หาว่าต่างกันตรงไหน แล้วแก้ฉบับ band 5', { slug: '74-essay-band-5-and-6', skill: 'Writing', questions: 8, tasks: 2, note: 'ใช้ราว 55 นาที' }),
        drill('69', 'เขียน Task 2 Discuss both views', 'โครง ประโยคตั้งต้น เรียงความตัวอย่าง แล้วเขียน 250 คำ และแก้ 1 ย่อหน้า', { slug: '69-task2-discuss', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 80 นาที' }),
        lesson('40', 'คำศัพท์ตามหัวข้อที่ออกบ่อย', 'Writing', 'มีคำศัพท์พร้อมใช้สำหรับหัวข้อ Task 2 ที่ออกบ่อย', {
          slug: '40-topic-vocabulary', questions: 18, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 30 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 18 ข้อ มีงานเขียน 1 ชิ้น ใช้ราว 45 นาที',
        }),
        drill('70', 'เขียน Task 2 ข้อดีข้อเสีย', 'โครง ประโยคตั้งต้น เรียงความตัวอย่าง แล้วเขียน 250 คำ และแก้ 1 ย่อหน้า', { slug: '70-task2-advantages', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 80 นาที' }),
        practice('p-w9', 'ฝึกเขียนครั้งที่ 2: Task 2 ไม่จับเวลา และ Reading 1 บทความ', 'ทำ Listening Part 2 เพิ่ม และให้คนที่เก่งอังกฤษตรวจเรียงความ 1 ชิ้น'),
        drill('71', 'เขียน Task 2 ปัญหาและทางแก้', 'โครง ประโยคตั้งต้น เรียงความตัวอย่าง แล้วเขียน 250 คำ และแก้ 1 ย่อหน้า', { slug: '71-task2-problem-solution', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 80 นาที' }),
        drill('72', 'เขียน Task 2 สองคำถาม และเรื่องนี้ดีหรือไม่ดี', 'โครงของสองแบบนี้ เรียงความตัวอย่างแบบสองคำถาม แล้วเขียน 250 คำ และแก้ 1 ย่อหน้า โจทย์ถามว่าเกิดเพราะอะไร และดีหรือไม่ดี', { slug: '72-task2-two-questions', skill: 'Writing', questions: 4, tasks: 2, note: 'ใช้ราว 80 นาที' }),
        practice('p-w10', 'ฝึกเขียนครั้งที่ 3: Task 1 และ Task 2 รวดเดียว 60 นาที และ Reading 1 บทความ', 'Task 1 เลือกแบบที่ยังไม่ได้ทำ ตารางหรือกระบวนการ ใช้ 20 นาที แล้วต่อ Task 2 อีก 40 นาที ทำ Listening Part 3 เพิ่ม และให้คนที่เก่งอังกฤษตรวจทั้งสองชิ้น'),
      ] },
      { n: 4, title: 'พูด และซ้อมเต็มชุด', skills: 'Speaking', goal: 'ถูก 23 จาก 40', items: [
        lesson('41', 'Speaking ภาพรวมและเกณฑ์ 4 ข้อ', 'Speaking', 'รู้ว่าสอบพูดมี 3 ช่วง และกรรมการให้คะแนนจากอะไร', {
          slug: '41-speaking-overview', questions: 13, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 13 ข้อ และฝึกพูด Part 1 อัดเสียง 1 ชุด ใช้ราว 35 นาที',
        }),
        lesson('42', 'Part 1 ขยายคำตอบ', 'Speaking', 'ตอบ Part 1 ให้ยาวพอดี ด้วยเหตุผลและตัวอย่าง', {
          slug: '42-part1-answers', questions: 14, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 14 ข้อ มีงานพูดอัดเสียง 1 งาน ใช้ราว 40 นาที',
        }),
        drill('75', 'ออกเสียงให้ฟังง่าย', 'เสียงท้ายคำ th, r กับ l, v กับ w และพูดเป็นกลุ่มคำ ฟังแยกเสียง แล้วอัดเสียงเทียบ', { slug: '75-pronunciation', skill: 'Speaking', questions: 21, tasks: 3, note: 'ใช้ราว 40 นาที ใส่หูฟังจะดีกว่า' }),
        lesson('43', 'Part 2 พูด 2 นาทีจากการ์ด', 'Speaking', 'พูดต่อเนื่อง 2 นาทีจากการ์ดหัวข้อ ด้วยโน้ต 1 นาที', {
          slug: '43-part2-cue-card', questions: 10, clips: 6, tasks: 2, draft: true,
          note: 'เรียนทีละขั้น 21 ขั้น คลิปสั้น 6 ช่วงสลับกับแบบฝึก 10 ข้อ มีงานพูดจากการ์ด 2 ใบ ใช้ราว 40 นาที',
        }),
        lesson('44', 'Part 3 ความเห็น เหตุผล ตัวอย่าง', 'Speaking', 'ตอบ Part 3 ให้ยาวพอด้วย 4 ท่อน ความเห็น เหตุผล ขยายเหตุผล ตัวอย่าง', {
          slug: '44-part3-opinions', questions: 10, clips: 8, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 21 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 10 ข้อ มีฝึกพูด 1 ชุด ใช้ราว 40 นาที',
        }),
        drill('73', 'พูดให้ยาวขึ้น', 'ฝึกสิ่งที่สอนในบท 43 กับ 44: การ์ด Part 2 อีก 2 ใบ (ปัจจุบัน และอนาคต) คำถามต่อท้าย และ Part 3 แบบ 4 ท่อน', { slug: '73-speak-longer', skill: 'Speaking', questions: 3, tasks: 4, note: 'ใช้ราว 40 นาที' }),
        practice('p-w11', 'ฝึกพูดครั้งที่ 1: อัดเสียงพูด Part 2 แล้วฟังตรวจ และ Reading 1 บทความ', 'ทำ Listening Part 4 เพิ่ม และคุยอังกฤษกับคนจริงต่อเนื่อง ทุก 3 ถึง 4 วัน จนถึงวันสอบ (เริ่มไว้ตั้งแต่บทที่ 41)'),
        lesson('45', 'ประโยคซับซ้อนในคำพูดและข้อผิดที่เจอบ่อย', 'Speaking', 'ใช้ประโยคซับซ้อนตอนพูด และแก้ข้อผิดที่เจอบ่อย', {
          slug: '45-speaking-accuracy', questions: 15, clips: 7, tasks: 3, draft: true,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 15 ข้อ ปิดท้ายด้วยสอบพูดครบ 3 Part ใช้ราว 55 นาที',
        }),
        lesson('46', 'กิจวัตรวันสอบ', 'เตรียมสอบ', 'รู้ว่าวันสอบต้องทำอะไร ตั้งแต่ตื่นจนเข้าห้องสอบ', {
          slug: '46-exam-day', questions: 11, clips: 7, tasks: 1, draft: true,
          note: 'เรียนทีละขั้น 21 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 11 ข้อ มีงานพูด 1 ชิ้น ใช้ราว 30 นาที',
        }),
        practice('p-w12', 'ซ้อมสอบเต็มชุด: ทำข้อสอบเต็มชุด 2 ครั้ง คนละวัน เป้า Reading ถูก 23 จาก 40'),
      ] },
    ],
  };
})();

// Closed until they are released (publish.mjs).
(function (open) {
  window.COURSE.stages.forEach((stage) => {
    stage.items = stage.items.filter((i) => i.type !== 'drill');
    stage.items.filter((i) => i.type === 'lesson' && !open.includes(i.id)).forEach((i) => Object.assign(i, { slug: null, released: false, draft: false, questions: null, clips: null, tasks: 0, note: null }));
  });
})(["01","02","03","04","05","06","07","08"]);
