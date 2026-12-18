# How to play page: design

**Date:** 18 Dec 2026 · **Status:** awaiting approval

## Why
New players land on the main menu with no explanation of the game loop (download a lab, fix it in Packet Tracer, enter codes). The rules only appear once they are inside an incident. A short page closes that gap.

## Goals
- One page, `howto.html`, with at most four numbered steps, centred, as the only content.
- Looks like the rest of the site (dark control-room style, existing colours and fonts).
- Motion that supports the network theme, not decoration for its own sake.

## Non-goals / anti-goals
- No long manual, FAQ or screenshots.
- No hidden information: a step's description must never depend on hover (phones have none).
- Animation must never slow down reading or block the button.

## Approaches considered
- **A · Signal path:** a cable joins the circles; a pulse runs down it on load.
- **B · Terminal boot:** steps type in like a console log. Rejected: makes people wait to read.
- **C · Port LEDs:** amber port lights that flip green on hover.
- **Chosen: A + C.** The load pulse shows there is a path to follow, and the green "link up" on hover echoes the dashboard's Link down / Link up states.

## The page
- Top bar as on every page, with "How to play" marked as current.
- Eyebrow `// Field manual`, heading "How to play", sub-line "Restore NovaTech's network in four steps."
- Four steps, each a numbered circle, a title and an always-visible one-line description:
  1. Open an incident: pick the open layer on the dashboard and read the ticket.
  2. Download the lab: open the .pka file in Cisco Packet Tracer.
  3. Investigate and fix: collect evidence first, fix only what's wrong; hints help if you're stuck.
  4. Enter the codes: each checkpoint gives a code; 100% closes the incident and unlocks the next layer.
- A "Start shift" button below, which links to the dashboard.

## Motion and interaction
- On load: a cyan pulse runs down the cable; as it reaches each circle the step fades up and its port light switches on in amber (about 2 s in total).
- Idle: the small status light on each port blinks gently.
- Hover or keyboard focus on a step: the circle turns green with a check mark, the title turns green, the row lifts slightly with a faint green tint.
- Reduced-motion setting: everything appears at once, with no pulse or blinking.

## Links into the page
- "How to play" added to the top bar on index, dashboard, mission and about pages (between Dashboard and About).
- A small "How to play" link under "Start shift" on the main menu.
- `group01.html` is left as it is (its menu is replaced by section links).

## Left to the builder
- CSS goes in `css/style.css` under a `/* How to play */` section; no new script beyond what the animation needs (CSS only if possible).
- Raise the cache-busting version to `?v=6`.
- Extend `tests/e2e.py`: the page loads, has four steps, links resolve, no sideways scroll at phone width, and the nav link exists on every page.
