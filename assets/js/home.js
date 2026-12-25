/* ============================================================
   PY INTERNALS: HOME.JS
   The five-line lab at the top of the homepage. It runs on the
   same code as the session labs.
   ============================================================ */

'use strict';

(function () {
  const FIRST = '0x7f50e880';
  const SECOND = '0x7f50e9c0';

  const int = (value) => ({ value, type: 'int' });
  const name = (n, ref, state = 'normal') => ({ name: n, ref, pyId: ref === 'first' ? FIRST : SECOND, type: 'list', state });
  const list = (id, items, refcount, state = 'normal') => ({
    id, pyId: id === 'first' ? FIRST : SECOND, type: 'list', refcount, mutable: true, state, items: items.map(int),
  });
  const step = (line, title, desc, vars, heap, highlight) => ({
    title: `<code>${title}</code>`, desc, lines: [line], memory: { frame: { name: 'global', vars }, heap, highlight },
  });

  const demo = {
    code: 'a = [1, 2]\nb = a\nb.append(3)\nb = [7]\ndel a',
    steps: [
      step(1, 'a = [1, 2]', 'Python makes a list, and the name <code>a</code> points at it.',
        [name('a', 'first', 'new')], [list('first', [1, 2], 1, 'new')], ['first']),
      step(2, 'b = a', 'Nothing is copied. Two names now point at the same list.',
        [name('a', 'first'), name('b', 'first', 'new')], [list('first', [1, 2], 2)], ['first']),
      step(3, 'b.append(3)', 'The list changes in place, so <code>a</code> sees the 3 as well.',
        [name('a', 'first'), name('b', 'first')], [list('first', [1, 2, 3], 2, 'mutated')], ['first']),
      step(4, 'b = [7]', 'A new list, and <code>b</code> moves over to it. The old one stays with <code>a</code>.',
        [name('a', 'first'), name('b', 'second', 'rebound')], [list('first', [1, 2, 3], 1), list('second', [7], 1, 'new')], ['second']),
      step(5, 'del a', 'The name goes. Nothing points at the old list any more, so Python frees it.',
        [name('b', 'second')], [list('first', [1, 2, 3], 0, 'gc'), list('second', [7], 1)], []),
    ],
  };

  document.addEventListener('DOMContentLoaded', () => {
    // Space and the arrow keys keep scrolling the homepage until you are in the lab.
    PJ.Session.mount({ demos: { names: demo }, keys: 'focus' });
  });
})();
