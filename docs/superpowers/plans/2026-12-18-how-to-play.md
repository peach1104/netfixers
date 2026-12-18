# How to Play Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `howto.html`, a centred four-step guide with the A + C animation, linked from every game page.

**Architecture:** Static HTML page using the shared `css/style.css` (new `/* How to play */` section). Animation is CSS only; no new JS module. The page has no data or progress dependency.

**Tech Stack:** HTML, CSS, Playwright e2e test (`tests/e2e.py`).

**Spec:** `docs/superpowers/specs/2026-12-18-how-to-play-design.md`

## Global Constraints
- Colours/fonts only from existing `:root` tokens in `css/style.css`.
- Step copy exactly as in the spec; descriptions always visible.
- Hover and `:focus-visible` behave identically; steps are focusable (`tabindex="0"`).
- `prefers-reduced-motion: reduce` → no animation, everything visible.
- Cache version `?v=6` on every CSS/JS reference (HTML and JS imports).
- Title contains "NetFixers"; nav brand present (existing e2e rule 8b).

## Review Focus
- Reduced motion: steps must end visible (opacity 1), not stuck at the animation's start state.
- Phone width 375 px: no sideways scroll; cable still lines up with circles.
- Keyboard: tabbing to a step shows the green state.
- Returning visitors: stale cached CSS → handled by `?v=6`.
- `group01.html` must not gain a link to `howto.html` (it is a single-file submission).

---

### Task 1: Page, styles and links

**Files:**
- Create: `howto.html`
- Modify: `css/style.css` (append How to play section; add `.howto-link` for the menu)
- Modify: `index.html`, `dashboard.html`, `mission.html`, `about.html` (nav link; menu link on index; `?v=6`)
- Modify: `js/*.js` imports `?v=5` → `?v=6`
- Test: `tests/e2e.py`

- [ ] **Step 1: Write failing e2e checks** in `tests/e2e.py`:
  - `howto.html`: `.howto-steps > li` count == 4; first title "Open an incident"; last "Enter the codes"; "Start shift" link href ends `dashboard.html`.
  - Each of index/dashboard/mission?id=layer1/about has `nav a[href="howto.html"]` with text "How to play"; on `howto.html` it has `aria-current="page"`.
  - Focus step 2 → its `.howto-num` computed background is `rgb(52, 211, 153)`.
  - With `reduced_motion="reduce"` context: every step opacity == "1" immediately.
  - Add `howto.html` to the link-check (7d), name check (8b) and phone-width (9) lists.
  - `group01.html` contains no `howto.html`.
- [ ] **Step 2: Run** `python3 tests/e2e.py http://localhost:8765` → FAIL (404 / missing link).
- [ ] **Step 3: Build** `howto.html` from the mission page shell; markup `<ol class="howto-steps">` of `<li class="howto-step" tabindex="0">` with `<span class="howto-num">N<span class="howto-check">✓svg</span></span><div><p class="howto-title">…</p><p class="howto-desc">…</p></div>`. Port the A + C CSS from the approved mockup into `css/style.css` with `howto-` prefixes. Add nav link (Dashboard · How to play · About) on the four pages and a small link under Start shift on `index.html`. Bump all `?v=5` → `?v=6`.
- [ ] **Step 4: Run** unit tests and e2e → all PASS. Screenshot desktop + 375 px and look.
- [ ] **Step 5: Commit** and push to `main`.
