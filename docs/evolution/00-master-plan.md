# Master plan: OMXTerm evolution

Phases are ordered by priority and dependency. Feature IDs (`F-nn`) refer to
[02-feature-matrix.md](02-feature-matrix.md); priorities (P0–P5) and the
reasoning behind them are in
[../PLANEJAMENTO-ESTRATEGICO.md](../PLANEJAMENTO-ESTRATEGICO.md).

> **Gate before Phase 2:** the upstream decision (S-01 in the strategic
> plan). Upstream OMXTerm already ships saved layouts, an extension system
> and shell-integration marks. Building F-07 or an extension mechanism here
> before deciding would duplicate work that may later have to be discarded.

```mermaid
flowchart LR
  P0[Phase 0<br/>Audit and baseline] --> P1[Phase 1<br/>System Monitor]
  P1 --> G{Upstream<br/>decision}
  G --> P2[Phase 2<br/>Find and broadcast]
  G --> P3[Phase 3<br/>Layouts and history]
  P2 --> P4[Phase 4<br/>Imports and AI providers]
  P3 --> P4
  P4 --> P5[Phase 5<br/>Themes, locales, integrations]
  P5 --> P6[Phase 6<br/>Experimental: blur, Pywal, TFTP]
```

## Phase 0: audit and baseline ✅

- [x] Audit both projects ([01-complete-audit.md](01-complete-audit.md)).
- [x] Feature matrix ([02-feature-matrix.md](02-feature-matrix.md)).
- [x] Unit and type baseline (228 files, 2,659 tests; typecheck clean).
- [x] Runtime baseline for the monitor ([19-performance.md](19-performance.md)).
- [ ] Start-up time and input-latency baseline.

## Phase 1: System Monitor (F-01–F-03) 🟢 delivered, validation pending

- [x] Status bar, panel, Preferences, action, menus, translations.
- [x] Local collector (Linux full; macOS/Windows portable figures).
- [x] SSH probe over the existing ControlMaster (ADR 0047).
- [x] Tests, real-machine data check, real-app check, performance fix.
- [ ] Real SSH round trip; macOS and Windows runs.
- [ ] F-04 monitor window, F-05 GPU (P4, later).

## Phase 2: find and broadcast (F-08, F-09, F-10, F-11) — P2

Scope: all-tabs search with regex/case, selective broadcast with production
guard, palette prefixes. Documents to open: `10-global-search.md`,
`11-broadcast.md`, `12-command-palette.md`.

## Phase 3: layouts and history (F-07, F-06, F-33) — P2/P3

Saved named layouts (only after the upstream decision), a history panel
built from the existing recent-sessions data, optional transcripts.
Documents: `09-workspace-layouts.md`, `06-session-management.md`.

## Phase 4: migration and AI (F-12–F-17, F-23) — P3

Importers with preview and report; missing AI providers and a custom
OpenAI-/Anthropic-compatible endpoint with redaction before sending.
Documents: `06-session-management.md`, `14-ai-assistant.md`.

## Phase 5: themes, languages, integrations (F-24, F-35, F-37, F-20, F-21) — P3/P4

Licensed palettes from their own projects, Spanish first among new
languages, file-manager "Open in OMXTerm" actions, transfer queue, recursive
filter. Documents: `15-themes.md`, `23-translations.md`, `08-file-manager.md`.

## Phase 6: experimental (F-25, F-27, F-30, F-34, F-36) — P5

Only with a measured user need: Pywal, KWin per-window blur as a separate
optional component, input highlighting, TFTP, updater.
Document: `16-native-blur.md`.

## Cross-cutting, every phase

- [ ] Update `docs/spec.md`, guides and ADRs in the same commit.
- [ ] Unit tests for every module; integration test where a window is involved.
- [ ] Measure before and after ([19-performance.md](19-performance.md)).
- [ ] Record provenance ([25-license-compliance.md](25-license-compliance.md)).
- [ ] Log progress in [28-progress.md](28-progress.md).
