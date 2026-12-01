// The whole course, week by week: the lessons and the practice tasks from real test papers.
// The home page (home.js) draws its list from this. A plain script, no network: it works when
// the files are opened straight from disk.
//
// To release a lesson, give it its page and its number of questions:
//   lesson('02', 'title', { slug: '02-sentence-structure', questions: 16 })
// The page is site/lessons/<slug>.html and "questions" is the number of .q blocks on it.
// A lesson without these is listed by title only and is not a link.
//
// A lesson whose page is written but whose clip still has the trial voice also gets draft: true.
// It can be opened and studied; the home page marks it "ร่าง", and the checks (video/lint.mjs)
// let its clip be a preview build. Take draft away once the clip is built with the final voice.
(function () {
  const lesson = (id, title, page) => ({
    type: 'lesson', id, title,
    slug: page ? page.slug : null,
    released: !!page,
    draft: !!(page && page.draft),
    questions: page ? page.questions : null,
    note: page && page.note ? page.note : null, // one line under the title
  });
  // A practice task is done on paper, from a real test; the learner ticks it on the home page.
  const practice = (id, title) => ({ type: 'practice', id, title });

  window.COURSE = {
    weeks: [
      { n: 0, title: 'วัดระดับก่อนเริ่ม', items: [
        practice('p-w0', 'ข้อสอบตัวอย่างทางการ 1 ชุด จับเวลา เป็นคะแนนตั้งต้น'),
      ] },
      { n: 1, title: 'Reading และ Grammar', items: [
        lesson('01', 'ชนิดของคำ: เดาคำตอบก่อนหา', {
          slug: '01-word-types', questions: 16,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('02', 'โครงประโยค ประธาน กริยา กรรม', {
          slug: '02-sentence-skeleton', questions: 17,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('03', 'อ่านเร็วแบบ skim scan และหาคำสำคัญ', {
          slug: '03-skim-scan-keywords', questions: 16,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('04', 'ข้อเติมคำ ONE WORD ONLY ครบทุกขั้น', {
          slug: '04-gap-fill', questions: 17,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        practice('p-w1', 'Reading 1 บทความ ไม่จับเวลา'),
      ] },
      { n: 2, title: 'Reading และ Grammar', items: [
        lesson('05', 'present และ past simple', {
          slug: '05-present-past-simple', questions: 17,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('06', 'perfect, continuous และ future: ดูกริยาช่วยแล้วบอกเวลา', {
          slug: '06-perfect-continuous-future', questions: 17,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('07', 'ประธานกับกริยาสอดคล้อง', {
          slug: '07-subject-verb-agreement', questions: 17,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('08', 'True False Not Given', {
          slug: '08-true-false-not-given', questions: 18,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 25 นาที',
        }),
        practice('p-w2', 'Reading 1 บทความ ไม่จับเวลา'),
      ] },
      { n: 3, title: 'Reading และ Grammar', items: [
        lesson('09', 'คำนาม พหูพจน์ a an the'),
        lesson('10', 'กลุ่มคำนามและคำหลัก'),
        lesson('11', 'คำเหมือน การถอดความ และตระกูลคำ'),
        lesson('12', 'Matching headings'),
        practice('p-w3', 'Reading 1 บทความ ไม่จับเวลา'),
      ] },
      { n: 4, title: 'Reading และ Grammar', items: [
        lesson('13', 'ประโยคซับซ้อน'),
        lesson('14', 'relative clause และคำอ้างอิง'),
        lesson('15', 'Multiple choice และ matching information'),
        lesson('16', 'Matching features sentence endings และ short answer'),
        practice('p-w4', 'Reading 1 บทความ จับเวลา 20 นาที เป้าถูก 15 จาก 40 เมื่อเทียบเต็มชุด'),
      ] },
      { n: 5, title: 'Listening', items: [
        lesson('17', 'Passive voice'),
        lesson('18', 'Listening ภาพรวมและการเดาคำตอบล่วงหน้า'),
        lesson('19', 'Part 1 ฟอร์ม ตัวเลข การสะกด'),
        lesson('20', 'Part 2 แผนที่ แผนผัง ตัวเลือก'),
        practice('p-w5', 'Listening Part 1 ถึง 2 และ Reading 1 บทความจับเวลา'),
      ] },
      { n: 6, title: 'Listening', items: [
        lesson('21', 'การเปรียบเทียบ'),
        lesson('22', 'ทบทวนด้วยบทพูดและตัวหลอก'),
        lesson('23', 'Part 3 สนทนากลุ่ม'),
        lesson('24', 'การแก้คำพูดและกับดักใน Part 3'),
        practice('p-w6', 'Listening Part 3 และ Reading 1 บทความจับเวลา'),
      ] },
      { n: 7, title: 'Listening', items: [
        lesson('25', 'Preposition เวลา สถานที่ แนวโน้ม'),
        lesson('26', 'Part 4 เติมโน้ตจากการบรรยาย'),
        lesson('27', 'แบ่งเวลา Reading 3 บทความใน 60 นาที'),
        lesson('28', 'Yes No Not Given'),
        practice('p-w7', 'Reading เต็ม 60 นาที และ Listening เต็มชุด เป้าถูก 19 จาก 40'),
      ] },
      { n: 8, title: 'Writing', items: [
        lesson('29', 'คำบอกแนวโน้มและ tense ใน Task 1'),
        lesson('30', 'โครงบล็อกของ Task 1'),
        lesson('31', 'Task 1 เปรียบเทียบข้อมูล'),
        lesson('32', 'Task 1 กระบวนการและแผนที่'),
        practice('p-w8', 'Task 1 จับเวลา 20 นาที และ Reading 1 บทความ'),
      ] },
      { n: 9, title: 'Writing', items: [
        lesson('33', 'คำเชื่อม'),
        lesson('34', 'ชนิดโจทย์ Task 2 และโครง 4 ย่อหน้า'),
        lesson('35', 'วางแผน 5 นาที'),
        lesson('36', 'ประโยคซับซ้อนในงานเขียน'),
        practice('p-w9', 'Task 2 ไม่จับเวลา และ Reading 1 บทความ'),
      ] },
      { n: 10, title: 'Writing', items: [
        lesson('37', 'Conditionals'),
        lesson('38', 'Modal และการพูดแบบไม่ฟันธง'),
        lesson('39', 'รายการตรวจข้อผิดของตัวเอง'),
        lesson('40', 'คำศัพท์ตามหัวข้อที่ออกบ่อย'),
        practice('p-w10', 'Task 2 จับเวลา 40 นาที และ Reading 1 บทความ'),
      ] },
      { n: 11, title: 'Speaking และซ้อมเต็มชุด', items: [
        lesson('41', 'Speaking ภาพรวมและเกณฑ์ 4 ข้อ'),
        lesson('42', 'Part 1 ขยายคำตอบ'),
        lesson('43', 'Part 2 พูด 2 นาทีจากการ์ด'),
        lesson('44', 'Part 3 ความเห็น เหตุผล ตัวอย่าง'),
        practice('p-w11', 'อัดเสียงพูด Part 2 แล้วฟังตรวจ และ Reading 1 บทความ'),
      ] },
      { n: 12, title: 'Speaking และซ้อมเต็มชุด', items: [
        lesson('45', 'ประโยคซับซ้อนในคำพูดและข้อผิดที่เจอบ่อย'),
        lesson('46', 'กิจวัตรวันสอบ'),
        practice('p-w12', 'ซ้อมเต็มชุด 2 ครั้ง คนละวัน เป้าถูก 23 จาก 40'),
      ] },
    ],
  };
})();
