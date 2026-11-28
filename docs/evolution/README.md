# OMXTerm evolution workspace

Planning, audit and progress records for the effort to bring the best of
[Zashterminal](https://github.com/ruscher/zashterminal) (GPL-3.0-or-later)
into OMXTerm (MIT) without turning OMXTerm into a copy of it. These files are
for planning and traceability only: the application never reads them.

**Resuming work in a new session:** read [28-progress.md](28-progress.md)
first, then [00-master-plan.md](00-master-plan.md). The project-wide strategy,
scores and priorities live in
[../PLANEJAMENTO-ESTRATEGICO.md](../PLANEJAMENTO-ESTRATEGICO.md).

## Documents

| File                                                 | Purpose                                                      | State   |
| ---------------------------------------------------- | ------------------------------------------------------------ | ------- |
| [00-master-plan.md](00-master-plan.md)               | Phases ordered by priority and dependency, with checklists   | Current |
| [01-complete-audit.md](01-complete-audit.md)         | Audit of both projects and the measured baseline             | Current |
| [02-feature-matrix.md](02-feature-matrix.md)         | Feature-by-feature comparison and classification             | Current |
| [05-system-monitor.md](05-system-monitor.md)         | Design, evidence and open items of the first delivered phase | Current |
| [19-performance.md](19-performance.md)               | Measurement method, baseline and results                     | Current |
| [25-license-compliance.md](25-license-compliance.md) | Clean-room rules and provenance for anything taken from Zash | Current |
| [27-recommendations.md](27-recommendations.md)       | Pointer to the recommendations in the strategic plan         | Current |
| [28-progress.md](28-progress.md)                     | Real progress log; the place to resume from                  | Current |

The remaining documents named in the original brief (`03-architecture.md`,
`04-implementation-roadmap.md`, `06`–`18`, `20`–`24`, `26`, `29`, `30`) are
created when their phase starts, so none of them exists as an empty promise.
Their scope is listed in the master plan.

## Rules that apply to every phase

- Implement behavior from specifications and observable behavior, never by
  translating Zashterminal source ([25-license-compliance.md](25-license-compliance.md)).
- Follow `AGENTS.md`, `CONTRIBUTING.md`, `docs/spec.md` and the ADRs; update
  user guides and contracts in the same commit as a behavior change.
- A task is checked only after it was run and verified; measurements are
  recorded with method and machine, never estimated.
