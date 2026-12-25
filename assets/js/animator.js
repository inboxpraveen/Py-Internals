/* ============================================================
   PY INTERNALS: ANIMATOR.JS
   Step-based animation engine: autoplay, pause, step forward/back,
   speed control, step dots, progress tracking
   ============================================================ */

'use strict';

window.PJ = window.PJ || {};

/**
 * PJ.Animator
 * -----------
 * Usage:
 *   const anim = new PJ.Animator({
 *     steps: [ ...stepDefinitions ],
 *     onStep: (step, index, total) => { ... render step ... },
 *     onComplete: () => { ... },
 *     containerId: 'my-stage',
 *   });
 *   anim.mount();  // wire up controls
 */
PJ.Animator = class {

  /**
   * @param {Object} options
   * @param {Array}  options.steps           - Array of step objects
   * @param {Function} options.onStep        - Called with (step, index, total)
   * @param {Function} [options.onComplete]  - Called when last step reached
   * @param {Function} [options.onReset]     - Called when reset
   * @param {string}  [options.containerId]  - ID of wrapper element
   * @param {number}  [options.defaultSpeed] - Default ms between steps (800)
   * @param {string}  [options.keys]         - 'visible' (default): keys work while the lab is on
   *                                           screen. 'focus': only once the reader is inside it.
   */
  constructor(options) {
    this.steps         = options.steps || [];
    this.onStep        = options.onStep;
    this.onComplete    = options.onComplete || (() => {});
    this.onReset       = options.onReset    || (() => {});
    this.containerId   = options.containerId;
    this.speed         = options.defaultSpeed ?? 800;
    this.keys          = options.keys || 'visible';

    this._currentIndex = -1;
    this._playing      = false;
    this._timer        = null;
    this._container    = null;

    // DOM element refs (populated in mount())
    this._els = {};
  }

  // ── Mount ─────────────────────────────────────────────────
  mount() {
    const root = this.containerId
      ? document.getElementById(this.containerId)
      : document;

    if (!root) {
      console.warn('[PJ.Animator] Container not found:', this.containerId);
      return this;
    }

    this._container = root;

    if (PJ.Animator._active && PJ.Animator._active !== this) {
      PJ.Animator._active.unmount();
    }
    PJ.Animator._active = this;

    // Wire controls
    this._els.playBtn   = root.querySelector('[data-action="play"]');
    this._els.prevBtn   = root.querySelector('[data-action="prev"]');
    this._els.nextBtn   = root.querySelector('[data-action="next"]');
    this._els.resetBtn  = root.querySelector('[data-action="reset"]');
    this._els.speedSel  = root.querySelector('[data-action="speed"]');
    this._els.counter   = root.querySelector('[data-role="step-counter"]');
    this._els.track     = root.querySelector('[data-role="step-track"]');

    this._handlers = {
      play:  () => this.togglePlay(),
      prev:  () => this.prev(),
      next:  () => this.next(),
      reset: () => this.reset(),
      speed: (e) => { this.speed = parseInt(e.target.value, 10); },
      key:   (e) => this._handleKey(e),
      // A hidden tab would play on and leave the reader several steps ahead.
      hide:  () => { if (document.hidden) this.pause(); },
      // Safari does not focus a button when it is clicked, and with keys: 'focus'
      // that would leave the arrows dead.
      click: (e) => { if (this.keys === 'focus') e.target.closest('button')?.focus({ preventScroll: true }); },
    };

    this._els.playBtn?.addEventListener('click',  this._handlers.play);
    this._els.prevBtn?.addEventListener('click',  this._handlers.prev);
    this._els.nextBtn?.addEventListener('click',  this._handlers.next);
    this._els.resetBtn?.addEventListener('click', this._handlers.reset);
    this._els.speedSel?.addEventListener('change', this._handlers.speed);
    root.addEventListener('click', this._handlers.click);
    document.addEventListener('keydown', this._handlers.key);
    document.addEventListener('visibilitychange', this._handlers.hide);

    // Build step track dots
    this._buildTrack();

    // Initialise state
    this._updateControls();

    // Show first step immediately
    this.goTo(0);

    return this;
  }

  // ── Track Dots ────────────────────────────────────────────
  _buildTrack() {
    const track = this._els.track;
    if (!track) return;

    track.innerHTML = '';
    this.steps.forEach((step, i) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'step-track__dot';
      const label = String(step.title || `Step ${i + 1}`).replace(/<[^>]+>/g, '');
      dot.title = label;
      dot.setAttribute('aria-label', `Step ${i + 1}: ${label}`);
      dot.addEventListener('click', () => this.goTo(i));

      if (i < this.steps.length - 1) {
        const line = document.createElement('span');
        line.className = 'step-track__line';
        track.appendChild(dot);
        track.appendChild(line);
      } else {
        track.appendChild(dot);
      }
    });
  }

  _updateTrack() {
    const dots = this._els.track?.querySelectorAll('.step-track__dot');
    if (!dots) return;

    dots.forEach((dot, i) => {
      dot.classList.remove('active', 'visited');
      if (i === this._currentIndex) {
        dot.classList.add('active');
        dot.setAttribute('aria-current', 'step');
      } else {
        dot.removeAttribute('aria-current');
        if (i < this._currentIndex) dot.classList.add('visited');
      }
    });
  }

  // ── Playback Controls ────────────────────────────────────
  togglePlay() {
    this._playing ? this.pause() : this.play();
  }

  play() {
    if (this._playing) return;

    // If at end, reset before playing
    if (this._currentIndex >= this.steps.length - 1) {
      this.reset();
    }

    this._playing = true;
    this._setPlayIcon('pause');
    this._tick();
  }

  pause() {
    this._playing = false;
    clearTimeout(this._timer);
    this._setPlayIcon('play');
  }

  _tick() {
    if (!this._playing) return;
    this._timer = setTimeout(() => {
      if (this._currentIndex < this.steps.length - 1) {
        this.next();
        this._tick();
      } else {
        this.pause();
        this.onComplete();
      }
    }, this.speed);
  }

  next() {
    if (this._currentIndex < this.steps.length - 1) {
      this.goTo(this._currentIndex + 1);
    } else {
      this.pause();
    }
  }

  prev() {
    if (this._currentIndex > 0) {
      this.goTo(this._currentIndex - 1);
    }
  }

  reset() {
    this.pause();
    this.onReset();
    this.goTo(0);
  }

  unmount() {
    this.pause();
    if (this._handlers) {
      this._els.playBtn?.removeEventListener('click',  this._handlers.play);
      this._els.prevBtn?.removeEventListener('click',  this._handlers.prev);
      this._els.nextBtn?.removeEventListener('click',  this._handlers.next);
      this._els.resetBtn?.removeEventListener('click', this._handlers.reset);
      this._els.speedSel?.removeEventListener('change', this._handlers.speed);
      this._container.removeEventListener('click', this._handlers.click);
      document.removeEventListener('keydown', this._handlers.key);
      document.removeEventListener('visibilitychange', this._handlers.hide);
      this._handlers = null;
    }
    if (PJ.Animator._active === this) PJ.Animator._active = null;
  }

  /**
   * The lab only owns the keyboard while it is on screen. Otherwise Space and
   * the arrows belong to the reader, who is probably scrolling the narrative.
   */
  _labHasKeyboard() {
    const root = this._container;
    if (!root || root === document) return false;
    if (root.contains(document.activeElement)) return true;
    if (this.keys === 'focus') return false;
    const r = root.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  }

  _handleKey(e) {
    const tag = (e.target && e.target.tagName) || '';
    // BUTTON matters: quiz answers are buttons, and Space is how a keyboard user
    // picks one. Stealing it here made the quiz unanswerable without a mouse.
    if (e.target && e.target.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // The lab's own buttons keep Space and hand the arrows and R on, so the
    // keys still work after a click on Next.
    const ownButton = tag === 'BUTTON' && this._container.contains(e.target);
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A'].includes(tag) && !(ownButton && e.key !== ' ')) return;
    // A panel wide enough to scroll sideways keeps its arrows while focused.
    if (e.key.startsWith('Arrow') && e.target !== document.body && e.target.scrollWidth > e.target.clientWidth && !ownButton) return;
    if (!this._labHasKeyboard()) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      this.next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      this.prev();
    } else if (e.key === ' ') {
      e.preventDefault();
      this.togglePlay();
    } else if (e.key === 'r' || e.key === 'R') {
      this.reset();
    }
  }

  goTo(index) {
    if (index < 0 || index >= this.steps.length) return;

    this._currentIndex = index;
    const step = this.steps[index];

    // Call the user's render callback
    this.onStep(step, index, this.steps.length);

    this._updateControls();
    this._updateTrack();
    this._updateCounter();
  }

  // ── UI Updates ────────────────────────────────────────────
  _updateControls() {
    const atStart = this._currentIndex <= 0;
    const atEnd   = this._currentIndex >= this.steps.length - 1;

    // aria-disabled, not disabled, so a keyboard user who presses Next to the
    // end keeps their place. Both buttons do nothing at their end of the demo.
    this._els.prevBtn?.setAttribute('aria-disabled', atStart);
    this._els.nextBtn?.setAttribute('aria-disabled', atEnd);
  }

  _updateCounter() {
    if (!this._els.counter) return;
    const total   = this.steps.length;
    const current = this._currentIndex + 1;
    this._els.counter.textContent = `${current} / ${total}`;
  }

  _setPlayIcon(state) {
    const btn = this._els.playBtn;
    if (!btn) return;
    btn.setAttribute('aria-label', state === 'play' ? 'Play the walkthrough' : 'Pause the walkthrough');
    btn.innerHTML = state === 'play'
      ? `<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
           <path d="M3 2.5l8 4.5-8 4.5z"/>
         </svg>`
      : `<svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor">
           <rect x="2" y="2" width="4" height="10" rx="1"/>
           <rect x="8" y="2" width="4" height="10" rx="1"/>
         </svg>`;
  }

  // ── Getters ───────────────────────────────────────────────
  get currentStep()  { return this.steps[this._currentIndex]; }
  get currentIndex() { return this._currentIndex; }
  get isPlaying()    { return this._playing; }
  get totalSteps()   { return this.steps.length; }
};
