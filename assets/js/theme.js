/* ============================================================
   PY INTERNALS: THEME.JS
   Day and night. Loaded in <head>, before the stylesheets have
   painted anything, so a night reader never sees a white flash.
   ============================================================ */

'use strict';

(function () {
  /* The same key as the rest of inboxpraveen.github.io, so one choice covers
     the whole site. With nothing saved, the reader's system decides. */
  const KEY = 'pk-theme';
  const BAR = { light: '#FFE9A3', dark: '#0E1C38' };
  const root = document.documentElement;
  const system = window.matchMedia('(prefers-color-scheme: dark)');

  function saved() {
    try {
      const value = localStorage.getItem(KEY);
      return value === 'dark' || value === 'light' ? value : null;
    } catch (err) {
      return null;   // storage is blocked: follow the system
    }
  }

  function apply() {
    const theme = root.dataset.next || saved() || (system.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[theme]);
    document.querySelector('.theme-toggle')?.setAttribute('aria-pressed', String(theme === 'dark'));
  }

  apply();
  system.addEventListener('change', apply);
  window.addEventListener('storage', (e) => { if (!e.key || e.key === KEY) apply(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) apply(); });

  document.addEventListener('DOMContentLoaded', () => {
    apply();
    document.querySelector('.theme-toggle')?.addEventListener('click', () => {
      const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(KEY, theme); } catch (err) { root.dataset.next = theme; /* this page only */ }
      apply();
    });
  });
})();
