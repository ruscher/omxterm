# Phase: System Monitor

Status: **delivered on the branch, remote round trip pending validation.**
Commits: `bc7848bb` (feature), `c4a4db5d` (performance).
Contract: [`docs/spec.md` → System Monitor](../spec.md#system-monitor),
[ADR 0047](../adr/0047-measure-ssh-hosts-through-the-sessions-existing-connection.md).

## What was built

- Shared contract and validators: `src/shared/system-monitor.ts`.
- Linux `/proc` and coreutils parsers shared by local and remote paths:
  `src/main/system-metrics-proc.ts` (CPU deltas, meminfo, net/dev, df, ps,
  load, os-release, thermal zones, hwmon CPU sensors).
- Local collector: `src/main/system-metrics-local.ts` (Linux `/proc`/`/sys`,
  portable Node figures on macOS and Windows).
- SSH probe: `src/main/system-metrics-remote.ts` (fixed one-line script) and
  `monitorProbeArguments` in `src/main/ssh-command.ts`.
- Service and trusted IPC: `src/main/system-monitor-wiring.ts`.
- Preload bridge: `src/preload/monitor-bridge.ts`.
- Renderer: `src/renderer/monitor/` (sampler, status bar, panel, DOM
  helpers, mount, CSS) and `src/renderer/preferences/monitor-page.ts`.
- Config section `monitor` (strict schema, defaults, complete-config writer,
  Preferences), action `toggleMonitor`, menus, toolbar button, en/pt-BR.

## Decisions

- Default off. Nothing is measured unless the status bar or the panel is
  visible and the window is shown.
- SSH: only through an existing ControlMaster (`-O check` first, then
  `ControlMaster=no`, `BatchMode=yes`, `-T -x -a`). No new login, no agent.
- Unknown values are "Unavailable", never estimated.
- CPU temperature comes from the processor's hwmon sensor; GPU and NVMe
  sensors are never reported as CPU temperature.

## Evidence

- [x] Unit tests: `test/unit/system-monitor.test.ts` (33),
      `test/unit/renderer-system-monitor.test.ts` (6); full suite 230 files,
      2,698 tests passing.
- [x] Real-machine data check (Manjaro, Ryzen 7 5700G): local collector and
      the remote probe run through `sh` produce valid samples; memory 31.8%
      vs `free -m` 31.6%; CPU temperature 57 °C from `k10temp`.
- [x] Real application (isolated `XDG_CONFIG_HOME`): status bar, panel,
      Preferences page and status-bar context menu verified; Preferences
      changes rewrote `config.json` and updated the bar live.
- [x] Performance measured (see [19-performance.md](19-performance.md)).
- [ ] Real SSH round trip through a ControlMaster (needs a host with key
      authentication; do not change the user's `authorized_keys` without
      consent).
- [ ] macOS and Windows runs (portable figures path).
- [ ] Graphical integration test for the status bar.

## Open items

- Monitor in its own window (F-04), GPU/VRAM (F-05), metric export.
- Dedicated probes for macOS and BSD remote hosts.
- Disk I/O rates and per-interface network breakdown.
- A user-chosen remote folder for the disk figure (today `/` and `$HOME`).
