// Test file, not the real course: a course list in the shape of site/assets/course.js,
// for video/test/lint.test.mjs. Lessons 01 and 03 are released, 02 and 90 have no page yet,
// and 04 has its page but is marked as a draft.
(function () {
  const lesson = (id, released, draft = false) => ({ type: 'lesson', id, title: 'lesson ' + id, slug: released ? id + '-test' : null, released, draft, questions: released ? 1 : null, note: null });
  window.COURSE = {
    weeks: [
      { n: 1, title: 'one', items: [lesson('01', true), lesson('02', false), { type: 'practice', id: 'p-w1', title: 'practice' }] },
      { n: 2, title: 'two', items: [lesson('03', true), lesson('04', true, true), lesson('90', false)] },
    ],
  };
})();
