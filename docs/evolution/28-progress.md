# Progress log

Newest first. Each entry: what was done, evidence, what is pending, next.
Branch: `feature/omxterm-next-generation` (local; not pushed).

## 2026-11-28 — Session 1

**Done**

- Phase 0 audit of both repositories; feature matrix; license rules.
- Baseline: typecheck clean; 228 unit files / 2,659 tests passing.
- Phase 1 System Monitor implemented (`bc7848bb`): status bar, Monitor
  panel, Preferences page, `monitor` config section, `toggleMonitor`
  action, SSH probe over the existing ControlMaster (ADR 0047), en/pt-BR.
- Real-app check found and fixed: invalid `font` shorthand (serif status
  bar), indicators truncated by flex shrink, selected sidebar tab out of
  view, `x64` instead of `x86_64`, PID/name columns touching, CPU
  temperature missing on AMD (hwmon `k10temp` instead of thermal zones).
- Performance: measured the panel at 3.45% CPU and +80 MiB; root cause
  Electron's promise `readFile` on ~550 procfs files; fixed with chunked
  synchronous reads (`c4a4db5d`): 0.85% CPU, memory back to baseline.
- Final gate: format, lint, typecheck, 230 unit files / 2,698 tests, build.

**Evidence:** [05-system-monitor.md](05-system-monitor.md),
[19-performance.md](19-performance.md), screenshots taken from the running
app over a local DevTools port (kept outside the repository).

**Pending**

- [ ] Real SSH round trip through a ControlMaster (needs a key-auth host).
- [ ] macOS and Windows runs of the monitor.
- [ ] Graphical integration suites (need an idle desktop).
- [ ] Upstream decision (strategic plan S-01) before Phase 3 layouts.

**Next:** Phase 2 (all-tabs search and selective broadcast), unless the
upstream decision changes the order.
