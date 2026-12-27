# Night Shift

A local music DJ practice studio for desktop browsers. No dependencies, no account, no music uploads.

## Run
Use Chrome or Edge. From the repository directory run `python3 -m http.server 8699 --bind 127.0.0.1 --directory public`. Open http://127.0.0.1:8699. Keep using the same browser and address for persistent storage. Alternatively open public/index.html directly with app.js in the same folder. Browser storage and folder access can be restricted for local files.

## First mix
1. Start at a low volume. Click Practice clicks, then Learn. The clicks are generated locally and disappear on reload.
2. Play A, press Sync on B to bring 125 BPM down to 120 BPM, then start B on a beat. Sweep the crossfader. Sync matches speed only.
3. In Apple Music download unprotected purchases and use Show in Finder. Add a small album folder first. Use Add folder on desktop Chrome or Edge to remember file references. Reconnect / rescan to find new files. Imports through Add songs, drag and drop or the fallback folder picker use browser storage for file copies. Avoid importing thousands of copies. Retain originals.
4. Load tracks via A and B. Click waveforms to seek. Cue while paused stores a start position. Cue during playback returns there and pauses. Click 1–3 to assign or jump and Shift-click to clear. Double-click sliders to reset levels. 4 beats loops from the current position using the estimated tempo.
5. Analyze library processes files sequentially. Large files can consume substantial memory. Click a BPM to correct it. Use + Set and Plan to arrange one persistent set or export a text list.

## Limitations
Browser codecs determine playback support. DRM and subscription streams are unsupported. No Spotify integration. The M4A reader handles common iTunes tags. Other files use filenames and folders. Tempo and key are heuristics. Loops are timer based, not sample accurate. Use for practice. There is no independent headphone output, beat grid, native installer or automatic folder watcher. Removing site data loses local metadata and browser copies. A new deployment URL starts a separate library.

## Test and deploy
Run `node --check public/app.js && node test.mjs` with Node 20+. For manual smoke testing follow First mix and reload after saving a cue and a set entry. Verify both persist. Try two unprotected M4A files before a full library scan.

Render static site: main branch, build command `node --check public/app.js && node test.mjs`, publish directory `public`. Never commit audio or browser data.
