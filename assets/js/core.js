/* ============================================================
   PY INTERNALS: CORE.JS
   App state, navigation, progress, quizzes, session boot
   ============================================================ */

'use strict';

window.PJ = window.PJ || {};

PJ.COURSE = [
  { id: '01-variables',   num: '01', title: 'Variables & Mutability',           short: 'Names, objects, mutation',     status: 'live' },
  { id: '02-functions',   num: '02', title: 'Functions, Scope & the Call Stack', short: 'Frames, LEGB, closures',      status: 'live' },
  { id: '03-lists-dicts', num: '03', title: 'Lists, Dicts & References',        short: 'Aliases, copies, nested refs', status: 'live' },
  { id: '04-classes',     num: '04', title: 'Classes & Objects',                short: 'self, __dict__, methods',      status: 'live' },
  { id: '05-iterators',   num: '05', title: 'Iterators & Generators',           short: 'iter, next, yield',            status: 'live' },
  { id: '06-decorators',  num: '06', title: 'Decorators',                       short: 'f = deco(f), wrappers, wraps', status: 'live' },
  { id: '07-gil',         num: '07', title: 'The GIL & Concurrency',            short: 'Threads, processes, asyncio',  status: 'live' },
  { id: '08-exceptions',  num: '08', title: 'Exceptions, Tracebacks & Context Managers', short: 'raise, unwind, catch, with', status: 'live' },
  { id: '09-modules',     num: '09', title: 'Modules & Imports',                short: 'import, sys.modules, __main__', status: 'live' },
  { id: '10-data-model',  num: '10', title: 'Special Methods & the Data Model', short: '__repr__, ==, hash, operators', status: 'live' },
];

PJ.Core = (function () {

  /** Finished session ids as stored: strings only, each once. Never throws. */
  function _readCompleted() {
    try {
      const saved = JSON.parse(localStorage.getItem('pj_completed') || '[]');
      if (!Array.isArray(saved)) return [];
      return [...new Set(saved.filter((id) => typeof id === 'string'))];
    } catch (err) {
      return [];
    }
  }

  /** Another tab may have finished a session since this page loaded. */
  function _syncCompleted() {
    state.completedSessions = [...new Set([..._readCompleted(), ...state.completedSessions])];
  }

  const state = {
    sidebarOpen: false,
    currentSession: null,
    completedSessions: _readCompleted(),
  };

  function init() {
    _initSidebar();
    _markCurrentSession();
    _rememberVisit();
    _initHome();
    _watchProgress();
    _initQuizzes();
    _initScrollTracking();
    _initScrollers();
    _paintSessionChrome();
  }

  function liveSessions() {
    return PJ.COURSE.filter((s) => s.status === 'live');
  }

  function sessionHref(id) {
    const path = window.location.pathname.replace(/\\/g, '/');
    if (/\/sessions\//.test(path)) return `../${id}/`;
    return `sessions/${id}/`;
  }

  function glossaryHref() {
    const path = window.location.pathname.replace(/\\/g, '/');
    if (/\/sessions\//.test(path)) return '../../glossary.html';
    return 'glossary.html';
  }

  function currentSessionId() {
    const path = window.location.pathname.replace(/\\/g, '/');
    const match = path.match(/\/sessions\/([^/]+)/);
    return match ? match[1] : null;
  }

  function _initSidebar() {
    const toggle = document.querySelector('.menu-toggle');
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.querySelector('.sidebar-overlay');

    if (!toggle || !sidebar) return;

    // The button owns its behaviour here. Inline onclick handlers used to do the
    // same thing, which toggled twice per tap and left the menu permanently shut.
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', 'sessionNav');
    if (!sidebar.id) sidebar.id = 'sessionNav';
    toggle.addEventListener('click', () => toggleSidebar());

    if (overlay) {
      overlay.addEventListener('click', () => {
        closeSidebar();
        toggle.focus();
      });
    }

    // On a phone the sidebar covers the page, so tapping a section link has to
    // dismiss it, otherwise you scroll to a heading you cannot see.
    sidebar.addEventListener('click', (e) => {
      if (e.target.closest('.sidebar__item') && state.sidebarOpen) closeSidebar();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && state.sidebarOpen) {
        closeSidebar();
        toggle.focus();
      }
    });
  }

  function toggleSidebar() {
    state.sidebarOpen ? closeSidebar() : openSidebar();
  }

  function openSidebar() {
    const sidebar = document.querySelector('.sidebar');
    sidebar?.classList.add('open');
    document.querySelector('.sidebar-overlay')?.classList.add('active');
    document.querySelector('.menu-toggle')?.setAttribute('aria-expanded', 'true');
    state.sidebarOpen = true;
    document.body.style.overflow = 'hidden';
    // Put the keyboard where the menu is. The current section is the useful
    // place to start; the first link is the fallback.
    const start = sidebar?.querySelector('.sidebar__item.active[href^="#"]') || sidebar?.querySelector('.sidebar__item');
    start?.focus({ preventScroll: true });
  }

  function closeSidebar() {
    document.querySelector('.sidebar')?.classList.remove('open');
    document.querySelector('.sidebar-overlay')?.classList.remove('active');
    document.querySelector('.menu-toggle')?.setAttribute('aria-expanded', 'false');
    state.sidebarOpen = false;
    document.body.style.overflow = '';
  }

  function _markCurrentSession() {
    const path = window.location.pathname;
    document.querySelectorAll('.sidebar__item[href]').forEach((link) => {
      const href = link.getAttribute('href');
      if (href && href !== '#' && path.includes(href.replace(/^\.\.\//, ''))) {
        link.classList.add('active');
      }
    });
  }

  function _rememberVisit() {
    const id = currentSessionId();
    if (!id) return;
    try { localStorage.setItem('pj_last', id); } catch (err) { /* ignore */ }
  }

  function _lastVisited() {
    try { return localStorage.getItem('pj_last'); } catch (err) { return null; }
  }

  function markSessionComplete(sessionId) {
    // Read before writing. Writing this page's own list back would drop
    // whatever a second tab saved in the meantime.
    _syncCompleted();
    if (!state.completedSessions.includes(sessionId)) state.completedSessions.push(sessionId);
    try {
      localStorage.setItem('pj_completed', JSON.stringify(state.completedSessions));
    } catch (err) { /* private browsing, so progress just won't persist */ }
  }

  function isSessionComplete(sessionId) {
    return state.completedSessions.includes(sessionId);
  }

  /** The first live session without a finished quiz, or null when all are done. */
  function nextIncomplete() {
    return liveSessions().find((s) => !isSessionComplete(s.id)) || null;
  }

  /** Where "Continue" goes: the session you left half done, else the next new one. */
  function _resumeTarget() {
    const last = liveSessions().find((s) => s.id === _lastVisited());
    return last && !isSessionComplete(last.id) ? last : nextIncomplete();
  }

  /** The homepage repaints when progress changes elsewhere: in another tab, or
      on a session page you came back from with the browser's back button. */
  function _watchProgress() {
    if (!document.getElementById('startCta')) return;
    const refresh = () => { _syncCompleted(); _initHome(); };
    window.addEventListener('storage', (e) => { if (!e.key || e.key.startsWith('pj_')) refresh(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
  }

  /** Safe to run again: every branch sets the whole state, not just its own part. */
  function _initHome() {
    const live = liveSessions();
    const done = live.filter((s) => isSessionComplete(s.id)).length;
    const next = nextIncomplete();
    const last = PJ.COURSE.find((s) => s.id === _lastVisited());

    const start = document.getElementById('startCta');
    if (start) {
      const target = _resumeTarget();
      const label = start.querySelector('[data-role="cta-label"]') || start;
      if (!target) {
        label.textContent = 'Read any session again';
        start.setAttribute('href', '#sessions');
      } else {
        label.textContent = done > 0 || last ? `Continue with Session ${target.num}` : `Start with Session ${target.num}`;
        start.setAttribute('href', sessionHref(target.id));
      }
    }

    const lastNote = document.getElementById('lastSessionNote');
    if (lastNote) {
      lastNote.hidden = !last;
      if (last) {
        const link = document.createElement('a');
        link.href = sessionHref(last.id);
        link.textContent = `Session ${last.num}: ${last.title}`;
        lastNote.replaceChildren('Last opened: ', link);
      }
    }

    const progress = document.getElementById('homeProgress');
    if (progress) progress.textContent = done ? `You have finished ${done} of ${live.length}.` : '';

    document.querySelectorAll('[data-session] .session-card__status').forEach((badge) => {
      const id = badge.closest('[data-session]').dataset.session;
      const isDone = isSessionComplete(id);
      const isNext = !isDone && next !== null && next.id === id;
      badge.textContent = isDone ? 'Done' : isNext ? 'Start here' : '';
      badge.classList.toggle('is-done', isDone);
      badge.classList.toggle('is-next', isNext);
    });
  }

  function homeHref() {
    const path = window.location.pathname.replace(/\\/g, '/');
    if (/\/sessions\//.test(path)) return '../../index.html';
    return 'index.html';
  }

  /** Where the quiz result sends you: the next live session, or home after the last. */
  function _afterQuiz(sessionId) {
    const live = liveSessions();
    const index = live.findIndex((s) => s.id === sessionId);
    const next = index === -1 ? null : live[index + 1];
    return next
      ? { href: sessionHref(next.id), label: `Next: Session ${next.num} &middot; ${next.title.replace(/&/g, '&amp;')}` }
      : { href: homeHref(), label: 'Back to all sessions' };
  }

  function _initQuizzes() {
    document.querySelectorAll('.quiz').forEach((quiz) => {
      const cards = [...quiz.querySelectorAll('.quiz-card')];
      let answered = 0;
      let correct = 0;

      function resetQuiz() {
        answered = 0;
        correct = 0;
        cards.forEach((card) => {
          card.classList.remove('is-answered', 'is-right', 'is-miss');
          const status = card.querySelector('.quiz-card__status');
          if (status) {
            status.hidden = true;
            status.textContent = '';
          }
          card.querySelectorAll('.quiz-option').forEach((b) => {
            b.classList.remove('is-correct', 'is-wrong');
            b.removeAttribute('aria-disabled');
          });
        });
        quiz.querySelector('.quiz-score')?.remove();
        const first = cards[0];
        if (first) {
          first.scrollIntoView({ behavior: calmMotion() ? 'auto' : 'smooth', block: 'start' });
          first.querySelector('.quiz-option')?.focus({ preventScroll: true });
        }
      }

      quiz.addEventListener('click', (e) => {
        if (e.target.closest('[data-quiz="retake"]')) resetQuiz();
      });

      const lede = quiz.querySelector('.quiz__lede');
      if (lede && !quiz.querySelector('.quiz__hint')) {
        const hint = document.createElement('p');
        hint.className = 'quiz__hint';
        hint.textContent = 'Pick the model that matches the memory diagram. The explanation appears after you choose.';
        lede.after(hint);

        const meta = document.createElement('div');
        meta.className = 'quiz__meta';
        meta.innerHTML =
          `<span>${cards.length} question${cards.length === 1 ? '' : 's'}</span>` +
          `<span>One best model each</span>` +
          `<span>No tricks</span>`;
        hint.after(meta);
      }

      cards.forEach((card, index) => {
        const q = card.querySelector('.quiz-card__q');
        if (q && !card.querySelector('.quiz-card__head')) {
          q.innerHTML = q.innerHTML.replace(/^\s*\d+\.\s*/, '');
          const head = document.createElement('div');
          head.className = 'quiz-card__head';
          head.innerHTML =
            `<span class="quiz-card__num">${index + 1}</span>` +
            `<span class="quiz-card__kind">Predict the memory</span>` +
            `<span class="quiz-card__status" hidden></span>`;
          card.insertBefore(head, q);
        }

        card.querySelectorAll('.quiz-option').forEach((btn, optIndex) => {
          if (!btn.querySelector('.quiz-option__key')) {
            const letter = String.fromCharCode(65 + optIndex);
            btn.innerHTML =
              `<span class="quiz-option__key">${letter}</span>` +
              `<span class="quiz-option__text">${btn.innerHTML}</span>`;
          }
        });

        const explain = card.querySelector('.quiz-explain');
        if (explain) {
          // Without this the verdict and the explanation (the part that actually
          // teaches) are visible only to people who can see them.
          explain.setAttribute('role', 'status');
          explain.setAttribute('aria-live', 'polite');
        }
        if (explain && !explain.querySelector('.quiz-explain__label')) {
          const label = document.createElement('span');
          label.className = 'quiz-explain__label';
          label.textContent = 'Why this is the model';
          explain.insertBefore(label, explain.firstChild);
        }

        const answer = card.dataset.answer;
        card.querySelectorAll('.quiz-option').forEach((btn) => {
          btn.addEventListener('click', () => {
            if (card.classList.contains('is-answered')) return;
            const choice = btn.dataset.choice;
            const isRight = choice === answer;
            card.classList.add('is-answered', isRight ? 'is-right' : 'is-miss');
            answered += 1;

            const status = card.querySelector('.quiz-card__status');
            if (status) {
              status.hidden = false;
              status.textContent = isRight ? 'Correct' : 'Not quite';
            }

            if (isRight) {
              correct += 1;
              btn.classList.add('is-correct');
            } else {
              btn.classList.add('is-wrong');
              const right = card.querySelector(`.quiz-option[data-choice="${answer}"]`);
              if (right) right.classList.add('is-correct');
            }
            // aria-disabled, not disabled: disabling the button the reader just
            // pressed drops focus to <body> and they have to tab back from the top.
            card.querySelectorAll('.quiz-option').forEach((b) => {
              b.setAttribute('aria-disabled', 'true');
            });

            if (answered === cards.length) {
              let score = quiz.querySelector('.quiz-score');
              if (!score) {
                score = document.createElement('div');
                score.className = 'quiz-score';
                score.setAttribute('role', 'status');
                quiz.appendChild(score);
              }
              const sessionId = quiz.dataset.session || currentSessionId();
              const perfect = correct === cards.length;
              const after = _afterQuiz(sessionId);
              score.classList.toggle('is-perfect', perfect);
              score.classList.toggle('is-partial', !perfect);
              score.innerHTML =
                `<div class="quiz-score__label">Result</div>` +
                `<h3 class="quiz-score__title">${perfect
                  ? `All ${cards.length} correct`
                  : `${correct} of ${cards.length} correct`}</h3>` +
                `<p>${perfect
                  ? 'This mental model is sticking. Move on when you can draw the same picture from memory.'
                  : 'Re-read the explanations for the ones you missed, then rewind the matching demo. This session is marked finished either way.'}</p>` +
                `<div class="quiz-score__actions">` +
                  `<a class="btn btn--primary" href="${after.href}">${after.label} &rarr;</a>` +
                  `<button type="button" class="btn btn--secondary" data-quiz="retake">Try again</button>` +
                `</div>`;

              if (sessionId) markSessionComplete(sessionId);
            }
          });
        });
      });
    });
  }

  /**
   * The reading bar and the sidebar highlight share one passive listener and at
   * most one update per frame. Page and heading positions are measured when the
   * layout changes, not on every scroll event, so scrolling never forces a layout.
   */
  function _initScrollTracking() {
    const bar = document.getElementById('readProgress');
    const links = [...document.querySelectorAll('.sidebar__item[href^="#"]')]
      .map((link) => ({ link, el: document.getElementById(link.getAttribute('href').slice(1)), top: 0 }))
      .filter((item) => item.el);
    if (!bar && !links.length) return;

    let total = 0;
    let current = null;
    let queued = false;

    function paint() {
      queued = false;
      const y = window.scrollY;
      if (bar) bar.style.transform = `scaleX(${total > 0 ? Math.min(1, y / total) : 0})`;
      let now = links[0];
      for (const item of links) if (item.top <= y + 110) now = item;
      if (now === current) return;
      current?.link.classList.remove('active');
      now?.link.classList.add('active');
      current = now;
    }

    function queue() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(paint);
    }

    function measure() {
      const y = window.scrollY;
      total = document.documentElement.scrollHeight - window.innerHeight;
      links.forEach((item) => { item.top = item.el.getBoundingClientRect().top + y; });
      queue();
    }

    links.forEach((item) => item.link.classList.remove('active'));
    window.addEventListener('scroll', queue, { passive: true });
    // Fires once at the start, then whenever the page gets taller or shorter:
    // fonts arriving, a demo step, a quiz answer, a rotated phone.
    new ResizeObserver(measure).observe(document.body);
  }

  function _paintSessionChrome() {
    const id = currentSessionId();
    if (!id) return;
    const live = liveSessions();
    const index = live.findIndex((s) => s.id === id);
    if (index === -1) return;

    document.querySelectorAll('[data-role="session-count"]').forEach((el) => {
      el.textContent = `Session ${String(index + 1).padStart(2, '0')} of ${String(live.length).padStart(2, '0')}`;
    });

    // Completion is earned by finishing the quiz (see _initQuizzes), not by
    // scrolling to the bottom, otherwise the Done badge means nothing.
  }

  /**
   * A box that scrolls has to be reachable from the keyboard, and one that does
   * not should not be an extra stop on the way through the page.
   */
  function markScrollable(el, label) {
    if (!el) return;
    const scrolls = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1;
    if (scrolls === el.hasAttribute('tabindex')) return;
    if (scrolls) {
      el.tabIndex = 0;
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', label);
    } else {
      ['tabindex', 'role', 'aria-label'].forEach((name) => el.removeAttribute(name));
    }
  }

  /** The wide tables, drawings and code blocks in the written lesson. */
  function _initScrollers() {
    const boxes = document.querySelectorAll('.scroll-x, .code-block__body, .reference-map');
    if (!boxes.length) return;
    const watcher = new ResizeObserver((entries) => entries.forEach(({ target }) => {
      markScrollable(target, target.classList.contains('code-block__body') ? 'Python code' : 'Wide content, scroll sideways');
    }));
    boxes.forEach((box) => watcher.observe(box));
  }

  /** True when the reader has asked their system for less movement. */
  function calmMotion() {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function debounce(fn, delay) {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), delay);
    };
  }

  return {
    init,
    toggleSidebar,
    openSidebar,
    closeSidebar,
    markSessionComplete,
    isSessionComplete,
    nextIncomplete,
    sessionHref,
    glossaryHref,
    homeHref,
    currentSessionId,
    calmMotion,
    markScrollable,
    debounce,
    state,
  };
})();

PJ.Session = {
  setWatch(html) {
    const el = document.getElementById('demoWatch');
    if (!el) return;
    if (!html) {
      el.hidden = true;
      el.innerHTML = '';
      return;
    }
    el.hidden = false;
    el.innerHTML = `<span class="demo-watch__label">Watch for</span><span class="demo-watch__text">${html}</span>`;
  },

  mount(options) {
    const demos = options.demos;
    const defaultDemo = options.defaultDemo || Object.keys(demos)[0];
    const defaultSpeed = options.defaultSpeed ?? 900;
    const memViz = new PJ.MemoryViz('memPanel');
    let currentAnimator = null;

    function switchDemo(demoKey) {
      const demo = demos[demoKey];
      if (!demo) return;

      document.querySelectorAll('.demo-pill').forEach((p) => {
        const isActive = p.dataset.demo === demoKey;
        p.classList.toggle('active', isActive);
        p.setAttribute('aria-selected', String(isActive));
        p.tabIndex = isActive ? 0 : -1;
      });

      PJ.Session.setWatch(demo.watch);

      const codePanel = document.getElementById('codePanel');
      PJ.Syntax.render(demo.code, codePanel);
      // A new demo starts at the top of both panels, not wherever the last one
      // happened to be scrolled.
      codePanel.scrollTop = 0;
      const memPanel = document.getElementById('memPanel');
      if (memPanel) memPanel.scrollTop = 0;
      requestAnimationFrame(() => PJ.Core.markScrollable(codePanel, 'Python code'));

      if (currentAnimator) {
        currentAnimator.pause();
        currentAnimator.unmount();
      }

      const speedSel = document.querySelector('[data-action="speed"]');
      const chosenSpeed = speedSel ? parseInt(speedSel.value, 10) : defaultSpeed;

      currentAnimator = new PJ.Animator({
        steps: demo.steps,
        containerId: 'stage',
        keys: options.keys,
        defaultSpeed: Number.isFinite(chosenSpeed) ? chosenSpeed : defaultSpeed,
        onStep(step, index) {
          PJ.Syntax.highlightLines(codePanel, step.lines || []);
          if (step.memory) {
            memViz.render(step.memory);
            memViz.reveal();
          }

          const numEl = document.getElementById('stepNum');
          const titleEl = document.getElementById('stepTitle');
          const descEl = document.getElementById('stepDesc');

          if (numEl) numEl.textContent = index + 1;
          if (titleEl) {
            titleEl.innerHTML = step.title || '';
          }
          if (descEl) descEl.innerHTML = step.desc || '';
        },
        onComplete() {
          // Reaching the last step of one demo does not finish the session. Only
          // the quiz marks it done (see _initQuizzes), or the Done badge means little.
          if (typeof options.onComplete === 'function') options.onComplete();
        },
        onReset() {
          PJ.Syntax.highlightLines(codePanel, []);
        },
      });

      currentAnimator.mount();
    }

    // Pills are wired here rather than with inline onclick attributes, so a
    // session never depends on a global function existing.
    const pills = [...document.querySelectorAll('.demo-pill')];
    pills.forEach((pill, i) => {
      pill.setAttribute('role', 'tab');
      pill.addEventListener('click', () => switchDemo(pill.dataset.demo));
      pill.addEventListener('keydown', (e) => {
        const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const nextPill = pills[(i + dir + pills.length) % pills.length];
        nextPill.focus();
        switchDemo(nextPill.dataset.demo);
      });
    });
    const selector = document.querySelector('.demo-selector');
    if (selector) selector.setAttribute('role', 'tablist');

    switchDemo(defaultDemo);
    return { switchDemo };
  },
};

document.addEventListener('DOMContentLoaded', () => PJ.Core.init());
