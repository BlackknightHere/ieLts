/* Loaded in the head, before anything is drawn: a course opens as a circle that grows from the place
   where its card was pressed. Browsers that cannot do this between two pages just open the page. */
(function () {
  'use strict';
  const KEY = 'ielts.main.opened';
  let at = null;
  document.addEventListener('click', (e) => {
    at = null; // a click that opens a new tab, or goes elsewhere, leaves no place behind
    const card = e.target.closest('a.offer');
    if (!card || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const r = card.getBoundingClientRect(), key = !e.clientX && !e.clientY;
    at = { x: key ? r.left + r.width / 2 : e.clientX, y: key ? r.top + r.height / 2 : e.clientY };
  });
  addEventListener('pageswap', (e) => {
    if (!e.viewTransition) return;
    if (document.documentElement.classList.contains('still')) {
      e.viewTransition.ready.catch(() => { /* skipped, as asked */ });
      e.viewTransition.skipTransition();
      return;
    }
    try { if (at) sessionStorage.setItem(KEY, JSON.stringify(at)); } catch { /* the page fades in instead */ }
    at = null;
  });
  addEventListener('pagereveal', (e) => {
    let from = null;
    try { from = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch { /* no circle */ }
    if (!e.viewTransition || !from) return;
    const root = document.documentElement;
    root.classList.add('opening');
    e.viewTransition.ready.then(() => {
      const far = Math.hypot(Math.max(from.x, innerWidth - from.x), Math.max(from.y, innerHeight - from.y));
      root.animate({ clipPath: [`circle(0 at ${from.x}px ${from.y}px)`, `circle(${far}px at ${from.x}px ${from.y}px)`] },
        { duration: 650, easing: 'cubic-bezier(.6,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
    }).catch(() => { /* skipped */ });
    e.viewTransition.finished.finally(() => root.classList.remove('opening'));
  });
})();
