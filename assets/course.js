// The whole course as one path in lesson order: first the pretest, then four stages by skill,
// each ending with its practice tasks from real test papers. The home page (home.js) draws its
// list from this. A plain script, no network: it works when the files are opened straight from disk.
//
// Every lesson has a kind (Grammar, Reading, Listening, Writing, Speaking or เตรียมสอบ) and a gain:
// one line under its title on the home page that says what the learner can do after it.
//
// To release a lesson, give it its page and its number of questions:
//   lesson('02', 'title', 'Grammar', 'gain', { slug: '02-sentence-structure', questions: 16 })
// The page is site/lessons/<slug>.html and "questions" is the number of .q blocks on it.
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
    note: page && page.note ? page.note : null, // one line under the gain line
  });
  // A practice task is done on paper, from a real test; the learner ticks it on the home page.
  const practice = (id, title, gain) => (gain ? { type: 'practice', id, title, gain } : { type: 'practice', id, title });

  window.COURSE = {
    pretest: practice('p-w0', 'ทดสอบก่อนเรียน', 'ข้อสอบตัวอย่างทางการ 1 ชุด จับเวลา เป็นคะแนนตั้งต้น'),
    stages: [
      { n: 1, title: 'อ่านให้ออก', skills: 'Reading กับ Grammar', goal: 'Reading ถูก 15 จาก 40', items: [
        lesson('01', 'ชนิดของคำ: เดาคำตอบก่อนหา', 'Grammar', 'ดูช่องว่างแล้วบอกได้ว่าต้องเติมคำชนิดไหน ก่อนไปหาในบทความ', {
          slug: '01-word-types', questions: 16,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('02', 'โครงประโยค ประธาน กริยา กรรม', 'Grammar', 'ย่อประโยคยาว 20 คำ ให้เหลือ ใคร ทำอะไร กับอะไร', {
          slug: '02-sentence-skeleton', questions: 17,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('03', 'อ่านเร็วแบบ skim scan และหาคำสำคัญ', 'Reading', 'หาคำตอบโดยไม่อ่านทุกคำ ไปที่คำถามก่อน แล้วกวาดตาหาคำเด่น', {
          slug: '03-skim-scan-keywords', questions: 16,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 16 ข้อ ใช้ราว 20 นาที',
        }),
        lesson('04', 'ข้อเติมคำ ONE WORD ONLY ครบทุกขั้น', 'Reading', 'ทำข้อเติมคำครบทุกขั้น ตั้งแต่อ่านคำสั่งจนตรวจก่อนเขียน', {
          slug: '04-gap-fill', questions: 17,
          note: 'เรียนทีละขั้น 27 ขั้น คลิปสั้น 9 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('05', 'present และ past simple', 'Grammar', 'ดูกริยาแล้วบอกได้ว่าเป็นเรื่องตอนนี้ หรือเรื่องที่จบไปแล้ว', {
          slug: '05-present-past-simple', questions: 17,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('06', 'perfect, continuous และ future: ดูกริยาช่วยแล้วบอกเวลา', 'Grammar', 'เจอกริยาหลายคำ ดูคำแรกแล้วรู้ว่าเกิดเมื่อไหร่', {
          slug: '06-perfect-continuous-future', questions: 17,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 8 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('07', 'ประธานกับกริยาสอดคล้อง', 'Grammar', 'หาประธานตัวจริง แล้วเลือก is, are หรือกริยาเติม s ได้ถูก', {
          slug: '07-subject-verb-agreement', questions: 17,
          note: 'เรียนทีละขั้น 25 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 17 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('08', 'True False Not Given', 'Reading', 'ตัดสิน TRUE, FALSE, NOT GIVEN ตามขั้นตอนของพี่ภูผา', {
          slug: '08-true-false-not-given', questions: 18,
          note: 'เรียนทีละขั้น 26 ขั้น คลิปสั้น 7 ช่วงสลับกับแบบฝึก 18 ข้อ ใช้ราว 25 นาที',
        }),
        lesson('09', 'คำนาม พหูพจน์ a an the', 'Grammar', 'รู้ว่าคำนามตัวไหนเติม s ได้ และ a, an, the บอกอะไร'),
        lesson('10', 'กลุ่มคำนามและคำหลัก', 'Grammar', 'มองกลุ่มคำนามยาว ๆ เป็นก้อนเดียว แล้วหาคำหลักของมัน'),
        lesson('11', 'คำเหมือน การถอดความ และตระกูลคำ', 'Reading', 'จับคู่คำในโจทย์กับคำความหมายเดียวกันในบทความ'),
        lesson('12', 'Matching headings', 'Reading', 'จับใจความของย่อหน้า แล้วเลือกหัวข้อที่ตรง'),
        lesson('13', 'ประโยคซับซ้อน', 'Grammar', 'อ่านประโยคหลายท่อนที่เชื่อมด้วย because, although, when'),
        lesson('14', 'relative clause และคำอ้างอิง', 'Grammar', 'รู้ว่า which, who, that และ it, this, they ชี้ไปที่คำไหน'),
        lesson('15', 'Multiple choice และ matching information', 'Reading', 'ทำข้อเลือกตอบ และหาว่าข้อมูลอยู่ย่อหน้าไหน'),
        lesson('16', 'Matching features sentence endings และ short answer', 'Reading', 'จับคู่ชื่อกับข้อความ ต่อท้ายประโยค และตอบสั้น'),
        practice('p-w1', 'ฝึกอ่านครั้งที่ 1: Reading 1 บทความ ไม่จับเวลา'),
        practice('p-w2', 'ฝึกอ่านครั้งที่ 2: Reading 1 บทความ ไม่จับเวลา'),
        practice('p-w3', 'ฝึกอ่านครั้งที่ 3: Reading 1 บทความ ไม่จับเวลา'),
        practice('p-w4', 'ฝึกอ่านครั้งที่ 4: Reading 1 บทความ จับเวลา 20 นาที เป้าถูก 15 จาก 40 เมื่อเทียบเต็มชุด'),
      ] },
      { n: 2, title: 'ฟังให้ทัน', skills: 'Listening', goal: 'Reading และ Listening ถูก 19 จาก 40', items: [
        lesson('17', 'Passive voice', 'Grammar', 'อ่านประโยคที่ประธานถูกกระทำ เช่น was built ได้ถูกความหมาย'),
        lesson('18', 'Listening ภาพรวมและการเดาคำตอบล่วงหน้า', 'Listening', 'รู้รูปแบบข้อสอบฟัง และเดาคำตอบจากโจทย์ก่อนเสียงเริ่ม'),
        lesson('19', 'Part 1 ฟอร์ม ตัวเลข การสะกด', 'Listening', 'จดชื่อ ตัวเลข วันที่ และตัวสะกดใน Part 1 ให้ทัน'),
        lesson('20', 'Part 2 แผนที่ แผนผัง ตัวเลือก', 'Listening', 'ตามเสียงบนแผนที่และแผนผัง และเลือกตัวเลือกใน Part 2'),
        lesson('21', 'การเปรียบเทียบ', 'Grammar', 'อ่านและฟังการเปรียบเทียบ more than, the most, as ... as'),
        lesson('22', 'ทบทวนด้วยบทพูดและตัวหลอก', 'Listening', 'ทบทวนด้วยบทพูด รู้ว่าทำไมถูก ทำไมผิด และตัวหลอกมาแบบไหน'),
        lesson('23', 'Part 3 สนทนากลุ่ม', 'Listening', 'ตามบทสนทนาหลายคนใน Part 3 ว่าใครเห็นด้วยกับอะไร'),
        lesson('24', 'การแก้คำพูดและกับดักใน Part 3', 'Listening', 'จับตอนผู้พูดแก้คำพูดตัวเอง ซึ่งเป็นกับดักหลักของ Part 3'),
        lesson('25', 'Preposition เวลา สถานที่ แนวโน้ม', 'Grammar', 'อ่านและใช้ in, on, at กับเวลา สถานที่ และแนวโน้มได้ถูก'),
        lesson('26', 'Part 4 เติมโน้ตจากการบรรยาย', 'Listening', 'เติมโน้ตจากการบรรยายยาวใน Part 4 โดยตามหัวข้อย่อย'),
        lesson('27', 'แบ่งเวลา Reading 3 บทความใน 60 นาที', 'Reading', 'แบ่งเวลา 60 นาทีให้ 3 บทความ และรู้ว่าข้อไหนควรข้ามไปก่อน'),
        lesson('28', 'Yes No Not Given', 'Reading', 'แยกข้อที่ถามความเห็นของผู้เขียน ออกจาก True False Not Given'),
        practice('p-w5', 'ฝึกฟังครั้งที่ 1: Listening Part 1 ถึง 2 และ Reading 1 บทความจับเวลา'),
        practice('p-w6', 'ฝึกฟังครั้งที่ 2: Listening Part 3 และ Reading 1 บทความจับเวลา'),
        practice('p-w7', 'ฝึกฟังครั้งที่ 3: Reading เต็ม 60 นาที และ Listening เต็มชุด เป้าถูก 19 จาก 40'),
      ] },
      { n: 3, title: 'เขียนให้ได้', skills: 'Writing', goal: 'เขียนครบ 2 Task ใน 60 นาที', items: [
        lesson('29', 'คำบอกแนวโน้มและ tense ใน Task 1', 'Writing', 'บรรยายกราฟขึ้นลงด้วยคำและ tense ที่ถูก'),
        lesson('30', 'โครงบล็อกของ Task 1', 'Writing', 'เขียน Task 1 ตามโครงสำเร็จ ให้จบใน 20 นาที'),
        lesson('31', 'Task 1 เปรียบเทียบข้อมูล', 'Writing', 'เลือกข้อมูลเด่นมาเปรียบเทียบ ไม่ไล่ทุกตัวเลข'),
        lesson('32', 'Task 1 กระบวนการและแผนที่', 'Writing', 'บรรยายขั้นตอนการผลิต และแผนที่ที่เปลี่ยนไป'),
        lesson('33', 'คำเชื่อม', 'Grammar', 'เชื่อมประโยคด้วย however, therefore, in addition ให้ถูกที่'),
        lesson('34', 'ชนิดโจทย์ Task 2 และโครง 4 ย่อหน้า', 'Writing', 'แยกชนิดโจทย์ Task 2 และวางโครง 4 ย่อหน้า'),
        lesson('35', 'วางแผน 5 นาที', 'Writing', 'วางแผนคำตอบ Task 2 ใน 5 นาทีก่อนลงมือเขียน'),
        lesson('36', 'ประโยคซับซ้อนในงานเขียน', 'Writing', 'เขียนประโยคซับซ้อนให้ถูก เพื่อคะแนนไวยากรณ์'),
        lesson('37', 'Conditionals', 'Grammar', 'ใช้ if เล่าเงื่อนไขและผลที่ตามมา'),
        lesson('38', 'Modal และการพูดแบบไม่ฟันธง', 'Grammar', 'ใช้ may, might, could พูดแบบไม่ฟันธงในงานเขียน'),
        lesson('39', 'รายการตรวจข้อผิดของตัวเอง', 'Writing', 'ตรวจงานเขียนของตัวเองด้วยรายการข้อผิดที่ทำบ่อย'),
        lesson('40', 'คำศัพท์ตามหัวข้อที่ออกบ่อย', 'Writing', 'มีคำศัพท์พร้อมใช้สำหรับหัวข้อ Task 2 ที่ออกบ่อย'),
        practice('p-w8', 'ฝึกเขียนครั้งที่ 1: Task 1 จับเวลา 20 นาที และ Reading 1 บทความ'),
        practice('p-w9', 'ฝึกเขียนครั้งที่ 2: Task 2 ไม่จับเวลา และ Reading 1 บทความ'),
        practice('p-w10', 'ฝึกเขียนครั้งที่ 3: Task 2 จับเวลา 40 นาที และ Reading 1 บทความ'),
      ] },
      { n: 4, title: 'พูด และซ้อมเต็มชุด', skills: 'Speaking', goal: 'ถูก 23 จาก 40', items: [
        lesson('41', 'Speaking ภาพรวมและเกณฑ์ 4 ข้อ', 'Speaking', 'รู้ว่าสอบพูดมี 3 ช่วง และกรรมการให้คะแนนจากอะไร'),
        lesson('42', 'Part 1 ขยายคำตอบ', 'Speaking', 'ตอบ Part 1 ให้ยาวพอดี ด้วยเหตุผลและตัวอย่าง'),
        lesson('43', 'Part 2 พูด 2 นาทีจากการ์ด', 'Speaking', 'พูดต่อเนื่อง 2 นาทีจากการ์ดหัวข้อ ด้วยโน้ต 1 นาที'),
        lesson('44', 'Part 3 ความเห็น เหตุผล ตัวอย่าง', 'Speaking', 'ตอบ Part 3 ด้วยความเห็น เหตุผล และตัวอย่าง'),
        lesson('45', 'ประโยคซับซ้อนในคำพูดและข้อผิดที่เจอบ่อย', 'Speaking', 'ใช้ประโยคซับซ้อนตอนพูด และแก้ข้อผิดที่เจอบ่อย'),
        lesson('46', 'กิจวัตรวันสอบ', 'เตรียมสอบ', 'รู้ว่าวันสอบต้องทำอะไร ตั้งแต่ตื่นจนเข้าห้องสอบ'),
        practice('p-w11', 'ฝึกพูดครั้งที่ 1: อัดเสียงพูด Part 2 แล้วฟังตรวจ และ Reading 1 บทความ'),
        practice('p-w12', 'ซ้อมสอบเต็มชุด: ทำข้อสอบเต็มชุด 2 ครั้ง คนละวัน เป้า Reading ถูก 23 จาก 40'),
      ] },
    ],
  };
})();
