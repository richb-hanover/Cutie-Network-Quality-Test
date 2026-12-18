# CHANGELOG

## Unreleased

---

## Version 0.5.0 - 2026-12-17

- Upgrade to SvelteKit 3, Vite 8, Vitest 5 and tslog 5, and bring every other package up
  to date. `npm audit` reports no vulnerabilities. TypeScript stays at 6.0.x until
  `typescript-eslint` supports 7.
- Installing now needs Node 22.22.2+, 24.15+ or 26+.
- The SvelteKit settings move from `svelte.config.js` into `vite.config.ts`, and imports
  use `#lib/name.ts` instead of `$lib/name`.
- Connect faster: Cutie no longer asks a STUN server for addresses, which could leave the
  button at "Connecting…" for 5 seconds or more. If your server is behind NAT, set the new
  `STUN_URL` environment variable (for example, `stun:stun.l.google.com:19302`) when
  starting it. The Dockerfile already does.
- With `STUN_URL` set, one network interface that gets no answer from STUN (such as a VPN
  or virtual machine) no longer holds up the connection for 5 seconds.
- `deploy.sh` can deploy a branch the server has not seen before. It now runs `git fetch`
  first, instead of failing with "pathspec ... did not match any file(s) known to git".
- "Bytes Transferred" and "Bytes/second" no longer stick at a low value (about 1.5 Kbytes)
  when the browser has found more than one network path to the server.
- `scan-log.js` reports why each connection ended, for new and older server logs. The
  server's "finalizing connection" line now includes the reason, and the server no longer
  logs "Stopping collection - reason: manual" on every page load.

## Version 0.4.1 - 2026-12-17

- Update dependencies to clear most `npm audit` reports (including vite, vitest, eslint,
  undici and ws). An npm override gives `@tailwindcss/typography` a patched
  `postcss-selector-parser`, so it stays at 0.5.19. The remaining reports need SvelteKit
  3; they concern features Cutie doesn't use (form actions, prerendering, remote
  functions).

## Version 0.4.0 - 2026-12-17

- The button stays "Stop" while the test is still running, even if the connection drops
  briefly (for example, after changing SSID). It used to switch to "Start" within a few
  seconds, and clicking it or pressing Enter then erased the running test. It now
  switches only when the test ends, as with "Lost connection to the server...".
- A connection that drops and recovers no longer restarts the "Connected (10...)"
  countdown or tints the charts as if the test had finished.
- The button reads "Stopping…" while a test shuts down. Cutie waits at most 3 seconds for
  the server to acknowledge the stop, so a dead network can't hold up the next Start.
- `webrtc.ts` publishes a single `sessionStatus` (idle, connecting, running, stopping),
  and the page uses that instead of interpreting the raw WebRTC connection state.

## Version 0.3.9 - 2026-11-18

- When the server can't be reached (for example, a proxy answers 503 during
  maintenance), show "The Cutie server is unavailable right now (503). Try again
  later." instead of the proxy's raw HTML error page.
- Clearer console log lines: the server's welcome message is logged as a welcome, not
  a "bad payload"; every stop logs "Stopping collection - reason: X" instead of
  "Clicked Stop button"; a failed connection setup logs "Connection setup failed"; a
  closed data channel logs its state instead of "datachannel onError: {}".

## Version 0.3.8 - 2026-11-06

- The Start button countdown reads "Connected (10...)", "(9...)", and so on.
- The About box's Blueberry Hill Software link goes straight to its page on Random
  Neurons Firing.

## Version 0.3.7 - 2026-10-23

- Start button reads "Connecting…", then "Connected (10)" counting down to 1, then
  "Stop" as soon as the first point appears on the charts. Replaces "Initializing…".
- Make the green "test finished" tint on the charts panel a bit stronger.
- `npm run lint` passes again: fix the `no-useless-assignment` errors that ESLint 10
  reports, Prettier-format the docs and brainstorm pages, and have Prettier skip
  `.claude/`, which Claude Code rewrites in its own style.
- package.json: approve the esbuild and fsevents install scripts.

## Version 0.3.6 - 2026-10-19

- Start button reads "Connecting…" until the WebRTC connection is up, then
  "Initializing…" with a spinner until enough probes have arrived.
- When a test ends, tint the charts panel faintly green or red to match the
  status/error message below the Start button.

## Version 0.3.5 - 2026-09-21

- Stop collection when Cutie is in the background: too few probes arrive while hidden,
  or the connection fails while hidden. Replaces the yellow "some samples were not
  collected" notice, which kept collecting through it.
- Trim the raw probes, chart history and "recent" 10-second averages back to the moment
  the page was hidden, so a background stop and its saved `.cutie` file only show good
  data. The Latency Monitor panel's running totals stay as real lifetime counts. A
  two-hour stop is trimmed the same way if the hide leading into it was itself useless
  (e.g. a Safari lid-close where the two-hour limit isn't noticed until the lid reopens
  hours later).
- Show "Cutie window must remain visible with Safari" (blue) below the intro paragraph,
  since Safari goes to zero data the moment its window is covered or backgrounded.
- Merge the Start button's "Initializing…" state into "Connecting…" with a spinner,
  instead of two separate text labels.
- Latency Monitor panel: reserve enough column width for a 3-digit reading
  ("123.45 ms") so the columns don't jump when a value crosses from 2 to 3 digits.
- Record the 2026-09-21 five-scenario x four-browser test matrix in
  docs/Browser Background Behavior.md.
- deploy.sh: run the initial `npm install` with `--ignore-scripts`. Its "prepare"
  script (svelte-kit sync) was redundant work — `npm ci` right after fully reinstalls
  and reruns it cleanly — and intermittently crashed with a Bus error, likely racing
  the incremental install still rewriting a native binary (e.g. esbuild) underneath it.

---

## Version 0.3.4 - 2026-09-20

- Major research into browser behavior when hidden or when the computer sleeps.
- Keep collecting when the Cutie page is hidden (other tab, covered window, closed lid)
  instead of stopping; show a yellow notice for 15 seconds on return if probes were missed
- Check the two-hour limit when the page becomes visible
- Do not draw chart lines across gaps of more than 30 seconds
- Do not count probes as lost that only expired while the page was frozen
- Server: a `disconnected` or `failed` connection may recover, so only `closed` ends it;
  log the recovery
- Server: close every connection 2 h 10 min after it started; `/api/stats` shows
  "Server timeout after 2h10m" as the reason
- Log `visibility-hidden` / `visibility-visible` beacons again
- deploy.sh: optional second argument for the address to listen on
- See docs/Browser Background Behavior.md for the measurements behind these changes

---

## Version 0.3.0 - 2026-04-10

- Make friendlier error messages (don't use "WebRTC")
- Drop ua-parser for discovering browser vendor; wasn't useful
- Move Save session and Reload session
  buttons into the Message Log pane
- Add hashed IP address to displayed connectionID
- Update and pin dependencies (Can't go to Vite 8 because a
  sveltekit package isn't there yet.)
- Update deploy.sh script
- Update DEVELOPMENT.md
- Bump version to 0.3.0

## Version 0.2.29 - 2026-04-08

- Add new apple...png files to supplement favicon.ico
- Enhance server log files to make it easier to track sessions
- Improve main page and About... text;
- Bump to version 0.2.29

## Version 0.2.24 - 2026-03-09

- Adding Cmd/Ctl-S to save data; then reload by drag and drop
- Or use Save / Reload Session buttons
- Update README to show new screen shot with improved narrative
- Add "Buy me a coffee" button to About box
- Bump version to 0.2.24 (0.2.23 never published)

## Version 0.2.22 - 2026-03-08

- Remove untested code designed to collect samples to produce test data set
- Fixed new bug where stats never were added to 10_sec values and not charted
- Bump version to 0.2.22

## Version 0.2.20 - 2026-03-07

- Use obra/superpowers to re-engineer the WebRTC connection logic.
  May solve the problem of random disconnections.
- Add design documentation in _docs/plans_
- Reduce ICE timeout from 15 seconds to 5 seconds (1.5 seconds is too short,
  and frequently fails to connect)
- Improve logging of disconnect reasons for troubleshooting
- Remove stray console.log() in favor of logger.info()
- Bump version to 0.2.20 (0.2.19 not published)

## Version 0.2.18 - 2026-02-24

- Start/Stop/Connecting and About buttons are now side-by-side
- Change Packet loss chart color to be orange-like (#6b7280)
- Adjust Long-term Statistics to display
  Start Time (date & time) on the first line,
  then End Time / Elapsed Time on the second,
  where End time is "-" while the connection is active.
- Block certain client IP addresses
- Right-justify values in the Latency Monitor panel
- Move message sending to the Message Log panel
- Remove the Connection panel because its information
  was redundant/confusing
- Bump version to 0.2.18

## Version 0.2.16 - 2026-02-13

- Simplified GUI to have one Start/Connecting/Stop button
- Added About button and a modal window to explain the program;
  shortened text in the main page.
- Tightened up the Latency Monitor statistics to look better
  in narrow windows
- Changed Long-term stats to have "Start / Elapsed Time" and
  "End time" stats;
- Fixed Svelte 4 holdover for "page"; hold off on full Svelte 5 refactor
- Add ConnectionID to initial Welcome message
- Improved logging for disconnects, etc.
- Bump version to 0.2.16

## Version 0.2.15 - 2026-02-09

- Much work on improved WebRTC connection establishment
- Worked around Firefox peculiarities (Thanks, Claude)
- Updated npm dependencies; ran audit fix
- Bumped version to 0.2.15 (interim versions not released)
- Deploying to production

## Version 0.2.12 - 2025-12-14

- Add `connectionId` to the beacon where available
  so the server logs can see what's happening when
  there are transitions on the client
- Server log any message sent from the GUI in addition
  to echoing it
- Bump version to 0.2.12 (0.2.11 not released)

## Version 0.2.10 - 2025-12-13

- Improved logging surrounding connection start/end; removed redundant logger.info() & console.log()
- Add "reason" code to `/api/stats`
- Set fixed-width fields for ms values in Latency Monitor panel
- Add new API `/api/beacon` that is triggered when the client changes, shows/hides, etc.
  the Cutie tab; triggered by _lifecycle-beacon.ts_
- More documentation/comments for `api/webrtc`
- Slightly tuned up _deploy.sh_ script
- Bump version to 0.2.10

## Version 0.2.9 - 2025-12-03

- Improve _deploy.sh_. It now removes all but the 10
  most recent log files from _logs/_,
  checks and kills previous Cutie instances, and
  logs all the steps of the install/build process.

## Version 0.2.8 - 2025-12-02

- Updated `api/stats` to display ConnectionID,
  connection start time and duration
- Also display the 10 most recent ConnectionIDs
  with their stats to see how they perform

## Version 0.2.7 - 2025-12-02

- Update _deploy.sh_ to run `npm run preview`
  (instead of `npm run dev` on the remote host)
- Deploy script forces port 5173 for stability for other testers
- Fixed link to Provenence in _Theory of Operation_
- Added a couple test cases to _To Do_

## Version 0.2.6 - 2025-11-21

- Add `/api/stats` to return runtime stats
- Added `beforeUnload` listener to drop connection before browser window closes/reloads
- Factor _+page.svelte_ to move all the WebRTC functions to _webrtc.ts_
- Server startup message includes LOG_LEVEL
- Add _deploy.sh_ script to deploy the app on the production host
- Fix lint errors in _NetworkHistoryChart.svelte_
- Much more logging (using `logger`) to understand loss of connection or possible OOM
- Switched to `@sveltejs/adapter-node` to make `npm run preview` run on production host
- Moved Blueberry Hill Software _favicon.ico_ to _/static_
- Bump version to 0.2.6 (skipped 0.2.5)

## Version 0.2.4 - 2025-11-03

- Align left edges of all three charts
  so time stamps all line up vertically.
- Make all labels for the axes bold
- Move startup/logging code to hooks.server.ts
- Bump version to 0.2.4

## Version 0.2.3 - 2025-11-03

- Bump to version 0.2.3 (Version 0.2.2 not released)
- Even more logging to detect interesting HTTP and WebRTC events
- Editorial pass on To-Do.md and home page (add link to Github repo)
- Add MIT License, with a note that Cutie also includes
  a PRO Personal license to UAParser.js
- Switch date display from UTC to locale

## Version 0.2.1 - 2025-10-27

- Added logging on server to detect failing WebRTC

## Version 0.2.0 - 2025-10-26

- Changed name to Cutie Network Quality Test ("QT" - get it?)
- Factored out the "chart code" so that it lives in one file
- Pin chart points to the max of the chart;
  tooltip shows the correct value
- Change Statistics panel to show:
  Start time, Elapsed Time, Bytes Transferred, Bytes/second, Round Trip Time
- Display the ConnectionID in the
  Server object message at the bottom
- Bump version to 0.2.0

## Version 0.1.0 - 2025-10-17

- Created charts for all variables:
  MOS, Packet Loss, and Latency&Jitter
- mosStore.ts saves all four statistics in
  one time-stamped object
- Moved all charts into a single panel
- Fixed the MOS chart to run from
  1.0 (Bad) to 4.5 (Excellent)
- Fixed all the `npm run check` and
  `npm run lint` errors
- _Dockerfile still does not work_
- This is good enough to criticize...

## Version 0.0.4 - 2025-10-17

- Adjust chart to preserve starting time at the origin

## Version 0.0.3 - 2025-10-17

- Better charts: fixed time stamps
- Chart test routine: add `?chartTest=1` to the URL
- Runs for max of two hours, then auto-stops
- Fixed delay of connection for Firefox
  (returns first ICE instead of waiting for all to arrive
  or timing out after 15 seconds)
- Created new README; moved old to DEVELOPMENT.md
- Created this CHANGELOG
- Bump version to 0.0.3

## Version 0.0.2 - 2025-10-16

- Basic functionality:
- Start an RTC connection to local backend server
  and send Latency Probes
  containing a sequence number and current time
  every 100 msec (10 probes/second).
- RTC Server echoes back the latency probes
- The client can use those returned latency probes
  to summarize latency, jitter, and packet loss both
  instantaneous and "averaged over the last 10 seconds"
- Those "10-second" values are charted.
  The first chart is MOS Quality
  (which is pretty boring on my local network) because
  it's low latency and jitter and near zero packet loss
- Two more charts to come: a packet loss chart,
  and latency/jitter both in the same chart
  All three charts will be slaved to the same time scale.
- Runs only for two hours, then auto-stops
- Also stops after clicking Stop, or an error occurs,
  such as no latency probes for a while.
- Much diagnostic/troubleshooting/test GUI elements remain
