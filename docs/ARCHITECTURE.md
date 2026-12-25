# Architecture

Py Internals is a folder of static files. There is no server, no framework and no build step between the source and what a reader gets. This page explains how the pieces fit, so you can change one without breaking the others.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/images/architecture-dark.png">
    <img src="../assets/images/architecture.png" alt="Py Internals architecture: contributors write session.js and index.html, build_seo.py generates the metadata files, GitHub Pages serves everything, and a small JavaScript engine plays each step in the browser." width="900">
  </picture>
</p>

The diagram has three stages. A contributor **writes** a session. The reader's browser **runs** it with the shared engine. The maintainer **publishes** by regenerating the metadata files and pushing.

## 1. Write

A session lives in its own folder, `sessions/NN-topic/`, and has two files.

| File | What goes in it |
| --- | --- |
| `session.js` | A `DEMOS` object. Each demo has the Python source (`code`) and a list of `steps`. Each step has a title, a short explanation, the source lines it is about (`lines`) and one memory snapshot (`memory`). |
| `index.html` | The page shell: the hero, the written narrative, the lab markup, the quiz cards and the links to the glossary and the next session. |

A snapshot is a plain object: the frames that exist (each with its variables), the heap objects that are alive (type, value, refcount, state) and which of them to highlight. It is a teaching diagram, not a dump from a live interpreter, so addresses are stable on purpose and every number shown has been checked against real CPython. The exact format is in [IMPLEMENTATION_GUIDE.md](../IMPLEMENTATION_GUIDE.md#6-memory-snapshot-format).

Nothing is computed at runtime. A step shows only what its author wrote, which is why each one can carry a single idea.

## 2. Run

Every session loads the same four scripts, in this order, then its own `session.js`. They sit in the `<head>` with `defer`, so the browser fetches them together and runs them once the page has been read:

```html
<script defer src="../../assets/js/core.js"></script>
<script defer src="../../assets/js/syntax.js"></script>
<script defer src="../../assets/js/memory-viz.js"></script>
<script defer src="../../assets/js/animator.js"></script>
<script defer src="session.js"></script>
<script src="../../assets/js/theme.js"></script>
```

`theme.js` is on its own. It picks the day or night colours before the first paint, so it must not be deferred, and it runs the switch in the top bar. Each of the others adds one object to a shared `PJ` namespace.

| Module | Job |
| --- | --- |
| `PJ.Core` (`core.js`) | Sidebar, the reading progress bar and current-section highlight, quizzes, the Continue button on the homepage and saved progress. `PJ.Session.mount()` wires a whole lab together. |
| `PJ.Animator` (`animator.js`) | Owns time. It holds the current step index and the autoplay timer, wires the play, previous, next, reset and speed controls, and calls `onStep(step, index, total)` whenever the step changes. It also owns the keyboard (arrows, Space, R), but only while the lab is on screen, and it stops autoplay when the tab is hidden. |
| `PJ.MemoryViz` (`memory-viz.js`) | `render(snapshot)` turns one snapshot into DOM: the frames on one side, the heap objects on the other, reference links, refcount badges and the new, rebound, mutated and about-to-be-collected states. `reveal()` scrolls the panel to what the step changed. Pointing at an address lights up its object and every name that shares it. |
| `PJ.Syntax` (`syntax.js`) | Highlights Python source into numbered lines, marks the lines a step is about and scrolls the code panel (never the page) to keep them in view. |

When a session page loads, `PJ.Session.mount({ sessionId, demos, defaultDemo, defaultSpeed })` does the following:

1. creates a `PJ.MemoryViz` for the memory panel,
2. renders the chosen demo's source with `PJ.Syntax`,
3. creates a `PJ.Animator` over the demo's steps, and
4. on every step, calls `PJ.Syntax.highlightLines` with the step's `lines`, then `PJ.MemoryViz.render` and `reveal` with the step's `memory`.

The homepage uses the same call, from `home.js`, for its five-line lab.

Choosing another demo tears the animator down and repeats the same four steps. The animator and the visualiser never talk to each other directly, which is why a new kind of lesson needs new data and not a new renderer.

### What is stored on the reader's device

Three `localStorage` keys, two written by `core.js` and one by `theme.js`. Every read and write is wrapped in a `try`, so the site still works when the browser blocks storage; progress just does not persist.

- `pj_completed`: the ids of sessions whose quiz has been finished (every question answered).
- `pj_last`: the id of the session opened most recently.
- `pk-theme`: `light` or `dark`, once the reader has used the switch. The portfolio on the same address reads the same key.

A second tab picks up the first two as they change, so finishing a session in one tab never undoes what another tab saved.

There are no cookies, no accounts and no analytics, and no page asks another site for anything. A content security policy in every page makes the browser hold to that. The fonts (Anek Latin, Newsreader, JetBrains Mono, under the SIL Open Font License) are served from `assets/fonts/`, cut down to the characters the course uses. `base.css` also adjusts the system fonts shown while they load to nearly the same widths, so the text barely moves when they arrive.

### Styles

Seven stylesheets in `assets/css/`, all driven by the custom properties in `base.css`, which also declares the font faces and the night colours. A session loads six: `base`, `layout`, `components`, `memory-viz`, `animations` and `session`. The homepage, the glossary and the 404 page load the ones they need plus `pages`. No page has styles of its own.

## 3. Publish

`tools/build_seo.py` generates everything that helps a search engine, a social network or a language model find the course. It reads each page, and uses node to read each session's steps, then writes:

- the head tags, Open Graph tags and JSON-LD of every page, between the `<!-- seo:head -->` markers,
- the "all sessions" footer navigation, between the `<!-- seo:sessions-nav -->` markers,
- a share card per page in `assets/images/og/`, drawn with Pillow,
- `sitemap.xml`, `robots.txt`, `feed.xml` and `manifest.webmanifest`,
- `llms.txt` and `llms-full.txt`, the whole course as Markdown.

The output is committed, so the live site needs no build. Modified dates come from git, which means running the script twice changes nothing the second time. GitHub Pages serves the repository root as it is (`.nojekyll` switches Jekyll off).

## Design decisions

**Hand-authored snapshots, not a live interpreter.** A real interpreter would show interned ints, frame objects and details a learner is not ready for. A snapshot shows the one thing a step is about. The cost is authoring time, and the guide spends most of its length on keeping that honest.

**Plain `<script>` tags, no modules.** A contributor can open one HTML file and read what the page does. It also means the pages work when opened from disk.

**Python-level model, not C-level.** Names, objects, references and frames. Implementation details (small-int caching, the GIL) appear only where they change the mental model.

**No backend.** Progress is local. That means no sync between devices and no learning analytics, and also no outage, no accounts and nothing to secure.

**One page per session, one data file per demo.** URLs, README links and the `pj_completed` ids all depend on the folder names, so sessions are never renumbered. New topics are appended.

## Checking your changes

```bash
node tools/check_sessions.js          # demo data, links, content security policy
python tools/build_seo.py nocards     # regenerate head tags, sitemap, feed, llms files
```

Both run on GitHub for every pull request (`.github/workflows/checks.yml`). [CONTRIBUTING.md](../CONTRIBUTING.md) has the full list, including the browser checks.
