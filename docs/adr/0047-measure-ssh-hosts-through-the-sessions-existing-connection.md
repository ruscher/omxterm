# Measure SSH hosts through the session's existing connection

## Context

The System Monitor shows the focused pane's host. For SSH panes the
interesting host is the remote server. Asking for metrics must not log in
again, prompt for a password, need an agent installed on the server, run
privileged commands, interfere with the terminal's own input and output, or
let the renderer reach hosts the user has not connected to. OMXTerm already
shares SSH connections through OpenSSH's ControlMaster for the Files panel
([ADR 0036](0036-run-saved-ssh-sessions-through-the-system-openssh-client.md)).

## Decision

- Main resolves the pane's launch (Saved Session or Quick Connect) from its
  session id, exactly like remote Files; the renderer never names a host.
- Remote metrics are read by a fixed, read-only POSIX script that reads
  `/proc`, `/sys`, `uname`, `id`, `df` and `ps`. It is a compile-time
  constant on one line without single quotes, backslashes or `!`, wrapped as
  `sh -c '<script>'` so it runs the same under any login shell.
- Before each reading main runs `ssh -O check` against the session's control
  socket; the probe runs only when the master is up, as a new channel with
  `ControlMaster=no`, `BatchMode=yes`, `-T -x -a` and a short connect timeout.
  Sessions that cannot share a connection (Windows, jump hosts, forwards,
  X11, sharing off) are reported as unmeasurable.
- Output is untrusted: parsed per section, bounded, stripped of control
  characters and validated again at the preload boundary. Deadlines and an
  output cap bound every probe.
- Nothing is measured while the status bar and panel are hidden.

## Consequences

- No new authentication, no remote agent, no change on the server and no
  traffic on the terminal's channel.
- A race between the check and the probe (the master closing in between)
  can make ssh connect directly; BatchMode keeps that attempt from
  prompting, and it fails fast for password sessions.
- Windows clients and non-multiplexed sessions cannot be measured remotely.
- Non-Linux remote hosts show partial data until dedicated probes exist.
