# NetFixers: developer notes

This is the technical guide for editing the site. For the player-facing overview see [README.md](README.md).

The full site: main menu, operations dashboard, incident (mission) page and About page,
with the validation code check and progress tracking.

## Run it

The site must be served over HTTP: opening the files directly (file://) blocks
loading `missions.json` and the code check.

```
cd ceit435-site
python3 -m http.server 8000
```

Open http://localhost:8000/dashboard.html. VS Code's "Live Server" extension also works.


## Files

| File | What it does |
| --- | --- |
| `index.html`, `js/home.js` | Main menu; "Start shift" becomes "Continue shift" once there is progress |
| `howto.html` | How to play: four steps with a CSS-only load animation (styles under `/* How to play */` in `css/style.css`) |
| `about.html` | Project page following the course guide; self-contained (CSS inside) |
| `group01.html` | The course submission, built from `about.html` (see below) |
| `dashboard.html`, `js/dashboard.js` | TCP/IP stack, progress %, next incident |
| `mission.html`, `js/mission.js` | One mission from the data: `mission.html?id=layer1` |
| `js/progress.js` | The only file that touches storage (localStorage now, Firebase later) |
| `js/validation.js` | Normalises a code and finds which checkpoint its SHA-256 hash matches |
| `js/data.js` | Loads `data/missions.json` |
| `data/missions.json` | All mission text, hints, file paths and code hashes |
| `css/style.css` | Control room style; colours and fonts are variables at the top |
| `tools/hash-code.mjs` | Makes a `codeHash` for a new code |
| `tools/make-submission.mjs` | Builds `group01.html` and lists placeholders still to fill |

## Editing a mission

Everything a player reads comes from `data/missions.json`. Replace the
`[bracketed]` text there; no code changes are needed.

### Checkpoint codes

Each lab gives a code at each checkpoint. Lab 1 (`layer1`) has four: 0% (the start
code, which marks the lab as started but adds no progress), 33%, 67% and 100%.
Lab 2 (`layer2`) has five: 0%, 25%, 50%, 75% and 100%. Each checkpoint stores only the hash of its code:

```json
"checkpoints": [
  { "percent": 0,   "codeHash": "..." },
  { "percent": 33,  "codeHash": "..." },
  { "percent": 67,  "codeHash": "..." },
  { "percent": 100, "codeHash": "..." }
]
```

To add or change a code, run `node tools/hash-code.mjs "THE-CODE"` and paste the
printed hash. **Never put the codes themselves in any file in this folder**, since
the folder (tests included) may be published. The tests use made-up codes for that
reason.

How progress counts:
- A mission's progress is the highest checkpoint reached; it never goes down.
- The 100% code closes the incident and opens the debrief.
- The dashboard's overall figure is the average of all available missions.
- A mission with `"requires": "layer1"` stays closed (dashboard: "restore L1 Network
  Access first") until that mission reaches 100%. Lab 2 uses this. Delete the
  `requires` line to open a lab straight away.

Add the files the mission points to:

- `assets/layer1.pka`, `assets/layer2.pka` – the Packet Tracer activities
- `assets/layer1-topology.png`, `assets/layer2-topology.png` – the starting topologies

To unlock a future layer, set its `"status"` to `"available"`, fill in the same fields as
`layer2` (including `"requires"` for the layer below) and add its test codes to
`TEST_CODES` in `tests/e2e.py`.

## Tests

```
node --test tests/unit.test.mjs      # code check and progress logic
python3 tests/e2e.py                 # full loop in a browser; needs the server running
                                     # and: pip install playwright && playwright install chromium
```

To reset your own progress while testing, run this in the browser console:
`localStorage.removeItem('netFixers.progress.v1')`

## The course submission (group01.html)

Edit `about.html` only, then run:

```
node tools/make-submission.mjs
```

It writes `group01.html`, swaps the game links in the menu for links to the
page's own sections (the submission is a single file), and lists every
`[bracketed]` placeholder still left. Submit only when that list is empty.

For the Visuals section, upload screenshots somewhere public (for example the
project's GitHub repository or Imgur), then replace each placeholder `div` with
`<img src="https://FULL-LINK.png" alt="What the picture shows">`. Check that
every image opens in a private browser window.

## Before going live

Search the whole folder for `[` and fill in: the game name, the story text in
`data/missions.json` and on `index.html`, and the About page placeholders. Then
add `assets/layer1.pka`, `assets/layer1-topology.png` and the real `codeHash`.
