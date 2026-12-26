# Darts Scorer

A web app that watches a dartboard through your phone's camera and keeps score. No install, no server and no third-party code. Everything stays on your phone.

**Live:** https://dpalmer101.github.io/darts-scorer/

It is being built. See [DESIGN.md](DESIGN.md) for the plan and decisions, and [GALLERY.md](GALLERY.md) for what it looks like.

## Run it

You need Node 22 or later. There is nothing to install.

```bash
npm start
```

Then open http://localhost:8180. Browsers allow the camera on `localhost` without a certificate.

## Try the camera without a board

Open http://localhost:8180/trial.html and choose **Simulate from left** or **Simulate from right**, then throw some darts. You can also open a photo or video of a real board. Start a video with no darts in the board.

## Test it

```bash
npm test
```

To see how accurately simulated darts are scored (40 visits, about a minute):

```bash
npm run measure
```

## Release

Every change goes through a pull request. When CI passes and it merges to `main`, GitHub Pages is updated.
