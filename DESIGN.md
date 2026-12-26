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
| `src/` | App code, split into game logic, vision, storage and UI |
| `css/theme.css` | Colours, font and corner size: the file to change for a new look |
| `scripts/` | Local server and site build |
| `test/` | Tests, run by Node's own test runner |

Board positions are always millimetres from the bullseye, with x to the right and y down. Game logic never sees camera pixels.

## Decisions

| Date | Decision | Why |
|---|---|---|
| 2026-12-26 | Plain JavaScript modules, no libraries and no build step | Fewest moving parts, and no licences to track |
| 2026-12-26 | Try the camera before building the full app | It is the biggest unknown |
| 2026-12-26 | Hand corrections always beat the camera | One camera will sometimes misread or miss darts |
| 2026-12-26 | Line-up is part of the app | At 45 degrees, picture positions mean nothing until mapped to the board |
| 2026-12-26 | Spoken scores are off by default | Product choice |
| 2026-12-26 | System fonts, and only our own images and sounds | No third-party resources |
| 2026-12-26 | Pull requests merge when CI passes, with no reviews | One developer; PRs exist to run CI |
