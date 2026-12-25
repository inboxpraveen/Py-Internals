/* ============================================================
   PY INTERNALS: GLOSSARY.JS
   Search, topic filters and links to a single term
   ============================================================ */

'use strict';

(function () {
  const input = document.getElementById('glossarySearch');
  const empty = document.getElementById('glossaryEmpty');
  const count = document.getElementById('glossaryCount');
  const filters = [...document.querySelectorAll('.glossary-filter')];

  // Read every term once. Asking the page for the text on each keystroke made
  // the browser lay it out again for every term.
  const groups = [...document.querySelectorAll('.glossary-group')].map((el) => ({
    el,
    name: el.dataset.group,
    terms: [...el.querySelectorAll('.term')].map((term) => ({
      el: term,
      title: term.querySelector('h3').textContent.trim().toLowerCase(),
      keys: term.dataset.terms.toLowerCase().split(/\s+/),
      text: `${term.dataset.terms} ${term.textContent}`.toLowerCase().replace(/\s+/g, ' '),
    })),
  }));
  const total = groups.reduce((n, g) => n + g.terms.length, 0);
  let activeGroup = 'all';

  function applyFilter() {
    const q = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    let shown = 0;
    groups.forEach((group) => {
      const inGroup = activeGroup === 'all' || group.name === activeGroup;
      let any = false;
      group.terms.forEach((term) => {
        const match = inGroup && (!q || term.text.includes(q));
        term.el.classList.toggle('is-hidden', !match);
        if (match) { any = true; shown += 1; }
      });
      group.el.hidden = !any;
    });
    empty.hidden = shown > 0;
    count.textContent = shown === total ? `${total} terms` : shown ? `Showing ${shown} of ${total} terms` : '';
  }

  function pickGroup(name) {
    activeGroup = name;
    filters.forEach((b) => {
      const on = b.dataset.filter === name;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    applyFilter();
  }

  function wantedTerm() {
    let hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch (err) { /* a stray % sign: use it as typed */ }
    hash = hash.toLowerCase();
    if (!hash) return null;
    const terms = groups.flatMap((g) => g.terms);
    return terms.find((t) => t.el.id === hash) || terms.find((t) => t.title === hash) || terms.find((t) => t.keys.includes(hash)) || null;
  }

  /** Mark and show the term named in the address, also when a search is hiding it. */
  function openTerm() {
    document.querySelectorAll('.term.is-target').forEach((el) => el.classList.remove('is-target'));
    const term = wantedTerm();
    if (!term) return;
    if (term.el.classList.contains('is-hidden')) {
      input.value = '';
      pickGroup('all');
    }
    term.el.classList.add('is-target');
    term.el.scrollIntoView({ behavior: PJ.Core.calmMotion() ? 'auto' : 'smooth', block: 'center' });
  }

  input.addEventListener('input', applyFilter);
  filters.forEach((btn) => btn.addEventListener('click', () => pickGroup(btn.dataset.filter)));
  window.addEventListener('hashchange', openTerm);
  applyFilter();
  openTerm();
})();
