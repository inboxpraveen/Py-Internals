/* ============================================================
   PY INTERNALS: MEMORY-VIZ.JS
   Renders Python's memory model:
   - Named bindings (stack / namespace)
   - Heap objects with id(), type, value, refcount
   - Reference arrows (SVG)
   - Mutations, rebindings, GC pending states
   ============================================================ */

'use strict';

window.PJ = window.PJ || {};

/**
 * PJ.MemoryViz
 * ------------
 * Renders a snapshot of Python's memory model into a target element.
 *
 * Usage:
 *   const viz = new PJ.MemoryViz('memory-panel');
 *   viz.render(snapshot);
 *
 * Snapshot format:
 *   {
 *     frame: {
 *       name: 'global',
 *       vars: [
 *         { name: 'x', ref: 'obj-1' },           // reference to heap obj
 *         { name: 'y', value: 42, type: 'int', inline: true }, // inline display
 *       ]
 *     },
 *     heap: [
 *       {
 *         id: 'obj-1',
 *         pyId: '0x7f1234',  // simulated Python id()
 *         type: 'int',
 *         value: 42,
 *         refcount: 1,
 *         mutable: false,
 *         state: 'new' | 'normal' | 'gc' | 'mutated',
 *         items: [...],      // for list/tuple/set
 *         pairs: [...],      // for dict: [{key, val}]
 *       }
 *     ],
 *     highlight: ['obj-1'],  // IDs to highlight
 *   }
 *
 * Item and pair values take the same `type` vocabulary as objects, plus
 * `type: 'ref'` for a value that is a reference to another heap object
 * (`{ value: 'list -> 0x7f560010', type: 'ref' }`). Refs render in the amber
 * address style rather than as a quoted string.
 */
PJ.MemoryViz = class {

  constructor(containerId) {
    this._container = document.getElementById(containerId);
    this._lit = null;

    if (!this._container) {
      console.warn('[PJ.MemoryViz] Container not found:', containerId);
      return;
    }

    // Pointing at a name's address, or at an object, lights up the pair: the
    // object and every name that refers to it. Two names on one object is the
    // idea half the course turns on, and matching addresses by eye on a busy
    // step is slow. Tapping an address also scrolls its object into view.
    const box = this._container;
    box.addEventListener('mouseover', (e) => this._light(this._linkId(e.target)));
    box.addEventListener('mouseleave', () => this._light(null));
    box.addEventListener('click', (e) => {
      const ref = e.target.closest('.mem-var__ref[data-ref]');
      if (!ref) return;
      this._light(ref.dataset.ref);
      const obj = this._objectFor(ref.dataset.ref);
      if (obj) this._scrollIntoPanel(obj);
    });
    this._initMore();
  }

  // ── Main Render ───────────────────────────────────────────
  render(snapshot) {
    if (!this._container) return;

    // Clear
    this._container.innerHTML = '';

    const wrap = document.createElement('div');
    wrap.className = 'mem-canvas';

    // Stack section. Older sessions use `frame`; newer sessions can use
    // `frames` to show an actual call stack with multiple active scopes.
    if (snapshot.frames && snapshot.frames.length > 0) {
      wrap.appendChild(this._renderFrames(snapshot.frames, snapshot.highlight || []));
    } else if (snapshot.frame) {
      wrap.appendChild(this._renderFrame(snapshot.frame, snapshot.highlight || []));
    }

    // Heap section
    if (snapshot.heap && snapshot.heap.length > 0) {
      wrap.appendChild(this._renderHeap(snapshot.heap, snapshot.highlight || []));
    }

    this._container.appendChild(wrap);
    this._lit = null;
    this._updateMore();
  }

  // ── More below ────────────────────────────────────────────
  /** A button in the corner of the panel, shown while objects are out of sight below. */
  _initMore() {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'mem-more';
    more.textContent = 'More below';
    more.hidden = true;
    // Keyboard readers scroll the panel itself, so this is one tab stop fewer.
    more.tabIndex = -1;
    more.addEventListener('click', () => {
      const box = this._container;
      box.scrollBy({ top: box.clientHeight * 0.8, behavior: PJ.Core.calmMotion() ? 'auto' : 'smooth' });
    });
    this._container.after(more);
    this._more = more;
    this._container.addEventListener('scroll', () => this._updateMore(), { passive: true });
    window.addEventListener('resize', PJ.Core.debounce(() => this._updateMore(), 150));
  }

  _updateMore() {
    if (this._moreFrame) return;
    this._moreFrame = requestAnimationFrame(() => {
      this._moreFrame = 0;
      const box = this._container;
      this._more.hidden = box.scrollHeight - box.clientHeight - box.scrollTop < 24;
    });
  }

  // ── Follow the change ─────────────────────────────────────
  /**
   * Scroll the panel (never the page) so the thing this step changed is in
   * view. A busy snapshot is two or three times taller than the panel on a
   * phone, and a new object could appear below the fold with nothing to say
   * it had. Moves as little as it can, and not at all if it is already shown.
   */
  reveal() {
    const box = this._container;
    if (!box || box.scrollHeight <= box.clientHeight) return;
    const objects = [...box.querySelectorAll('.mem-obj.new-obj, .mem-obj.mutated, .mem-obj.gc-pending')];
    let changed = [...box.querySelectorAll('.mem-var.new-var, .mem-var.rebound')].concat(objects);
    if (!changed.length) changed = [...box.querySelectorAll('.mem-var.highlight, .mem-obj.id-match-highlight')];
    if (!changed.length) return;
    // Everything that changed, if it fits. A step that adds a name and its
    // object should show both. If it does not fit, the object wins: it is the
    // bigger change and usually what the step text is about.
    const rects = changed.map((el) => this._layoutRect(el));
    const span = { top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) };
    if (span.bottom - span.top <= box.clientHeight - 24) this._scrollIntoPanel(null, span);
    else this._scrollIntoPanel(objects[0] || changed[0]);
  }

  _scrollIntoPanel(el, rect) {
    const box = this._container;
    const view = box.getBoundingClientRect();
    const r = rect || this._layoutRect(el);
    const pad = 12;
    let delta = 0;
    if (r.top < view.top + pad) {
      delta = r.top - view.top - pad;
    } else if (r.bottom > view.bottom - pad) {
      // Bring the bottom edge in, but never push the top edge out.
      delta = Math.min(r.bottom - view.bottom + pad, r.top - view.top - pad);
    }
    if (Math.abs(delta) < 2) return;
    box.scrollTo({ top: box.scrollTop + delta, behavior: PJ.Core.calmMotion() ? 'auto' : 'smooth' });
  }

  /**
   * Where an element sits in the layout, in viewport coordinates. Not
   * getBoundingClientRect() on the element itself: a new object is still
   * scaled down and nudged by its entrance animation when this runs.
   */
  _layoutRect(el) {
    const canvas = this._container.querySelector('.mem-canvas');
    let top = 0;
    let node = el;
    while (node && node !== canvas) {
      top += node.offsetTop;
      node = node.offsetParent;
    }
    if (!canvas || node !== canvas) return el.getBoundingClientRect();
    const origin = canvas.getBoundingClientRect().top;
    return { top: origin + top, bottom: origin + top + el.offsetHeight };
  }

  // ── Name and object linking ───────────────────────────────
  _linkId(target) {
    const ref = target.closest && target.closest('.mem-var__ref[data-ref]');
    if (ref) return ref.dataset.ref;
    const obj = target.closest && target.closest('.mem-obj[data-obj]');
    return obj ? obj.dataset.obj : null;
  }

  _objectFor(id) {
    return [...this._container.querySelectorAll('.mem-obj[data-obj]')].find((o) => o.dataset.obj === id) || null;
  }

  _light(id) {
    if (id === this._lit) return;
    const box = this._container;
    box.querySelectorAll('.is-linked').forEach((el) => el.classList.remove('is-linked'));
    this._lit = id;
    if (!id) return;
    const names = [...box.querySelectorAll('.mem-var__ref[data-ref]')].filter((el) => el.dataset.ref === id);
    // An object that no name points at (an item inside a list, say) has
    // nothing to pair with, so pointing at it lights nothing.
    if (!names.length) return;
    names.forEach((el) => el.closest('.mem-var')?.classList.add('is-linked'));
    this._objectFor(id)?.classList.add('is-linked');
  }

  // ── Frame (namespace / stack) ─────────────────────────────
  _renderFrames(frames, highlight) {
    const section = document.createElement('div');
    section.className = 'mem-stack';

    const label = document.createElement('div');
    label.className = 'mem-section-label';
    label.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style="color:var(--clr-mem-stack);opacity:.7">
        <rect x="1" y="3" width="10" height="7" rx="1.5" opacity=".4"/>
        <rect x="3" y="1" width="6" height="3" rx="1"/>
      </svg>
      Call Stack
    `;
    section.appendChild(label);

    const displayFrames = [...frames].reverse();

    // Most sessions have one obvious active frame: the deepest call. A
    // concurrency session does not: several threads have live frames and only
    // one of them holds the GIL. So a frame may declare its own state instead.
    const anyExplicitState = frames.some((f) => f.state);

    displayFrames.forEach((frame, index) => {
      const frameEl = this._renderFrameElement(frame, highlight);
      if (frame.state) frameEl.classList.add(`mem-frame--${frame.state}`);

      const isActive = anyExplicitState
        ? frame.state === 'running'
        : index === 0 && frames.length > 1;
      if (isActive) frameEl.classList.add('mem-frame--active');

      section.appendChild(frameEl);
    });

    return section;
  }

  _renderFrame(frame, highlight) {
    const section = document.createElement('div');
    section.className = 'mem-stack';

    const label = document.createElement('div');
    label.className = 'mem-section-label';
    label.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style="color:var(--clr-mem-stack);opacity:.7">
        <rect x="1" y="3" width="10" height="7" rx="1.5" opacity=".4"/>
        <rect x="3" y="1" width="6" height="3" rx="1"/>
      </svg>
      Namespace
    `;
    section.appendChild(label);

    section.appendChild(this._renderFrameElement(frame, highlight));
    return section;
  }

  _renderFrameElement(frame, highlight) {
    const frameEl = document.createElement('div');
    frameEl.className = 'mem-frame';

    const header = document.createElement('div');
    header.className = 'mem-frame__header';
    header.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style="color:var(--clr-mem-stack)">
        <rect x="1" y="1" width="10" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="1.5"/>
        <path d="M4 4h4M4 6h3M4 8h2" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
      </svg>
      <span>${this._esc(frame.name || 'global')}</span>
      <span class="mem-frame__scope-badge">${this._esc(frame.badge || 'scope')}</span>
    `;
    frameEl.appendChild(header);

    if (!frame.vars || frame.vars.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:12px 16px;font-size:var(--fs-xs);color:var(--clr-text-3);font-style:italic';
      // A frame being torn down has no future; "yet" would promise one.
      empty.textContent = frame.state === 'unwinding' ? '(locals discarded)' : '(no variables yet)';
      frameEl.appendChild(empty);
    } else {
      frame.vars.forEach(v => {
        frameEl.appendChild(this._renderVar(v, highlight));
      });
    }

    return frameEl;
  }

  _renderVar(v, highlight) {
    const row = document.createElement('div');
    row.className = 'mem-var';
    row.dataset.varName = v.name;

    // Animation classes
    if (v.state === 'new')      row.classList.add('new-var');
    if (v.state === 'deleted')  row.classList.add('deleted');
    if (v.state === 'rebound')  row.classList.add('rebound');
    if (highlight.includes(v.ref || v.name)) row.classList.add('highlight');

    const nameEl = document.createElement('span');
    nameEl.className = 'mem-var__name';
    nameEl.textContent = v.name;

    const arrow = document.createElement('span');
    arrow.className = 'mem-var__arrow';
    arrow.innerHTML = '→';

    row.appendChild(nameEl);
    row.appendChild(arrow);

    if (v.inline) {
      // Show value directly (for simple immutable display)
      const val = document.createElement('span');
      val.className = 'mem-var__inline-val';
      val.innerHTML = this._renderValueHTML(v.value, v.type);
      row.appendChild(val);
    } else {
      // Show reference ID + type chip
      const ref = document.createElement('span');
      ref.className = 'mem-var__ref';
      ref.textContent = v.pyId || (v.ref ? `id:${v.ref.replace('obj-','')}` : '?');
      if (v.ref) ref.dataset.ref = v.ref;
      ref.title = `Points to the object at ${v.pyId || v.ref}`;

      const chip = this._makeTypeChip(v.type || '?');

      row.appendChild(chip);
      row.appendChild(ref);
    }

    return row;
  }

  // ── Heap ─────────────────────────────────────────────────
  _renderHeap(heap, highlight) {
    const section = document.createElement('div');
    section.className = 'mem-heap';

    const label = document.createElement('div');
    label.className = 'mem-section-label';
    label.innerHTML = `
      <svg width="12" height="12" viewBox="0 0 12 12" fill="currentColor" style="color:var(--clr-mem-heap);opacity:.7">
        <ellipse cx="6" cy="4" rx="5" ry="2.5" opacity=".4"/>
        <path d="M1 4v4c0 1.4 2.2 2.5 5 2.5s5-1.1 5-2.5V4" fill="none" stroke="currentColor" stroke-width="1.2"/>
      </svg>
      Heap Objects
    `;
    section.appendChild(label);

    heap.forEach(obj => {
      section.appendChild(this._renderObj(obj, highlight));
    });

    return section;
  }

  _renderObj(obj, highlight) {
    const el = document.createElement('div');
    el.className = 'mem-obj';
    el.id = `heap-${obj.id}`;
    el.dataset.obj = obj.id;
    el.classList.add(obj.mutable ? 'mutable' : 'immutable');

    if (obj.state === 'new')     el.classList.add('new-obj', 'mem-appear');
    if (obj.state === 'gc')      el.classList.add('gc-pending');
    if (obj.state === 'mutated') el.classList.add('mutated');
    if (highlight.includes(obj.id)) el.classList.add('id-match-highlight');

    // Header
    const header = document.createElement('div');
    header.className = 'mem-obj__header';
    header.innerHTML = `
      ${this._makeTypeChip(obj.type).outerHTML}
      ${this._makeMutabilityBadge(obj.mutable).outerHTML}
      <span class="mem-obj__id">${obj.pyId || obj.id}</span>
      <span class="mem-obj__refcount ${obj.refcount === 0 ? 'decreasing' : ''}"
            title="Reference count">
        refs: ${obj.refcount ?? '?'}
      </span>
    `;
    el.appendChild(header);

    // Value / items. Class, instance, method, and generator objects
    // may show a type link, a short label, and optional key/value pairs.
    const pairTypes = ['dict', 'class', 'instance', 'method', 'generator', 'iterator', 'function', 'coroutine', 'cell'];
    if (obj.type === 'list' || obj.type === 'tuple' || obj.type === 'set') {
      el.appendChild(this._renderCollectionItems(obj));
    } else {
      if (obj.value !== undefined && obj.value !== null && obj.type !== 'dict') {
        const valEl = document.createElement('div');
        valEl.className = 'mem-obj__value';
        valEl.innerHTML = this._renderValueHTML(obj.value, obj.type);
        el.appendChild(valEl);
      }
      if (obj.classRef) {
        el.appendChild(this._renderLinkRow('__class__', obj.classRef));
      }
      if (obj.bases && obj.bases.length) {
        obj.bases.forEach((base) => {
          el.appendChild(this._renderLinkRow('__bases__', base));
        });
      }
      if (obj.pairs && (pairTypes.includes(obj.type) || obj.type === 'dict')) {
        const dictLabel = obj.dictLabel || this._defaultDictLabel(obj.type);
        if (dictLabel) {
          const lab = document.createElement('div');
          lab.className = 'mem-obj__dict-label';
          lab.textContent = dictLabel;
          el.appendChild(lab);
        }
        el.appendChild(this._renderDict(obj));
      }
    }

    if (obj.note) {
      const note = document.createElement('div');
      note.className = 'mem-obj__note';
      note.textContent = obj.note;
      el.appendChild(note);
    }

    return el;
  }

  _defaultDictLabel(type) {
    if (type === 'class') return 'class namespace';
    if (type === 'instance') return 'instance __dict__';
    if (type === 'method') return 'bound method';
    if (type === 'generator' || type === 'iterator') return 'internal state';
    if (type === 'coroutine') return 'suspended state';
    if (type === 'function') return 'function attributes';
    return '';
  }

  _renderLinkRow(key, ref) {
    const row = document.createElement('div');
    row.className = 'mem-obj__link';
    const name = ref.name || ref.label || '';
    const pyId = ref.pyId || '';
    row.innerHTML = `
      <span class="mem-obj__link-key">${key}</span>
      <span class="mem-obj__link-arrow">→</span>
      <span class="mem-obj__link-val">${this._esc(name)}${pyId ? ' @ ' + this._esc(pyId) : ''}</span>
    `;
    return row;
  }

  _renderCollectionItems(obj) {
    const wrap = document.createElement('div');
    wrap.className = 'mem-obj__items';
    // A set has no positions, so its items carry no [i]: an index would
    // suggest s[0] works.
    const indexed = obj.type !== 'set';
    (obj.items || []).forEach((item, i) => {
      const cell = document.createElement('span');
      cell.className = 'mem-obj__item-cell';
      cell.innerHTML = `
        ${indexed ? `<span class="item-index">[${i}]</span>` : ''}
        ${this._renderValueHTML(item.value, item.type)}
      `;
      wrap.appendChild(cell);
    });
    return wrap;
  }

  _renderDict(obj) {
    const wrap = document.createElement('div');
    const pairs = obj.pairs || [];
    if (pairs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mem-obj__dict-empty';
      empty.textContent = '(empty)';
      wrap.appendChild(empty);
      return wrap;
    }
    pairs.forEach(pair => {
      const row = document.createElement('div');
      row.className = 'mem-obj__dict-row';
      row.innerHTML = `
        <span class="dict-key">'${this._esc(pair.key)}'</span>
        <span class="dict-colon">:</span>
        <span class="dict-val">${this._renderValueHTML(pair.value, pair.type)}</span>
      `;
      wrap.appendChild(row);
    });
    return wrap;
  }

  // ── Helper: render a value as colored HTML ────────────────
  _esc(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  _renderValueHTML(rawValue, type) {
    const value = typeof rawValue === 'boolean' ? rawValue : this._esc(rawValue);
    // A slot, dict value or attribute that points at another object. Drawn in
    // the same amber as a name's address in the frame, never in quotes. A
    // learner must be able to tell "this slot holds a string" from "this slot
    // refers to another box on this panel" at a glance.
    if (type === 'ref')   return `<span class="mem-ref-inline">${String(value).replace(/-&gt;/g, '→')}</span>`;
    if (type === 'str')   return `<span style="color:var(--clr-type-str)">'${value}'</span>`;
    if (type === 'int')   return `<span style="color:var(--clr-type-int)">${value}</span>`;
    if (type === 'float') return `<span style="color:var(--clr-type-float)">${value}</span>`;
    if (type === 'bool')  return `<span style="color:var(--clr-type-bool)">${value ? 'True' : 'False'}</span>`;
    if (type === 'none')  return `<span style="color:var(--clr-type-none)">None</span>`;
    if (type === 'function') return `<span style="color:var(--clr-type-function)">${value}</span>`;
    if (type === 'class')    return `<span style="color:var(--clr-type-class)">${value}</span>`;
    if (type === 'instance') return `<span style="color:var(--clr-type-instance)">${value}</span>`;
    if (type === 'method')   return `<span style="color:var(--clr-type-method)">${value}</span>`;
    if (type === 'generator')return `<span style="color:var(--clr-type-generator)">${value}</span>`;
    if (type === 'iterator') return `<span style="color:var(--clr-type-iterator)">${value}</span>`;
    if (type === 'coroutine')return `<span style="color:var(--clr-type-coroutine)">${value}</span>`;
    return `<span>${value}</span>`;
  }

  // ── Helper: type chip element ─────────────────────────────
  _makeTypeChip(type) {
    const el = document.createElement('span');
    el.className = `type-chip type-chip--${type}`;
    el.textContent = type;
    return el;
  }

  // ── Helper: mutability badge ──────────────────────────────
  _makeMutabilityBadge(mutable) {
    const el = document.createElement('span');
    el.className = `mutability-badge mutability-badge--${mutable ? 'mutable' : 'immutable'}`;
    el.textContent = mutable ? 'mutable' : 'immutable';
    return el;
  }

  // ── Clear ─────────────────────────────────────────────────
  clear() {
    if (this._container) this._container.innerHTML = '';
  }
};
