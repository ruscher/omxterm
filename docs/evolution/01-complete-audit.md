# Audit of OMXTerm and Zashterminal

Date: 2026-11-28. The strategic conclusions drawn from this audit are in
[../PLANEJAMENTO-ESTRATEGICO.md](../PLANEJAMENTO-ESTRATEGICO.md); the
feature-level comparison is in [02-feature-matrix.md](02-feature-matrix.md).

## OMXTerm (this fork, 0.22.2 line)

**Architecture.** Electron 43 main process owns windows, PTYs (`node-pty`),
configuration, SSH launch through the system OpenSSH client, SFTP, the
credential store, AI requests and logging (`src/main/`, ~120 modules). A
typed preload exposes nine frozen bridges with validation on both sides
(`src/preload/`). The renderer (`src/renderer/`) hosts tabs, splits, the
sidebar panels (Sessions, Commands, Files, Assistant, now Monitor), the
command palette, Preferences and previews. The portable Terminal Surface
(`src/terminal-surface/`) wraps Restty and Ghostty's WASM core behind an
adapter. Strict, versioned `config.json` with hot reload (ADRs 0002, 0003);
Application Data documents (sessions, commands, highlights, workspace) beside
it (ADR 0034).

**Security posture (verified in code).** Renderer `sandbox: true`,
`contextIsolation: true`, `nodeIntegration: false`, `webSecurity: true`
(`src/main/terminal-window.ts:113`); CSP `default-src 'self'`,
`connect-src 'none'` (`src/renderer/index.html`); trusted-sender IPC
(`src/main/trusted-ipc.ts`); literal argv everywhere; secrets via
`safeStorage`; logs exclude terminal payload (ADR 0004). The Chromium
sandbox is disabled on Linux by design (ADR 0024).

**Quality gates.** Prettier, oxlint with `--deny-warnings` and structural
limits (complexity 24, 500 lines/file, 250 lines/function), TypeScript 7
strict, Vitest. 230 unit test files (2,698 tests) and 58 graphical/native
integration suites. CI matrix: Linux x64/ARM64, Windows x64/ARM64, macOS
ARM64/x64 for unit tests and build; native PTY suites and packaging on
Linux. Packages: DMG, AppImage, DEB, RPM, NSIS, Arch PKGBUILD.

**Dependencies.** Runtime: `node-pty` 1.1.0, `restty` 0.3.0, `text-shaper`
0.1.28. `npm audit --omit=dev`: 0 vulnerabilities. Full tree: 10 (9
moderate, 1 high: `undici`), all in development tooling.

**Repository state.** 451 commits; 103 commits (now 105) not in upstream;
**867 upstream commits not in this fork** since 2026-10-24 (upstream at
0.38.1-dev). Issues are disabled on `ruscher/omxterm`; the About dialog's
"Report an Issue" opens upstream's tracker
(`src/main/application-about.ts:11`). No TODO/FIXME markers in `src/`.

## Zashterminal (reference, 0.8.43)

Python 3, GTK4, libadwaita, VTE; ~67,500 lines in `src/zashterminal/`
across `core`, `filemanager`, `sessions`, `settings`, `state`, `terminal`,
`ui`, `utils`. Highlights beyond OMXTerm: system monitor with SSH metrics,
history panel, saved layouts, all-tabs search, selective broadcast, palette
prefixes, SecureCRT/PuTTY/mRemoteNG importers, Balabit PAM, TFTP server,
transcripts, updater, KIO/Nautilus/Nemo integrations, Pywal, KWin per-window
blur effect (`native/kwin-blur`, private KWin API, Fedora 44/KWin 6.8.2
only), 30 locales. Linux only (WSL experimental). GPL-3.0-or-later.

## Baseline (before this effort)

- `npm run typecheck`: clean. Unit tests: 228 files, 2,659 tests passing.
- Runtime baseline: see [19-performance.md](19-performance.md).

## Limitations of this audit

- Zashterminal was not run (GTK app; code, README and gallery were read).
- No macOS or Windows machine was used; claims for them come from CI
  configuration and code, not runs.
- No SSH server with key authentication was available without changing the
  user's account, so remote features were not exercised end to end.
- Graphical integration suites were not run (they take over the desktop).
