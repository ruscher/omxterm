# Feature matrix: Zashterminal → OMXTerm

Audit date: 2026-11-28. Zashterminal at `3478a26` (0.8.43, GPL-3.0-or-later,
Python/GTK4/libadwaita/VTE). OMXTerm fork at `c4a4db5d` on
`feature/omxterm-next-generation` (0.22.2 line, MIT, Electron/TypeScript/
Restty/Ghostty). Evidence is a file path or a verified run; "README" alone is
never evidence of a working feature.

**Classification:** SUPERIOR (OMXTerm better) · EQUIVALENT · INCOMPLETE ·
NEEDS-IMPROVEMENT · MISSING · PARTIAL · PLATFORM-INCOMPATIBLE · BLOCKED ·
VALIDATED (implemented here and verified).

**Priority:** P0 critical … P5 experimental (scale in the strategic plan).
**Complexity:** S (≤1 day) · M (≤1 week) · L (≤3 weeks) · XL.

## Summary table

| ID   | Feature                                  | Zashterminal evidence                                    | OMXTerm evidence                                                                                           | Class                 | Pri | Cx  |
| ---- | ---------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------- | --- | --- |
| F-01 | System Monitor: status bar               | `ui/status_controller.py`, `ui/widgets/status_bar.py`    | `src/renderer/monitor/status-bar.ts`                                                                       | VALIDATED             | P3  | M   |
| F-02 | System Monitor: side panel               | `ui/widgets/monitor_panel.py`, `utils/system_metrics.py` | `src/renderer/monitor/monitor-panel.ts`                                                                    | VALIDATED             | P3  | M   |
| F-03 | Monitor over SSH (reuse connection)      | `utils/system_metrics.py` (per-tab, no new login)        | `src/main/system-metrics-remote.ts`, ADR 0047                                                              | PARTIAL¹              | P3  | M   |
| F-04 | Monitor in its own window, always on top | expanded monitor window (`docs/gallery/16-…`)            | —                                                                                                          | MISSING               | P4  | M   |
| F-05 | GPU / VRAM metrics                       | monitor window, "when the host has them"                 | —                                                                                                          | MISSING               | P4  | M   |
| F-06 | Connection history panel                 | `ui/widgets/history_panel.py`                            | recent sessions inside Sessions sidebar                                                                    | PARTIAL               | P3  | S   |
| F-07 | Saved, named layouts (beyond restore)    | layouts in sessions tree, palette `@`                    | `src/main/workspace-service.ts` restores last session only                                                 | MISSING               | P2  | M   |
| F-08 | Search across all tabs and panes         | `ui/window_search_broadcast.py` (All tabs scope)         | per-pane find only (`docs/usage.md` → Searching)                                                           | MISSING               | P2  | M   |
| F-09 | Regex / case options in find             | same file                                                | Restty search (literal)                                                                                    | NEEDS-IMPROVEMENT     | P3  | M   |
| F-10 | Broadcast to selected tabs/panes         | `ui/window_search_broadcast.py`, orange outline          | broadcast to all panes of one tab; Command Manager multi-run                                               | PARTIAL               | P2  | M   |
| F-11 | Command palette prefixes `@` `>`         | `ui/dialogs/command_palette_dialog.py`                   | `src/renderer/command-palette.ts` (actions + sessions, no prefixes)                                        | PARTIAL               | P3  | S   |
| F-12 | Import SecureCRT (incl. Password V2)     | `utils/crypto.py`, `sessions/`                           | —                                                                                                          | MISSING               | P3  | M   |
| F-13 | Import PuTTY `.reg` / `.ini`             | `utils/putty_import.py`                                  | —                                                                                                          | MISSING               | P3  | S   |
| F-14 | Import mRemoteNG `confCons.xml`          | `utils/mremoteng_import.py`                              | —                                                                                                          | MISSING               | P3  | M   |
| F-15 | Import OpenSSH `~/.ssh/config`           | `utils/ssh_config_parser.py`                             | `src/main/ssh-config-import.ts`                                                                            | EQUIVALENT            | —   | —   |
| F-16 | Import from Zashterminal / AshyTerm JSON | `sessions/storage.py` format                             | OMXTerm JSON import/export only                                                                            | MISSING               | P3  | S   |
| F-17 | Balabit / One Identity PAM gateway       | `terminal/manager_balabit.py`                            | —                                                                                                          | MISSING               | P4  | M   |
| F-18 | SSH error banner with guidance           | `ui/widgets/ssh_error_banner.py`                         | Solution dialog, ADR 0039                                                                                  | EQUIVALENT            | —   | —   |
| F-19 | Stored SSH passwords in keyring          | `utils/security.py`                                      | ADR 0037 (`src/main/session-passwords.ts`)                                                                 | EQUIVALENT            | —   | —   |
| F-20 | File manager: transfer queue dialog      | `filemanager/transfer_dialog.py`, `transfer_manager.py`  | per-transfer progress and cancel (`src/main/remote-transfers.ts`)                                          | PARTIAL               | P3  | M   |
| F-21 | File manager: recursive filter           | `filemanager/manager.py`                                 | filter current folder only                                                                                 | MISSING               | P4  | S   |
| F-22 | File manager: rich hover previews        | —                                                        | `src/renderer/files/file-hover-preview.ts`                                                                 | SUPERIOR              | —   | —   |
| F-23 | AI providers (12 + custom endpoint)      | `terminal/ai_providers.py`                               | 8 providers (`src/shared/assistant.ts`); no OpenAI, Anthropic, xAI, DeepSeek, Perplexity, Together, custom | PARTIAL               | P3  | M   |
| F-24 | Color schemes (30, default GitHub Dark)  | `settings/` schemes                                      | 14 schemes (`src/shared/terminal-schemes.ts`)                                                              | PARTIAL               | P4  | S   |
| F-25 | Pywal / wallpaper-derived theme          | `utils/pywal_worker.py`, `utils/wallpaper.py`            | —                                                                                                          | MISSING               | P5  | M   |
| F-26 | UI follows terminal theme                | `utils/theme_engine.py`                                  | `--omx-*` tokens derived from the terminal theme                                                           | EQUIVALENT            | —   | —   |
| F-27 | KWin per-window blur strength            | `native/kwin-blur/` (C++ effect, private KWin API)       | blur on/off (`src/main/window-background-effects.ts`)                                                      | BLOCKED²              | P5  | XL  |
| F-28 | Activity rail (vertical panel switcher)  | `ui/widgets/activity_rail.py`                            | header toolbar + sidebar tabs                                                                              | NEEDS-IMPROVEMENT     | P4  | S   |
| F-29 | Output highlighting (50+ rule sets)      | `settings/highlights.py`, `terminal/highlighter/`        | AshyTerm's 51 rule sets, editor                                                                            | EQUIVALENT            | —   | —   |
| F-30 | Input syntax highlighting (Pygments)     | `terminal/highlighter/shell_input.py`                    | —                                                                                                          | MISSING               | P5  | L   |
| F-31 | Command Manager with forms               | `data/command_manager_models.py`, dialog                 | `src/renderer/commands/` (56 commands, forms, multi-run)                                                   | EQUIVALENT            | —   | —   |
| F-32 | Shortcut editor with conflicts           | `ui/dialogs/shortcuts_dialog.py`                         | Preferences → Shortcuts                                                                                    | EQUIVALENT            | —   | —   |
| F-33 | Session transcripts (logging)            | `utils/transcript.py`                                    | Save Output to File (manual)                                                                               | PARTIAL               | P4  | M   |
| F-34 | TFTP server for network devices          | `ui/dialogs/tftp_server_dialog.py`                       | —                                                                                                          | MISSING               | P5  | M   |
| F-35 | File-manager integration ("open here")   | `usr/share/kio`, `nautilus-python`, `nemo/actions`       | —                                                                                                          | MISSING               | P3  | S   |
| F-36 | Self-updater                             | `utils/updater.py`                                       | — (packages only)                                                                                          | MISSING               | P4  | M   |
| F-37 | Interface languages                      | 30 `.po` catalogs in `locale/`                           | English and Brazilian Portuguese                                                                           | PARTIAL               | P3  | M   |
| F-38 | Backup and restore                       | `utils/backup.py`                                        | encrypted `.omxbackup` (scrypt + AES-256-GCM)                                                              | SUPERIOR              | —   | —   |
| F-39 | Cross-platform (macOS, Windows, ARM64)   | Linux only (WSL experimental)                            | native packages on three systems, two architectures                                                        | SUPERIOR              | —   | —   |
| F-40 | GPU terminal core, Kitty images          | VTE                                                      | Restty + Ghostty WASM, Kitty images                                                                        | SUPERIOR              | —   | —   |
| F-41 | Niri decorations, dead keys handling     | `utils/niri_decoration.py`, `utils/dead_keys.py`         | Electron/Chromium input handling                                                                           | PLATFORM-INCOMPATIBLE | —   | —   |

¹ The real ControlMaster round trip has not been executed yet: no SSH host
with key authentication was available without changing the user's
`authorized_keys`. The probe script itself was run on real Linux through
`sh` and its output validated; argument construction and the service are
unit-tested. See [05-system-monitor.md](05-system-monitor.md).

² The Zashterminal effect links KWin's private, unversioned C++ API and is
GPL. An OMXTerm equivalent needs an independent effect, built and validated
per KWin release; see the strategic plan before investing.

## Acceptance criteria for the next candidates

- **F-08 Search across all tabs:** one find bar with a scope switch (pane,
  tab, window); results counted per pane; Next/Previous moves focus to the
  pane and tab holding the match; scans run off the input path with a
  cancellable, time-bounded job; regex patterns pass the same safety check
  the highlighter uses; scrollback of 100,000 lines in 16 panes stays
  responsive (measured).
- **F-07 Saved layouts:** save the current window as a named layout
  (tabs, groups, splits, ratios, folders, sessions, startup commands);
  open, rename, duplicate, delete, import and export; palette `@` lists
  them; processes are started fresh, never "restored"; stored as
  Application Data with the existing document store and backup.
- **F-10 Selective broadcast:** choose targets across tabs; targets get a
  visible outline and a counter; destructive-looking commands and
  production-marked sessions ask again; password prompts are never
  broadcast.
- **F-12–F-14, F-16 Importers:** preview with duplicate detection and
  selection, folder structure kept, a report of skipped entries; written
  from the formats' public descriptions (see licensing rules).
