import { spawn } from "node:child_process";
import { BrowserWindow, type IpcMain } from "electron";
import {
  isMonitorRequest,
  systemMonitorIpc,
  type MonitorRequest,
  type MonitorResult,
  type MonitorSample,
} from "../shared/system-monitor";
import { createLocalCollector, nodeSystemAccess } from "./system-metrics-local";
import {
  remoteProbeCommand,
  remoteSample,
  type RemoteCounters,
} from "./system-metrics-remote";
import type { SavedSessionService } from "./saved-sessions";
import type {
  IpcEvent,
  IpcMainPort,
  TerminalIpcRouter,
} from "./terminal-ipc-types";
import { registerTrustedHandlers } from "./trusted-ipc";

export interface ProbeRun {
  readonly code: number | null;
  readonly stdout: string;
}

// Runs a literal argv (never a shell) with a deadline and an output cap.
export type ProbeRunner = (
  argv: readonly string[],
  limits: { readonly timeoutMs: number; readonly maxBytes: number },
) => Promise<ProbeRun>;

export const MONITOR_CHECK_TIMEOUT_MS = 3_000;
export const MONITOR_PROBE_TIMEOUT_MS = 8_000;
export const MONITOR_PROBE_MAX_BYTES = 256 * 1024;
// Windows of every kind ask about the same host; answers this fresh are
// shared instead of probing again.
export const MONITOR_REUSE_MS = 750;
const MAX_REMOTE_HOSTS = 64;

export const spawnProbe: ProbeRunner = (argv, limits) =>
  new Promise((resolve) => {
    const [executable, ...args] = argv;
    let stdout = "";
    let bytes = 0;
    let settled = false;
    const child = spawn(executable!, args, {
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
    });
    const finish = (code: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ code, stdout });
    };
    const timer = setTimeout(() => {
      child.kill();
      finish(null);
    }, limits.timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      bytes += Buffer.byteLength(chunk);
      if (bytes > limits.maxBytes) {
        child.kill();
        finish(null);
        return;
      }
      stdout += chunk;
    });
    child.on("error", () => finish(null));
    child.on("close", (code) => finish(code));
  });

type ProbeTarget = NonNullable<ReturnType<SavedSessionService["monitorProbe"]>>;

export function createSystemMonitor(options: {
  readonly local: (request: {
    readonly directory?: string;
    readonly detail: boolean;
  }) => Promise<MonitorSample>;
  readonly run: ProbeRunner;
  readonly now: () => number;
}) {
  const remoteCounters = new Map<string, RemoteCounters>();
  const inFlight = new Map<string, Promise<MonitorResult>>();
  const recent = new Map<string, { at: number; result: MonitorResult }>();

  const remember = (key: string, counters: RemoteCounters) => {
    remoteCounters.delete(key);
    remoteCounters.set(key, counters);
    if (remoteCounters.size > MAX_REMOTE_HOSTS)
      remoteCounters.delete(remoteCounters.keys().next().value!);
  };

  async function probe(
    target: ProbeTarget,
    key: string,
    detail: boolean,
  ): Promise<MonitorResult> {
    const check = await options.run([target.executable, ...target.check], {
      timeoutMs: MONITOR_CHECK_TIMEOUT_MS,
      maxBytes: 4_096,
    });
    if (check.code !== 0)
      return { ok: false, reason: "not-connected", label: target.label };
    const started = options.now();
    const result = await options.run([target.executable, ...target.exec], {
      timeoutMs: MONITOR_PROBE_TIMEOUT_MS,
      maxBytes: MONITOR_PROBE_MAX_BYTES,
    });
    const collectedAt = options.now();
    if (result.code !== 0 || !result.stdout.includes("@@omx:end"))
      return { ok: false, reason: "failed", label: target.label };
    const { sample, counters } = remoteSample(result.stdout, {
      label: target.label,
      collectedAt,
      responseMs: collectedAt - started,
      detail,
      previous: remoteCounters.get(key),
    });
    remember(key, counters);
    return { ok: true, sample };
  }

  // One reading per host and level of detail at a time; concurrent and
  // very recent requests share it.
  function shared(
    key: string,
    task: () => Promise<MonitorResult>,
  ): Promise<MonitorResult> {
    const fresh = recent.get(key);
    if (fresh && options.now() - fresh.at < MONITOR_REUSE_MS)
      return Promise.resolve(fresh.result);
    const running = inFlight.get(key);
    if (running) return running;
    const promise = task()
      .catch((): MonitorResult => ({ ok: false, reason: "failed" }))
      .then((result) => {
        recent.set(key, { at: options.now(), result });
        if (recent.size > MAX_REMOTE_HOSTS * 2)
          recent.delete(recent.keys().next().value!);
        return result;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  }

  return {
    sample(
      request: MonitorRequest,
      // The pane's SSH probe target, "none" for a local pane, or undefined
      // when it is SSH without a shared connection.
      target: ProbeTarget | "local" | undefined,
    ): Promise<MonitorResult> {
      if (target === undefined)
        return Promise.resolve({ ok: false, reason: "no-shared-connection" });
      const detail = request.detail ? "detail" : "summary";
      if (target === "local")
        return shared(
          `local:${detail}:${request.directory ?? ""}`,
          async () => ({
            ok: true,
            sample: await options.local({
              ...(request.directory ? { directory: request.directory } : {}),
              detail: request.detail,
            }),
          }),
        );
      // Counters are per host, whichever detail level asked.
      const host = JSON.stringify([target.executable, ...target.check]);
      return shared(`remote:${detail}:${host}`, () =>
        probe(target, host, request.detail),
      );
    },
  };
}

// Serves the System Monitor to trusted windows. A request names a pane by
// its session id; main looks up how that pane was started, so a window can
// only measure this computer or hosts it already holds a session to.
export function startSystemMonitor(options: {
  readonly ipcMain: IpcMain;
  readonly isTrustedSender: (event: IpcEvent) => boolean;
  readonly sessionLaunch: TerminalIpcRouter["sessionLaunch"];
  readonly savedSessions: Pick<
    SavedSessionService,
    "monitorProbe" | "quickConnect" | "current"
  >;
  readonly homeDirectory: string;
}): { readonly toggle: () => void; readonly dispose: () => void } {
  const monitor = createSystemMonitor({
    local: createLocalCollector(nodeSystemAccess(options.homeDirectory)),
    run: spawnProbe,
    now: () => Date.now(),
  });
  const targetFor = (event: IpcEvent, request: MonitorRequest) => {
    if (request.sessionId === undefined) return "local" as const;
    const launch = options.sessionLaunch(event, request.sessionId);
    const command = (detail: boolean) => remoteProbeCommand(detail);
    if (launch?.kind === "saved-session") {
      const saved = options.savedSessions
        .current()
        .sessions.find((session) => session.id === launch.id);
      // A local saved session (or one deleted since) measures this computer;
      // an SSH one without a shared connection is not probed at all.
      if (saved?.kind !== "ssh") return "local" as const;
      return options.savedSessions.monitorProbe(saved, command(request.detail));
    }
    if (launch?.kind === "quick-ssh") {
      const quick = options.savedSessions.quickConnect(launch.target);
      return quick
        ? options.savedSessions.monitorProbe(quick, command(request.detail))
        : undefined;
    }
    return "local" as const;
  };
  const dispose = registerTrustedHandlers(
    options.ipcMain as unknown as IpcMainPort,
    options.isTrustedSender,
    {
      [systemMonitorIpc.sample]: (event, payload) => {
        if (!isMonitorRequest(payload))
          throw new TypeError("Invalid monitor request");
        return monitor.sample(payload, targetFor(event, payload));
      },
    },
  );
  return {
    toggle() {
      const window =
        BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      if (window && !window.webContents.isDestroyed())
        window.webContents.send(systemMonitorIpc.toggle);
    },
    dispose,
  };
}
