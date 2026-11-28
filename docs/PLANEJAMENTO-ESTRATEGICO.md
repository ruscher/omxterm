# OMXTerm strategic plan

Audit date: **2026-11-28** · Repository: `ruscher/omxterm` (fork of
`luizomf/omxterm`) · Branch audited: `feature/omxterm-next-generation` at
`c4a4db5d` · Language: English, per `AGENTS.md`.

This is the central index for the audit, diagnosis, recommendations and
roadmap. Feature-level detail lives in [evolution/](evolution/README.md);
behavior contracts stay in [spec.md](spec.md) and the [ADRs](adr/README.md).
Nothing in the application reads this file.

**How to read the labels.** **Fact** = verified by a command, a file or a
run named next to it. **Hypothesis** = likely, not verified. **Opinion** =
professional judgment. **Recommendation** = proposed action.

---

## 1. Executive summary

OMXTerm (this fork) is a well-engineered, security-conscious, cross-platform
terminal with an unusually strong testing and documentation culture: strict
lint limits, 2,698 unit tests, 58 native/graphical suites, 47 ADRs and a
1,800-line product contract. Its feature set already matches most of
Zashterminal's, and since this session it also has a System Monitor that
reads SSH hosts through the session's existing connection.

Its biggest problem is not code. **Fact:** the fork is 867 commits behind
upstream (0.22.2 line vs upstream 0.38.1-dev), while sharing upstream's app
ID, executable name and configuration file, each side rejecting the other's
configuration keys. Users who install both break one of them. Bug reports
from the fork's About dialog go to upstream, which runs different code,
while the fork's own issue tracker is disabled. Upstream has meanwhile
moved to an extension architecture, an agent API (MCP), shell-integration
marks and its own design system: much of what this fork plans to build
(saved layouts, extensibility) already exists there.

**The recommendation that matters most:** decide the relationship with
upstream before building more large features (S-01). Everything else is a
normal, healthy backlog.

## 2. Objectives of the project (as understood)

1. A fast, beautiful, cross-platform terminal on the Ghostty core.
2. A workstation for sysadmins: sessions, files, monitoring, commands and
   optional AI in one window, local and over SSH.
3. Keep OMXTerm's identity: privacy by default (no telemetry, no network of
   its own), strict and transparent configuration, literal arguments,
   minimal renderer privilege.
4. Bring the best of AshyTerm and Zashterminal to macOS and Windows too.

## 3. Methodology

- Read: README, `AGENTS.md`, `CONTEXT.md`, `CONTRIBUTING.md`, spec, ADR
  index, configuration and usage guides, CI workflows, packaging config.
- Measured: unit/type/lint/build gates; runtime CPU and PSS of the app in
  four scenarios with two runs each ([evolution/19-performance.md](evolution/19-performance.md)).
- Ran: the real application with an isolated configuration, inspected and
  captured over a local DevTools port; the System Monitor's collectors
  against the real machine.
- Compared: Zashterminal source tree, README and gallery; upstream OMXTerm
  history (`git fetch upstream`, commit subjects, configuration schema).
- Queried: `npm audit`, GitHub issues and pull requests of fork and upstream.
- Not done (see §20): macOS/Windows runs, graphical integration suites,
  remote SSH end to end, user interviews.

## 4. Current state at a glance

| Area                | Fact                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------- |
| Size                | ~50,000 lines of TypeScript in `src/`; 230 unit test files; 58 integration suites        |
| Gates               | Prettier, oxlint (deny warnings, structural limits), `tsc` strict, Vitest — all green    |
| Platforms           | CI on Linux/Windows/macOS × x64/ARM64; packages DMG, AppImage, DEB, RPM, NSIS, PKGBUILD  |
| Runtime deps        | `node-pty` 1.1.0, `restty` 0.3.0, `text-shaper` 0.1.28; `npm audit --omit=dev`: 0 issues |
| Dev deps            | 10 advisories (9 moderate, 1 high in `undici`), tooling only                             |
| Idle cost           | 0.30% of one core, ~355 MiB PSS (one window, one tab, Linux)                             |
| Upstream divergence | 105 commits ahead, 867 behind; upstream 0.38.1-dev                                       |
| Community           | Fork issues disabled; About → Report an Issue opens upstream (`application-about.ts:11`) |

## 5. Strengths

1. **Security architecture** (fact): sandboxed, context-isolated renderer;
   CSP with `connect-src 'none'`; trusted-sender IPC; validation on both
   sides of preload; literal argv; secrets in the OS keychain; logs free of
   terminal payload; OSC 52 write-only; host keys never auto-accepted.
2. **Engineering discipline** (fact): structural lint limits enforced in CI,
   strict types, ADRs for every boundary, spec updated with behavior.
3. **Cross-platform reach** (fact): native ARM64 and x64 packages for three
   systems; Windows shells, ConPTY specifics and PowerShell OSC 7 handled.
4. **Privacy as a product feature** (fact): no telemetry, no network
   requests unless the AI is enabled.
5. **Thoughtful UX details** (fact): Protected Paste, hover previews,
   Solution dialog for SSH failures, tab groups, file/terminal following.

## 6. Weaknesses

1. **Divergence and identity collision with upstream** (fact, §1).
2. **Remote features lack end-to-end tests** (fact): SFTP, password askpass
   and the new monitor probe are unit-tested, but no test runs a real sshd.
3. **Performance is not tracked over time** (fact): no start-up, latency or
   memory budgets in CI; the monitor's 11× CPU regression was found only by
   manual measurement this session.
4. **Two interface languages** (fact) where Zashterminal ships 30.
5. **Discoverability** (opinion): the header toolbar is now nine icon-only
   buttons; new users must hover to learn them.
6. **Single-maintainer bus factor on the fork** (fact: 141 of the fork's
   own commits are by one author; hypothesis: little review capacity).

## 7. Blind spots

| #    | Blind spot                                                                                                               | Evidence                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| B-01 | Fork and upstream install over each other and break each other's `config.json`                                           | same `appId`, `executableName`, config path; mutually rejected keys      |
| B-02 | Users of the fork report bugs to a project that runs different code; the fork's tracker is off                           | `src/main/application-about.ts:11`; `gh issue list` on the fork          |
| B-03 | 203 upstream fixes since the fork point are not here, including stability work on the same core                          | `git log upstream/main` subjects                                         |
| B-04 | Features planned here already exist upstream (saved layouts, extension catalog, agent API, prompt marks)                 | upstream `feat(saved-layout)`, `feat(extensions)`, `feat(agent)` commits |
| B-05 | Remote code paths can regress silently: no real SSH in any test                                                          | test tree; this session could not run one either                         |
| B-06 | Performance regressions are invisible until someone measures                                                             | §6.3                                                                     |
| B-07 | A strict, non-mutating config combined with "complete the file at start-up" means every new key is a compatibility event | `complete-configuration.ts`; B-01                                        |
| B-08 | Accessibility is designed in (ARIA, focus) but never measured with a screen reader or axe                                | no a11y test in the suite                                                |

**By perspective** (opinion, each one line):
beginner — nine unlabeled icons and a 2,000-line spec, no first-run tour;
power user — wants saved layouts, all-tabs search, selective broadcast;
developer — excellent docs, but the fork/upstream split makes "where do I
contribute?" unclear; maintainer — every upstream fix is a manual port;
designer — two parallel design systems (fork `--omx-*`, upstream's new one);
security expert — strong, but production-host protection and broadcast
guards are missing; performance expert — no budgets; person with a
disability — keyboard paths exist, unverified with assistive tech;
limited hardware — Electron's ~355 MiB floor is the real cost, so optional
features must stay off by default (they do); new contributor — CONTRIBUTING
is good, but issues are disabled; daily user — stable, but cannot report
bugs to the right place; first-time visitor — README is strong, but its
screenshots and version numbers describe two different products.

## 8. Problems identified

| ID   | Problem                                                                                                    | Severity | Files / components                                       |
| ---- | ---------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------- |
| X-01 | Config and package identity collide with upstream (B-01)                                                   | High     | `electron-builder.yml`, `src/main/user-configuration.ts` |
| X-02 | Issue links point to upstream (B-02)                                                                       | High     | `src/main/application-about.ts`, `package.json`          |
| X-03 | Dev-tooling advisories (`undici` high, 9 moderate)                                                         | Low      | `package-lock.json`                                      |
| X-04 | No end-to-end SSH tests                                                                                    | Medium   | `test/`                                                  |
| X-05 | No performance budgets                                                                                     | Medium   | CI                                                       |
| X-06 | Electron promise `readFile` ~7× costlier than Node for procfs (fixed for the monitor; may exist elsewhere) | Low      | `src/main/` file readers                                 |

## 9. Technical debt

- Large coordinator modules near the structural limits
  (`terminal-window-workspace.ts`, `terminal-window-host.ts`,
  `preferences-pages.ts`, `saved-sessions.ts`): each new feature pays a
  refactoring tax. Opinion: introduce a small panel/feature registration
  seam so features plug in without editing the coordinators.
- Feature flags are spread as optional bridge properties; a capability
  registry would make "optional feature" explicit.
- Two copies of the same concepts as upstream (design tokens, settings UI,
  workspace restore) that will diverge further.

## 10. Opportunities

1. **Contribute the fork's differentiators upstream as extensions**
   (Monitor, Command Manager, highlighting, AI assistant): upstream already
   has the catalog and design system to host them.
2. **"Production" sessions:** color, badge and extra confirmation for
   destructive commands and broadcast — a safety feature no mainstream
   terminal does well.
3. **Workflows:** named sequences of Command Manager templates with
   parameters, run on one or many hosts with a preview.
4. **Low-power mode:** one switch that disables blur, animations, the
   monitor and hover previews for VMs and old hardware (WindowMaker users).
5. **SSH fleet view:** the monitor's probe over many sessions at once, as a
   table of hosts (no agent needed).
6. **Shell integration (OSC 133) as an opt-in:** prompt jumps, "copy last
   output", command duration — upstream already proved the approach.

## 11. Risk analysis

| Risk                                           | Likelihood | Impact | Mitigation                                                                                 |
| ---------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------ |
| Users lose a working config by installing both | Medium     | High   | S-02 (distinct identity) or S-01 (re-alignment)                                            |
| Fork falls permanently behind upstream fixes   | High       | High   | S-01, S-03                                                                                 |
| Remote features break unnoticed                | Medium     | Medium | S-04 sshd test fixture                                                                     |
| Performance creeps up with each panel          | Medium     | Medium | S-06 budgets in CI                                                                         |
| GPL code accidentally enters the MIT tree      | Low        | High   | clean-room rules, [evolution/25-license-compliance.md](evolution/25-license-compliance.md) |
| KWin private API effect breaks on each update  | High       | Low    | keep it out of scope (P5)                                                                  |

## 12. Maturity assessment

Scores are opinions grounded in the evidence listed; "max" says what a 10
would need.

| Category                 | Score | Evidence and gaps                                                                                   | To reach 10                                                   |
| ------------------------ | ----- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Architecture             | 8     | Clear process boundaries, portable Surface, ADRs. Coordinators near limits; no feature seam.        | Feature registration seam; capability registry                |
| Code quality             | 9     | Strict types, structural lint, no TODOs, consistent style.                                          | Keep; reduce coordinator size                                 |
| Performance              | 7     | Idle 0.30% CPU, 355 MiB PSS measured. No budgets; Electron floor.                                   | CI budgets for start-up, latency, memory; long-run leak test  |
| Stability                | 7     | Native suites, careful lifecycle ADRs. Behind on 203 upstream fixes.                                | Port upstream fixes; soak tests                               |
| Security                 | 9     | Sandbox, CSP, trusted IPC, literal argv, keychain. Linux Chromium sandbox off by design (ADR 0024). | Production guards; signed releases; fuzz escape parsing       |
| Privacy                  | 10    | No telemetry, no network of its own, AI opt-in, payload never logged.                               | Keep                                                          |
| UX/UI                    | 7     | Polished details; icon-only toolbar, no onboarding.                                                 | First-run tour, labels or tooltips with shortcuts, user tests |
| Accessibility            | 6     | ARIA roles, focus handling, prefers-contrast. Never measured.                                       | axe in CI, screen-reader passes on three systems              |
| Features                 | 8     | Near-parity with Zashterminal plus cross-platform extras.                                           | All-tabs search, layouts, selective broadcast, importers      |
| Compatibility            | 7     | Three systems, two architectures. Collides with upstream installs.                                  | Distinct identity or re-alignment                             |
| Scalability              | 7     | 16 panes/tab, bounded buffers. Not measured with dozens of SSH sessions.                            | Stress tests with numbers                                     |
| Documentation            | 9     | Spec, ADRs, guides, glossary.                                                                       | A short getting-started for beginners                         |
| Tests                    | 8     | 2,698 unit tests; native suites. No real SSH, no a11y, no perf budgets.                             | S-04, S-06, a11y checks                                       |
| Automation               | 8     | Six-target CI matrix, packaging checks.                                                             | Perf and SSH jobs; release automation for the fork            |
| Maintainability          | 6     | Good code; but every upstream change is a manual port and one maintainer carries the fork.          | S-01                                                          |
| Innovation               | 7     | SSH monitoring without agents; hover previews.                                                      | Production guard, workflows, fleet view                       |
| Overall UX               | 7     | Pleasant for experts.                                                                               | Beginner path                                                 |
| Production readiness     | 7     | Releases exist, unsigned/un-notarized by decision; identity collision.                              | S-02, signing when possible                                   |
| Long-term sustainability | 5     | Divergence, closed tracker, single maintainer.                                                      | S-01, S-02, open the tracker                                  |

## 13. Professional opinion

1. **Strategy.** Treat upstream as the platform and this fork as the place
   where sysadmin features are incubated, then delivered as upstream
   extensions or merged patches. A hard fork is viable only with a new name,
   app ID, config directory and its own tracker.
2. **Immediately.** Decide S-01; meanwhile ship S-02 (distinct identity or
   compatible config) and fix the issue link (S-05). Both are small.
3. **Differently.** Not build saved layouts or an extension system here
   while upstream has both.
4. **Keep exactly as is.** The security model, the strict configuration
   with ADRs, literal arguments, privacy defaults, the test discipline.
5. **Remove.** Nothing yet. Candidates once upstream equivalents are
   adopted: duplicated workspace restore and settings UI code.
6. **Rebuild.** The coordinator modules into a feature-registration seam,
   only if the fork remains independent.
7. **Replace technology.** Not Electron: its cost is real (~355 MiB) but the
   cross-platform value and team skills outweigh it. Re-evaluate only if a
   native shell around the same Restty Surface becomes viable.
8. **Implement.** All-tabs search, selective broadcast with production
   guard, importers, Spanish, low-power mode.
9. **Question.** The 0.22.2 "reintegrated line" decision: it kept verified
   code, but at the price of re-merging upstream forever.
10. **Invest more.** End-to-end SSH tests and performance budgets.
11. **Spend less.** Visual parity with a Linux-only GTK app (KWin blur,
    Pywal) before the fundamentals above.
12. **Vision.** 6 months: one identity, SSH and perf gates, the Phase 2–4
    features; 1 year: features available upstream or a clearly separate
    product with its own community; 3 years: the reference terminal for
    people who administer servers from any OS, without agents.
13. **Transformative innovation.** Agentless fleet awareness: monitoring,
    files and commands for many SSH hosts through connections the user
    already opened, with production safety built in.
14. **Five improvements if only five.** S-01 upstream decision; S-02
    identity/config compatibility; S-04 SSH end-to-end tests; S-06
    performance budgets; S-08 production-session guard.
15. **The single most important recommendation.** Do not let the fork drift
    further from upstream without a deliberate decision; every week adds
    ~200 upstream commits to reconcile.

## 14. Comparison with other terminals (opinion, from public behavior)

| Terminal                  | Better than OMXTerm at                                      | OMXTerm better at                        |
| ------------------------- | ----------------------------------------------------------- | ---------------------------------------- |
| Zashterminal              | languages (30), importers, monitor window                   | cross-platform, GPU core, security model |
| Ghostty / Kitty / WezTerm | memory, latency, native feel, scripting (Kitty, WezTerm)    | SSH workspace features, files, sessions  |
| Warp                      | AI-native flows, blocks                                     | privacy (no account), openness           |
| Termius / MobaXterm       | host fleet management, sync (Termius), Windows tools (Moba) | open source, privacy, Linux and macOS    |
| Windows Terminal / iTerm2 | platform integration                                        | one experience on three systems          |
| Tabby                     | plugin ecosystem                                            | security model, strict config            |

Lesson to adopt: Termius-style fleet view and Warp-style command blocks
(via opt-in OSC 133), without accounts or cloud.

## 15. Status of steps

| Step                                             | State                                   |
| ------------------------------------------------ | --------------------------------------- |
| Audit and baseline                               | ✅                                      |
| System Monitor: local, status bar, panel, config | ✅                                      |
| System Monitor: SSH probe                        | 🟢 implemented, real round trip pending |
| System Monitor: macOS/Windows runs               | 🟢                                      |
| Monitor window, GPU                              | ⚪                                      |
| Upstream decision (S-01)                         | 🔴 blocking Phase 3                     |
| Identity/config compatibility (S-02)             | 🔴                                      |
| Issue routing (S-05)                             | 🟣                                      |
| SSH end-to-end fixture (S-04)                    | 🟣                                      |
| Performance budgets (S-06)                       | 🟣                                      |
| All-tabs search, selective broadcast             | ⚪                                      |
| Saved layouts                                    | ⚪ (exists upstream)                    |
| Importers (PuTTY, mRemoteNG, SecureCRT)          | ⚪                                      |
| Production-session guard                         | 🟣                                      |
| Spanish and more languages                       | ⚪                                      |
| KWin per-window blur                             | ⚫ candidate to drop (cost/benefit)     |

Previously considered done, still lacking evidence: remote SFTP and
password flows have never run against a real sshd in automation (B-05).

## 16. Priority matrix

| Priority | Items                                                                                                                         |
| -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| P0       | S-01 upstream decision; S-02 identity/config compatibility                                                                    |
| P1       | S-03 port upstream stability fixes; S-04 SSH end-to-end tests; S-05 issue routing                                             |
| P2       | S-06 performance budgets; S-07 all-tabs search; S-08 production guard and selective broadcast; S-09 dev-dependency advisories |
| P3       | Importers; history panel; AI providers and custom endpoint; Spanish; file-manager integrations; palette prefixes              |
| P4       | Monitor window and GPU; transfer queue; activity rail option; transcripts; updater                                            |
| P5       | Pywal; KWin per-window blur; TFTP; input highlighting; fleet view                                                             |

**Quick wins (≤ 1 day, high impact):** S-05 issue link; S-09 `npm audit
fix` for tooling; show shortcuts in toolbar tooltips; Spanish catalog
scaffolding; file-manager "Open in OMXTerm" actions.

## 17. Roadmap

```mermaid
gantt
  title OMXTerm roadmap (proposal, from 2026-12)
  dateFormat YYYY-MM-DD
  section Decide
  S-01 Upstream decision            :crit, s01, 2026-12-01, 7d
  S-02 Identity and config          :crit, s02, after s01, 7d
  S-05 Issue routing                :s05, 2026-12-01, 1d
  section Harden
  S-04 SSH end-to-end fixture       :s04, 2026-12-03, 10d
  S-06 Performance budgets          :s06, after s04, 7d
  S-03 Upstream fixes               :s03, after s01, 21d
  section Build
  S-07 All-tabs search              :s07, after s06, 10d
  S-08 Production guard + broadcast :s08, after s07, 10d
  Importers and AI providers        :imp, after s08, 15d
```

### Task cards (P0–P2)

**S-01 — Decide the relationship with upstream**

- State: 🔴 not started. Problem: 867 commits of divergence, shared identity,
  duplicated roadmaps (B-01–B-04). Evidence: `git rev-list --left-right
--count upstream/main...main` → `867 105`.
- Solution: choose (A) re-align: rebase the fork's differentiators onto
  upstream as extensions/PRs, or (B) independent product: new name, app ID,
  config dir, tracker and release channel. Justification: (A) trades
  autonomy for upstream's velocity; (B) is honest but costly.
- Benefits: no wasted work, clear contribution path. Priority P0;
  complexity M (decision), L–XL (execution). Dependencies: conversation
  with the upstream maintainer. Risks: upstream may reject features.
- Files: whole repo. Strategy: inventory the fork's 105 commits by feature;
  map each to an upstream extension point; pilot with the System Monitor.
- Tests: the pilot passes upstream's CI. Acceptance: a written decision
  (ADR 0048) and a pilot merged or a separate identity shipped.
- Rollback: none needed (decision). Checklist: ☐ inventory ☐ talk to
  upstream ☐ ADR ☐ pilot.

**S-02 — Stop fork and upstream from breaking each other**

- State: 🔴. Problem: B-01/B-07. Evidence: `electron-builder.yml:1`
  (`appId: com.otaviomiranda.omxterm`) on both; upstream rejects
  `windowsProfiles`, `windowsShellIntegration`, `monitor`; the fork rejects
  `notifications`.
- Solution (B path): distinct `appId`, product/executable name, config and
  data directories, with a one-time import of an existing OMXTerm config.
  Solution (A path): agree on a shared schema where each side ignores, not
  rejects, the other's documented sections.
- Benefits: no broken installs. P0, complexity M. Risks: migration bugs.
- Files: `electron-builder.yml`, `package.json`, `src/main/application-paths.ts`,
  `src/main/user-configuration.ts`, packaging (PKGBUILD, desktop files).
- Tests: unit tests for path resolution and import; install both packages
  side by side in a VM. Acceptance: both apps start with valid configs
  after alternating launches. Rollback: keep reading the old path.

**S-03 — Port upstream stability and security fixes**

- State: ⚪. Evidence: 203 `fix` commits upstream since 2026-10-24.
- Solution: triage by area (Surface/Restty, PTY, Windows, SSH); cherry-pick
  or re-implement. P1, L. Depends on S-01 (path A makes this a merge).
- Acceptance: a list with each fix ported, rejected (with reason) or n/a.

**S-04 — Real SSH end-to-end tests**

- State: 🟣. Problem: B-05. Solution: a test fixture starting a throwaway
  `sshd` (container or user-level sshd on a random port with a generated
  key and its own `known_hosts`), used by tests for SFTP, password askpass,
  host-key Solution and the monitor's ControlMaster probe.
- P1, M. Files: `test/integration/`, `test/fixtures/`, CI Linux job.
- Acceptance: monitor sample over a real ControlMaster in CI; SFTP list,
  upload, download; changed-host-key flow. Rollback: job is additive.

**S-05 — Route bug reports to the right place**

- State: 🟣. Evidence: `src/main/application-about.ts:7,11`, `package.json`
  `homepage`; fork issues disabled. Solution: enable issues on the fork and
  point About there, or (path A) keep upstream. P1, S. Acceptance: About
  opens the tracker of the code the user runs.

**S-06 — Performance budgets**

- State: 🟣. Solution: CI job measuring cold start to first prompt, idle
  CPU over 20 s and PSS with one window, plus the monitor and Files panels
  open, using the method in [evolution/19-performance.md](evolution/19-performance.md).
  Fail on > 15% regression against a stored baseline per runner.
- P2, M. Acceptance: the monitor regression fixed this session would have
  failed the job.

**S-07 — Search across tabs and panes (F-08, F-09)**

- P2, M. Acceptance criteria in [evolution/02-feature-matrix.md](evolution/02-feature-matrix.md).

**S-08 — Production sessions and selective broadcast (F-10)**

- P2, M. Solution: a session "environment" field (production/staging/dev)
  with color and badge; production panes ask before broadcast and before
  commands matching a destructive-command list; never broadcast to a
  password prompt. Acceptance: tests for each guard; spec section.

**S-09 — Development dependency advisories**

- P2, S. `npm audit` reports `undici` (high), `glob`, `minimatch`,
  `fast-uri` (moderate) in tooling. Acceptance: `npm audit` clean or each
  remaining advisory documented as not reachable.

## 18. Success metrics

| Metric                                    | Today    | Target (6 months)                |
| ----------------------------------------- | -------- | -------------------------------- |
| Commits behind upstream                   | 867      | 0 (path A) or n/a (path B)       |
| Side-by-side install breaks a config      | yes      | no                               |
| Remote features covered by real SSH tests | 0        | SFTP, askpass, monitor, host key |
| Idle CPU, one window                      | 0.30%    | ≤ 0.35% (budgeted)               |
| Idle PSS, one window                      | ~355 MiB | ≤ 370 MiB (budgeted)             |
| Interface languages                       | 2        | ≥ 4 (es, de, fr first)           |
| Accessibility checks in CI                | 0        | axe on every dialog              |

## 19. Validation strategy

Every task: unit tests; integration test when a window, PTY or SSH is
involved; measurement before and after; spec/ADR update; a real-app check
with an isolated `XDG_CONFIG_HOME`; evidence recorded in
[evolution/28-progress.md](evolution/28-progress.md).

## 20. Limitations of this audit

- No macOS or Windows machine; claims for them come from CI config and code.
- Graphical integration suites not run (they take over the desktop).
- No SSH host with key authentication available without changing the
  user's account.
- Zashterminal was read, not run.
- Upstream was compared by history and schema, not by running it.
- No user research; perspectives in §7 are professional judgment.

## 21. Next steps

1. Read §1, §7 and S-01/S-02; decide the upstream path.
2. Approve (or adjust) the P0–P2 list in §16.
3. If approved, start with S-05 (one hour) and S-04 (unblocks remote
   validation of the monitor), then Phase 2 of the
   [master plan](evolution/00-master-plan.md).
