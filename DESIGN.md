# Design

## Product

- Phone web app for scoring darts at home, with several players.
- Games: 501, 301, Around the World and Cricket. Legs, sets, and optional double in and double out.
- The camera scores each dart. Any dart can be fixed, added or removed by hand, and the whole game can be played by tapping.
- The screen shows a drawn board, not the camera picture. The live picture is on a separate screen for line-up and debugging.
- History, stats and player profiles are kept on the phone, with backup and restore.

## Camera setup

iPhone 17 Pro at bullseye height, 45 degrees to the side of the board, on either side.

## Structure

| Folder | Holds |
|---|---|
| `src/board.js` | Board sizes, and what a dart at any spot scores |
| `src/vision/` | Finds the board, spots darts and pulled darts |
| `src/sim/` | Draws simulated camera pictures for testing |
| `src/ui/` | Pages and picture sources (camera, file, simulation) |
| `css/theme.css` | Colours, font and corner size: the file to change for a new look |
| `scripts/` | Local server and site build |
| `test/` | Tests, run by Node's own test runner |

Board positions are always millimetres from the bullseye, with x to the right and y down. Game logic never sees camera pixels.

## How the camera scoring works

1. **Line-up** (`lineup.js`): the green beds give a rough position, then the outline is nudged until the colours either side of every wire match. The four dots can be dragged if that fails.
2. **Watching** (`watcher.js`): waits for the picture to go still, then compares it with the last still one. Less change from the empty board means darts were pulled. Very large changes are a person in the way.
3. **Finding the dart** (`detect.js`): looks for the longest run of change along the direction darts stick out, which passes through barrel, shaft and flight.
4. **Finding the tip**: the point is thin, dark and next to its own shadow, so it is unreliable. The start of the barrel is reliable, so the tip is placed one point-length from it, learned from earlier darts.

### Results so far

| Test | Result |
|---|---|
| Line-up on a real photo, 41 cm away at 49 degrees | Lines sit on the wires; three hand-marked tips score as they look |
| Line-up on simulated boards, both sides | Found every time |
| Scoring 360 simulated darts not used for tuning | 72% right, 23% wrong, 5% missed |
| Dart detection on real pictures | Not tested yet |

Simulated numbers only compare one version with the next. Real footage decides whether this works.

Sideways error is small; most error runs along the dart, from misjudging the tip. Later darts in a visit do slightly worse because earlier ones hide them.

Next to try: learning the point length from hand corrections (a known length gave about 4 points more in tuning), and real footage.

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-26 | Plain JavaScript modules, no libraries and no build step | Fewest moving parts, and no licences to track |
| 2026-12-26 | Try the camera before building the full app | It is the biggest unknown |
| 2026-12-26 | Hand corrections always beat the camera | One camera will sometimes misread or miss darts |
| 2026-12-26 | Line-up is part of the app | At 45 degrees, picture positions mean nothing until mapped to the board |
| 2026-12-26 | Spoken scores are off by default | Product choice |
| 2026-12-26 | System fonts, and only our own images and sounds | No third-party resources |
| 2026-12-26 | Classic image comparison rather than a trained model | No libraries or training data needed, and failures can be explained |
| 2026-12-26 | Test against a simulated camera matched to a real photo | Repeatable, and works without a board |
| 2026-12-26 | One dart per change | Only one person throws at a time, and looking for more found false darts |
| 2026-12-26 | Show the camera's own video, with lines and darts on a layer above | Redrawing each picture in JavaScript made the live view lag on a phone |
| 2026-12-26 | No pinch or double-tap zoom | It should feel like an app, and zooming by accident gets in the way mid-game |
| 2026-12-26 | Pull requests merge when CI passes, with no reviews | One developer; PRs exist to run CI |
