# License compliance

## The two licenses

- **OMXTerm:** MIT (`LICENSE`, [ADR 0014](../adr/0014-release-under-the-mit-license.md)).
  Third-party notices: `THIRD_PARTY_NOTICES.md`.
- **Zashterminal:** GPL-3.0-or-later (its `LICENSE`, verified 2026-11-28).

GPL code copied into OMXTerm, or translated line by line from Python to
TypeScript, would make the result a derivative work that cannot ship under
MIT alone. OMXTerm's license is not changed by this effort.

## Clean-room rules used

1. Zashterminal is used as a **functional reference**: its README, gallery,
   user-visible behavior and the names of its features and files.
2. Implementations are written from OMXTerm's own architecture, the Linux
   kernel's documented interfaces (`proc(5)`, sysfs hwmon), POSIX tools and
   OpenSSH's manual — not from Zashterminal's source.
3. No Zashterminal strings, icons, CSS, scripts, data files or color scheme
   files are copied.
4. Data that is not copyrightable expression (an import file's structure, a
   kernel file's layout) is taken from the format's own public description.

## Provenance of what has been added

| Addition                   | Source of the behavior                                                                                                          | Copied code |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| System Monitor (F-01–F-03) | Zashterminal README/gallery for the idea; `proc(5)`, sysfs, `df`, `ps`, OpenSSH `ssh(1)`/`ssh_config(5)` for the implementation | None        |

## Rules for upcoming items

- **Color schemes (F-24):** take each palette from the theme's own upstream
  project and record its license here (most are MIT; check each), never
  from Zashterminal's scheme files.
- **Importers (F-12–F-16):** implement from the formats (PuTTY registry
  export, mRemoteNG XML, SecureCRT session files). SecureCRT's "Password
  V2" decryption must only be applied to files the user supplies, and only
  if its algorithm can be implemented from a public description; otherwise
  import without passwords.
- **KWin blur (F-27):** Zashterminal's effect is GPL and links KWin's
  private API. An OMXTerm effect, if ever built, is an independent work,
  shipped as a separate optional component under a license compatible with
  KWin (itself GPL) and kept out of the MIT application bundle.
- Any new dependency is added to `THIRD_PARTY_NOTICES.md` in the same
  commit, with its license.
