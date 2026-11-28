# Performance measurements

All numbers here were measured; nothing is estimated. Each run states its
method so it can be repeated.

## Machine and method

- Manjaro (Big WindowMaker, Wayland session, X11 app backend), kernel
  6.18.63, AMD Ryzen 7 5700G (16 threads), 46 GiB RAM, ~554 processes.
- OMXTerm development build (`npm run build`, `node scripts/dev.mjs .`)
  with an isolated `XDG_CONFIG_HOME`, one window, one idle Bash tab.
- After start-up settles (≥ 10 s), CPU is the sum of `utime + stime` ticks
  of every OMXTerm Electron process over 20 s, as a percentage of one core.
  Memory is the sum of `Pss` from `/proc/<pid>/smaps_rollup` (proportional,
  so shared pages are not double-counted). Monitor interval: 2 s.
- Scripts are kept in the session scratchpad, not in the repository; the
  method above is enough to reproduce them.

## Baseline and System Monitor cost

| Scenario (idle Bash tab)                | CPU (one core) | PSS      |
| --------------------------------------- | -------------- | -------- |
| Monitor off (baseline)                  | 0.30%          | ~355 MiB |
| Status bar on                           | 0.50–0.55%     | ~358 MiB |
| Status bar + Monitor panel, first build | 3.45%          | ~435 MiB |
| Status bar + Monitor panel, after fix   | 0.85%          | 351 MiB  |

Two runs per scenario agreed within 0.05 percentage points and 3 MiB.

Per-process breakdown with a sidebar panel open (20 s):

| Process  | Files panel (control) | Monitor, first build | Monitor, after fix |
| -------- | --------------------- | -------------------- | ------------------ |
| main     | 0.40%, 95 MiB         | 3.15%, 177 MiB       | 0.65%, 95 MiB      |
| renderer | 0.25%, 153 MiB        | 0.20%, 161 MiB       | 0.25%, 151 MiB     |
| GPU      | 0.05%, 57 MiB         | 0.05%, 57 MiB        | 0.05%, 58 MiB      |

**Root cause of the first build's cost:** inside Electron 43's main process,
reading the ~550 `/proc/<pid>/stat` files of one process scan with
`fs.promises.readFile` cost 51 ms of CPU (27 ms wall); `original-fs` cost
the same, so asar patching is not the reason. Synchronous reads of these
tiny procfs files cost 4.4 ms. In plain Node 26 the async version costs
7.5 ms. The scan now reads synchronously in chunks of 64 with an event-loop
yield between chunks (`c4a4db5d`).

## Still to measure

- Cold and warm start-up time (before/after each phase).
- Input-to-paint latency and scrolling frame rate.
- Many tabs, many SSH sessions, large scrollback, long-running memory growth.
- The same scenarios on macOS and Windows.
