# Browser Background Behavior

What browsers do to a Cutie page (and its WebRTC probes) when the page is
hidden: another tab, a covered or minimized window, or a closed laptop lid.
This records measurements made on 2026-09-19 so they are not lost.
Read it before changing the sleep/background detection in `src/lib/webrtc.ts`.

## Summary

- Cutie sends a probe every 100 ms from a `setInterval`. Hidden pages get their
  timers throttled or frozen, so the probe rate drops.
- **Chrome, Edge, Firefox:** a hidden page keeps running at about **1 probe per
  second**, whether the cause is a tab switch or a covered window. Nothing is
  lost. The connection stays up. (Exception: in one overnight Firefox run, echoes
  began arriving in bursts that grew longer for hours, inflating latency and loss;
  see "Firefox overnight" below.)
- **Safari (macOS):** a hidden page is **nearly frozen**: a few probes at about
  1 per second for the first ~15 s, then gaps of 16 to 85 s. A tab switch and a
  fully covered window behave the same. A window that is only partly covered
  runs at full speed.
- **Closed laptop lid** looks like "hidden" to the page. Firefox ran at ~0.68
  probes/s; Safari ran at ~0.013 probes/s (21 probes in 28 minutes).
- **Safari can lose the WebRTC connection while a tab is hidden.** In a clean run
  (new tab opened, left alone) only 8 probes arrived in 185 s, and the connection
  was `failed` when the page thawed. The server's records no longer listed it (see "Safari
  drops the connection when hidden" below). Short Safari hides (up to about 27 s)
  were survived repeatedly.
- **Latency measured while hidden is biased upward** in every browser tested with
  enough data: median about +1 to +2.5 ms, p95 about +15 to +29 ms. Jitter
  computed from hidden-period samples is therefore not comparable with foreground
  numbers.
- **No probes are reported lost** during hidden periods. Probes that are never
  sent are not counted as lost, so the packet-loss figure stays honest.
- The original (now removed) design assumed "on desktop, hidden pages keep sending
  at the full rate; only sleep stops them". That is wrong. Its check,
  `totalReceived === probeCountAtHide`, fired only on a complete freeze, so it
  missed Safari (a handful of probes still arrive) and any throttled page.

## Test setup

- One MacBook running macOS (all user agents report `Mac OS X 10_15_7` or
  `10.15`). Vite dev server (`npm run dev`) on the same machine, browsers on
  `http://localhost:5173`. Round trip is about 1 to 2 ms, so small delays show up
  clearly.
- Browsers (from the user-agent strings): Firefox 156.0, Chrome 155, Edge 131,
  Safari 26.6.2.
- Method: a temporary diagnostic in `src/lib/webrtc.ts` (log lines starting `DIAG`)
  summarised each visible and hidden period: duration, probes received and lost,
  latency p50/p95/max, and the spacing between sent probes. It has since been
  removed.
- Caveats: one machine, one operating system, mostly one run per case. For a time
  the four browsers ran side by side against the same server, so there is some
  noise. Percentiles from fewer than about 50 samples are rough. The "partly
  covered Safari window" result is a single 7.6-minute observation, and how much
  of the window was showing is not known.

## Results

"Rate" is probes received per second of hidden time. At the throttled rate of
1 per second, 100% means 1 probe/s.

### Visible baseline (all browsers)

| Browser                       | Period  | Probes | Latency p50 / p95 | Spacing p50 |
| ----------------------------- | ------- | ------ | ----------------- | ----------- |
| Firefox                       | 212.8 s | 2,068  | 2.0 / 5.0 ms      | 103 ms      |
| Chrome                        | 396.3 s | 3,959  | 2.0 / 3.1 ms      | 100.0 ms    |
| Edge                          | 19.0 s  | 190    | 1.6 / 3.2 ms      | 100.1 ms    |
| Safari                        | 125.5 s | 1,206  | 2.0 / 4.0 ms      | 104 ms      |
| Safari, window partly covered | 456.9 s | 4,387  | 2.0 / 3.0 ms      | 104 ms      |

### Hidden (tab switch or window covered), long periods

| Browser                           | Hidden  | Probes | Rate | Spacing p50 / max | Latency p50 / p95    |
| --------------------------------- | ------- | ------ | ---- | ----------------- | -------------------- |
| Chrome                            | 446.5 s | 447    | 100% | 1000.0 / 1090 ms  | 4.5 / 32.4 ms        |
| Edge                              | 277.8 s | 278    | 100% | 1000.1 / 1005 ms  | 3.1 / 18.2 ms        |
| Firefox                           | 468.9 s | 445    | 95%  | 1011 / 2211 ms    | 3.0 / 25.0 ms        |
| Safari (browsers mixed)           | 514.5 s | 9      | 1.7% | 1096 / 17,609 ms  | not meaningful (n=9) |
| Safari, tab switch in same window | 359.3 s | 9      | 2.5% | 1192 / 15,964 ms  | not meaningful       |
| Safari, covered by Terminal       | 179.5 s | 12     | 6.7% | 2267 / 61,823 ms  | not meaningful       |

Shorter hidden periods: Chrome 41.9 s gave 42 probes (spacing 999.9 ms, latency
p50 3.6 / p95 22.0 ms). Firefox 30.8 s gave 30 probes (latency 4.0 / 26.0 ms).
Safari 27.1 s gave 16 probes (all gaps <= 1.1 s), Safari 22.8 s gave 9 probes
(largest gap 5.4 s), and Safari 5.9 s gave 6 probes. Safari therefore runs at
about 1 probe/s for the first ~15 s of a hide and then nearly stops.

### Laptop lid closed

| Browser | Hidden                   | Probes | Rate                     | Notes                                                                                                                                                                                                                                                                                           |
| ------- | ------------------------ | ------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Firefox | 476 s (about 8 min)      | 326    | 68% (average gap 1.46 s) | Recorded by the `visibilitychange` log: sent 466 to 793, received 466 to 792, lost 0. The connection stayed up, so the machine apparently never fully slept.                                                                                                                                    |
| Safari  | 1,669.9 s (about 28 min) | 21     | 1.3%                     | Median gap 20.2 s, largest 85.1 s, lost 0. Latency p50 17 / p95 357 ms for those 21 probes is meaningless (wake-up blips). Only DIAG lines were captured, so the connection state is unknown. No `-final` line followed the wake-up, so no automatic disconnect showed up in the pasted output. |

Not tested: lid close on Chrome or Edge.

### Other observations

- Latency bias while hidden (Chrome, Edge, Firefox): median +1.0 to +2.5 ms and
  p95 +15 to +29 ms compared with the same browser visible. The same pattern
  appears in all three engines, so it is probably the operating system running
  background pages at low priority. That mechanism is a guess.
- Safari once showed `lost=1` in a visible period (19:56:43, 1,298 probes). It may
  be a leftover from a freeze/thaw boundary; not investigated.
- The `visibilitychange` event always fired at the right moment (hide and show),
  including in Safari, so a handler on hide runs immediately even if the page then
  freezes.

## What the documentation says

- Chrome: hidden pages get timers checked once per second. From Chrome 88, pages
  hidden for 5 minutes or more with chained timers are limited to once per minute
  ("intensive throttling"), but pages with an open WebRTC data channel are exempt.
  This matches the measurements (Chrome stayed at 1 probe/s for 7.4 minutes).
  Source: https://developer.chrome.com/blog/timer-throttling-in-chrome-88
- Edge is Chromium-based, so it should throttle timers like Chrome (matches the
  measurements). Edge's "Sleeping tabs" freezes background tabs after 2 hours of
  inactivity by default, and the documented exemption list does not mention WebRTC
  connections. Untested here; our longest Edge hide was under 5 minutes.
  Source: https://support.microsoft.com/en-us/edge/learn-about-performance-features-in-microsoft-edge
- Safari: no authoritative source found. The measurements above are the evidence.

## Safari drops the connection when hidden (partly explained)

The user reported that opening another tab in the Cutie window makes the WebRTC
connection time out after a while. A full, unfiltered console log of that case was
captured (Safari 26.6.2, 2026-09-19):

- 20:53:05 Start. 20:53:40 tab hidden (330 probes so far, visible period 34.3 s).
- Hidden for 184.7 s: only 8 probes received (4%), largest gap 16.4 s, none lost.
- 20:56:44.796 the page thawed and the first thing it saw was
  `Peer connection state: failed`. Cutie stopped itself with reason `error`
  ("Lost connection to the server...").
- The console then showed `Failed to load resource: 404`. That is the client's
  `DELETE /api/webrtc?id=...` (`rtc-client.ts` `close()`), which the server answers
  with 404 "Connection not found or already closed" when the connection has
  already been finalized (`src/routes/api/webrtc/+server.ts`, DELETE handler). The
  server had removed it from its records while the page was frozen. As the next
  section shows, that happened when the peer became `disconnected`, which is not
  the same as the connection being closed. The client learned the outcome on thaw.

### What the server log shows (Safari, 2026-09-20)

With the visibility beacons on, a 37.9 s tab hide produced this in the server log:

| Time        | Server log                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| 08:20:16.7  | `visibility-hidden` beacon                                                                                |
| 08:20:24    | last probe from this client (the `lastMessageAt` value): Safari ran the page for about 8 s, then froze it |
| 08:20:34.4  | `UNEXPECTED connection close ... state=disconnected`                                                      |
| 08:20:42.2  | `Connection state changed ... connected`                                                                  |
| 08:20:54.57 | `Connection state changed ... connected`                                                                  |
| 08:20:54.58 | `visibility-visible` beacon                                                                               |

- The server then treated `disconnected` like a close: it logged UNEXPECTED and removed
  the connection from its records, but never closed the peer connection. The connection
  recovered twice, and the second flap went unlogged because the record was gone.
- On a reload, the old page sends a `visibility-hidden` beacon between `beforeunload`
  and `unload`. That is not a real hide.
- Corrected 2026-09-20: the server first ended a connection on `disconnected`, then (in a
  first fix) only on `failed` or `closed`. The LAN test below showed that `failed` is
  recoverable too, so now only `closed` ends a connection (see "What Cutie does now").

What the earlier Safari runs now suggest (needs the unfiltered logs to confirm):

- The 359 s tab-switch run ended with `visible-final durationS=0.0` only 14 ms after
  the page became visible. A person cannot click Stop that fast, so that Stop was
  almost certainly automatic, probably the same connection failure. An earlier
  version of this document wrongly assumed the user clicked Stop.
- Short Safari hides (5.9 s, 22.8 s, 27.1 s) were followed by normal full-rate
  collection, so the connection survived those.
- The 28-minute lid-close run showed no `-final` line after wake-up, so the
  connection may have survived a closed lid even though a 3-minute tab hide did
  not. A guess: with the lid closed the whole system sleeps and its clock stops, so
  ICE connectivity checks never time out, while a suspended app on an awake machine
  keeps missing them. Untested.
- The user's statement that Cutie "runs slowly" when another window covers it is
  only partly right. Measured: a partly covered window runs at full speed, and a
  fully covered window is nearly frozen (2 to 7% of the throttled rate), not
  merely slow.

Where to look next time it happens:

- Browser console: `Peer connection state: failed`, `Data channel "..." closed`,
  `dataChannel closed`, and the `DIAG` lines.
- Server log: `UNEXPECTED connection close: id=... state=failed iceState=failed
lastMessageAt=... openDurationMs=...` (`src/routes/api/webrtc/+server.ts`,
  around lines 158 to 169). Compare `lastMessageAt` and `openDurationMs` with the
  time the tab was hidden.
- Code facts: `src/lib/server/webrtcRegistry.ts` only records `lastMessageAt`; no
  application-level stale timer was found. The client raises
  `Lost connection to the server...` when the peer connection state becomes
  `failed` or the data channel closes (`src/lib/rtc-client.ts`, around lines
  427 to 450).
- Reference: when a client vanished abruptly (page reload), the server logged
  `UNEXPECTED connection close ... state=failed iceState=failed` about 15 to 16
  seconds later, so that is the expected ICE failure delay.

### LAN test: Safari with the server on another machine (2026-09-20)

Server on a second Mac (`deploy.sh handle-lid-sleep 0.0.0.0`, `LOG_LEVEL=2`), Safari on the
laptop. Five tab hides: 30.5 s, 32.5 s, 68.5 s, 197 s and 2,155 s (36 minutes). The
connection survived all five. Probes received while hidden: 9, 10, 8, 7 and 9.

What the server saw, in seconds after the tab was hidden (the same in every hide long
enough to reach each step):

| After hide  | Server sees                                                            |
| ----------- | ---------------------------------------------------------------------- |
| +9 to +11 s | last probe from Safari, then the page freezes                          |
| +18 s       | ICE `disconnected`                                                     |
| +27 s       | `connected` again: Safari wakes the page briefly and one probe arrives |
| +34 s       | `disconnected` again                                                   |
| +44 s       | `failed`                                                               |
| on return   | `connected` again                                                      |

- Hides shorter than 44 s returned before `failed`. In the 36-minute hide Safari woke the
  page once more about 16 minutes in (10:45:23): the connection recovered to `connected`,
  went `disconnected` 7 s later and `failed` 17 s later, and stayed `failed` for about 20
  minutes until the tab was shown at 11:05:31 (the server saw `connected` 38 ms before
  the visible beacon).
- So `failed` is not final: the connection came back from `failed` three times. A server
  that finalized on `failed` recorded a close for a connection that was still alive.
- The client only saw `disconnected` then `connected` flicker (41, 92 and 206 ms) when it
  woke, and never `failed`. In the same-machine 20:53 run the client did reach `failed`.
  What decides that is still unknown. The candidates were the same in both setups (a
  public `srflx` address on both sides), so a different network path is not supported.
- The charts showed two problems. (1) The 10-second timer that makes chart points does not
  run while Safari freezes the page, so there were no points from 10:30 to 11:05 and Chart.js
  joined the last point before with the first after: a flat "Excellent" MOS line and a
  packet-loss line ramping to 20%. (2) The first point after each long hide showed a small
  loss blip (1%, 2%, 20% after the 68 s, 197 s and 36-minute hides). Probes in flight when
  the page froze were counted lost as soon as it woke, and were stamped with the current
  time while the received samples in the 10-second window were stale, so the first window
  held mostly lost samples. The lost count was not logged, so this mechanism comes from
  reading the code and matching the timing, not from a measured count.

## 2026-09-21 test matrix: continuous vs. useless

Five desktop-browser scenarios, tested by hand (screenshots and console logs kept
outside this doc). Phone browsers are out of scope for now; a later version will
look at them.

| Scenario                           | Firefox                         | Chrome                                        | Edge                                        | Safari                                  |
| ---------------------------------- | ------------------------------- | --------------------------------------------- | ------------------------------------------- | --------------------------------------- |
| 1. Window uncovered                | continually tests               | continually tests                             | continually tests                           | continually tests                       |
| 2. Lid closed ~1 hour              | intermittent polls, useless     | loses server connection after several minutes | loses server connection after a few minutes | no polls, but connection stays up       |
| 3. Switch to another tab           | continually tests while hidden  | continually tests while hidden                | no data collected (was: yellow warning)     | no data collected (was: yellow warning) |
| 4. Fully covered by another window | continually tests while covered | continually tests while covered               | continually tests while covered             | no data collected (was: yellow warning) |
| 5. Half-covered by another window  | same as fully covered           | same as fully covered                         | same as fully covered                       | same as fully covered                   |

The pattern behind the new rule below: some browsers keep collecting through a hide
(Chrome/Firefox in cases 3-5; Edge in cases 4-5), and everyone else either stops
outright or collects so little it is useless (Safari in 3-5; Edge in case 3; every
browser's lid-close case, one way or another). There is no reliable signal that tells
a covered/backgrounded tab apart from the machine actually sleeping — both look like
"the page went hidden, then very few or no probes arrived" from inside the page — so
Cutie does not try to report which one happened.

## What Cutie does now (implemented 2026-09-20, revised 2026-09-21)

Code: `src/lib/background-gap.ts` (the rules), `handleVisibilityChange()` and
`stopForBackground()` in `src/lib/webrtc.ts` (the wiring), `trimSessionDataAfter()` in
`src/lib/stores/mosStore.ts` (trimming the charts and the "recent" 10 s averages),
`src/lib/browser-detect.ts` (Safari detection for the header notice).

- **Probing resumes by itself.** When a frozen page thaws, its timers run again and
  probes go back to 10 per second. Cutie charts whatever arrived, unless the gap below
  applies.
- **Background stop.** When the page becomes visible again after more than 30 s hidden,
  and fewer than half of the 1 probe/s that Chrome, Edge and Firefox keep sending
  arrived, Cutie stops collection and shows the red message "Collection stopped
  because Cutie was in the background." The same stop and message also cover a
  connection that fails outright while hidden (Edge/Chrome losing the server during a
  long lid-close) — there is one code path (`stopForBackground()`) and one message for
  both causes. This replaced the earlier yellow "Some samples were not collected"
  notice, which warned but kept collecting; that middle state is gone; the previous
  30 s / 50%-of-throttled-rate threshold carried over unchanged, just with a different
  consequence.
- **Data is trimmed at the same stop.** Everything from the moment the page was
  hidden onward is discarded: the raw probes behind the `.cutie` save file, the chart
  history, and the "recent 10 s average" tiles in the Latency Monitor panel. The
  panel's running totals (Sent/Received/Lost, current latency/jitter) are left as the
  real lifetime counts — they are diagnostic, not part of the trimmed story. Reloading
  a saved `.cutie` file reproduces the same trimmed charts, since they are rebuilt from
  the (already trimmed) saved probes.
- **Safari header notice.** Safari is the one browser that goes to zero data the
  moment its window is covered or backgrounded (case 3-5 above), so the header always
  shows "Cutie window must remain visible" when Cutie detects Safari (user-agent
  sniffing in `browser-detect.ts`; there is no feature-detection API for this).
- **Two-hour limit.** When the page becomes visible, a session older than two hours
  stops with the green "Collection stopped after two hours." message. `disconnect()`
  also turns an `error`, `timeout` or `background` stop into that same stop when the
  session is past two hours, because the failed-connection or background-stop event
  can reach the page before the visibility event. The two-hour `setTimeout` is still
  there for pages that are not throttled. The two-hour message always wins over the
  background one, but if the hide leading into it was itself useless (the same
  30 s / 50%-of-throttled-rate check as a background stop), the data is trimmed the
  same way before disconnecting — see "Real lid-close case" below.
- **No auto-reconnect.** A background stop, or any other dropped connection, ends the
  session; the user clicks Start.
- **Chart gaps.** The chart line is not drawn between two points more than 30 s apart
  (`src/lib/chart-gaps.ts`); the dots stay. This still matters for the "kept going"
  browsers (case 3-5, Chrome/Firefox/sometimes Edge), where a hidden period's sampling
  can be irregular without crossing the background-stop threshold.
- **No false loss on wake-up.** When the loss check itself has been stalled for more than
  its 2 s timeout, the probes that expired in the meantime are dropped, not counted lost
  (`latency-probe.ts`). The log says "Forgave N pending probe(s) after a Xs stall".
  Probes that time out while the page is running still count as lost.
- **Server connection state.** Only `closed` ends a connection. `disconnected` and
  `failed` are logged as "may recover" / "may still recover" and the connection stays
  registered; `connected` afterwards is logged as "Connection recovered".
- **Client button state.** The page follows `sessionStatus` in `webrtc.ts`, not the raw
  `connectionState`. On changing SSID with 0.3.9, Rich saw the button switch to Start
  within a couple of seconds, and "Lost connection to the server..." about 30 s later
  (browser not recorded). Since 0.4.0 the button stays Stop until the session ends.
- **Server timeout.** Every connection is closed 2 h 10 min after it started, whatever its
  state, checked once a minute (`reapExpiredConnections()` in `webrtcRegistry.ts`). A
  Cutie session stops itself at 2 h, and the longest recovery seen was 35 minutes. Earlier
  versions left sessions alive for days. `/api/stats` lists such a connection under
  `oldConnections` with the reason `Server timeout after 2h10m`.

The server log also shows when a window is hidden or shown: `lifecycle-beacon.ts` sends
`visibility-hidden` and `visibility-visible` beacons to `/api/beacon`, which the server
logs as `{"connectionId":...,"reason":"visibility-hidden","state":"hidden"}`. Compare
those times with the `Connection disconnected`, `Connection failed` and `Connection
recovered` lines to see how long a hidden window kept its connection. These beacons had been commented out since 2025-12-15 and were
turned back on on 2026-09-20.

Removed: the `sleep` stop reason and its messages, `isMobile()`, and the diagnostic
logging used to collect the measurements above. Cutie now logs one line each time the
page becomes visible ("Visible again after N s hidden: received M probes ...").

Deliberately not done: flagging hidden-period samples despite their small upward latency
bias.

## Real lid-close case, all four browsers (2026-09-21, 0.3.5)

First real-world test of the 2026-09-21 behavior above, run against the 0.3.5 server on
another machine, all four browsers open at once, lid closed about 22:40.

- Chrome and Edge: "Lost connection to the server..." — the connection failed outright,
  as expected.
- Firefox: stopped cleanly at the two-hour mark.
- Safari: also stopped with "Collection stopped after two hours.", but the chart showed
  one extra point about a minute after the otherwise-clean cutoff. The saved `.cutie`
  file showed why: probing ran normally until 22:39:50, then two ~21 s gaps, then one
  last probe at 22:40:36 (an 11 ms round trip — a real reading, not a glitch) right as
  the lid finished closing, then nothing for hours until the lid reopened.
- Root cause: the two-hour check in `handleVisibilityChange()` returns immediately once
  it decides to stop, before the background-stop trim check ever runs. A session that
  ends via the two-hour rule was never trimmed, even when (as here) it had actually been
  hidden and useless for hours beforehand.
- Fix (implemented 2026-09-22): the two-hour branch now also runs the background-stop
  threshold check against the hide that preceded it, and trims (`trimBackgroundData()`,
  the same code `stopForBackground()` uses) before disconnecting if it says the hide was
  useless. The reported reason and message are unchanged — still `'auto'` / "Collection
  stopped after two hours." — only the trimmed data and `collectionEndAt` change. A
  two-hour stop reached from the foreground, or after only a short hide, is unaffected.
  This does not retroactively fix an already-saved `.cutie` file.

## Overnight tab-switch test, all four browsers (night of 2026-09-22, 0.3.5)

Rich's report, not yet investigated. All four browsers ran Cutie against the remote
server. In each, he then opened another tab on a fairly static page and left it
overnight (case 3 in the matrix above, but for hours rather than minutes).

- All four ended with "Collection stopped after two hours."
- Firefox and Chrome collected for the whole two-hour session.
- Edge and Safari stopped collecting after a few probes.

This matches the case-3 row of the matrix: Edge and Safari collect nothing in a
background tab. The two-hour message won over the background one, which is how it was
designed to work. Open questions:

- Did the two-hour-stop trim (2026-09-22 fix) run, so that the few probes collected
  after the tab switch were discarded? Was that fix deployed on the server used for
  this test?
- Should a session that was useless for nearly all of its two hours say more than
  "Collection stopped after two hours."?

## Firefox overnight: echoes arrive in growing bursts (night of 2026-11-24, 0.3.9)

Saved as `Test Cases/Cutie_Collection stopped after 2 hours-2026-11-25_00-41-28.cutie`.
Firefox 161 on macOS, remote backend `cutie.richb-hanover.com`, started 00:41:28 and ran
the full two hours. Totals: 18,002 sent, 14,878 received, 2,895 lost (16.1%).
Rich suspected the backend had failed. It had not: echoes kept arriving until 02:41:19,
7 s before collection stopped.

| Time        | Probe rate | Latency p50                | Lost         | Longest gap between echoes |
| ----------- | ---------- | -------------------------- | ------------ | -------------------------- |
| 00:41–01:02 | 10/s       | 36 ms (normal)             | 0            | ~0.2 s                     |
| 01:02–01:16 | 1/s        | rose steadily, 92 → 950 ms | ~0           | 1.1 → 2.0 s                |
| 01:16–02:41 | 1/s        | ~1,000 ms, flat            | rose to ~80% | 2.5 → 11 s                 |

- At 01:02:00 the page was hidden and the probe rate dropped to 1/s, as expected.
- From then on, echoes did not arrive one by one. They came in bursts (often two probes
  received within a few ms of each other), and the gap between bursts grew almost
  linearly, from about 1 s right after the hide to about 11 s at the end.
- The latency of received probes is spread evenly from 0 to 2 s. That is what replies
  held back and then released together look like, not real network delay.
- Once the gap between bursts passed 2 s (about 01:16), probes waiting in a burst
  passed `LOSS_TIMEOUT_MS` and were counted lost, so loss grew with the gap. Most of
  those "lost" probes probably did come back late; late echoes are ignored and not
  recorded, so the file cannot confirm this.
- 227 sequence numbers (between 13309 and 17966) have no row at all. Those are probes
  forgiven by `recordLostProbes()` after a stall, which means the page's own loss-check
  timer sometimes ran more than 2 s late. Gaps between sends also reached 3 to 6 s.

This differs from the earlier Firefox measurement above (hidden 469 s, latency p50
3 ms). That test lasted about 8 minutes; here the trouble took several minutes to show
and grew for over an hour and a half. The growth started exactly at the hide, which
points to Firefox's handling of a long-hidden page rather than the server or the
network, but the `.cutie` file alone cannot tell whether the echoes were held in
Firefox or on the server. Open questions:

- Does the server log for 01:02–02:41 (connection `7206f792-4223-4259-92c6-ef124c9fddc6`)
  show anything unusual?
- Does the same overnight run stay clean with the Firefox tab kept visible?
- Does Chrome, hidden overnight, show the same growing bursts?
- Is something in the client doing more work per probe as the session grows, which
  Firefox's background budget throttling would turn into longer and longer delays?

Still untested: Windows and Linux; Edge with a page hidden for 2 hours; minimized
windows; mobile browsers; what decides whether Safari's client ends up `failed` on
return; the chart gap and the loss forgiveness in a real browser (both are covered by
unit tests only). The background-stop, data-trim and Safari-header-notice behavior
above (2026-09-21) is likewise covered by unit tests only, not yet exercised against a
real hide/sleep in each of the four browsers, apart from the Safari case just above.
