import type { TerminalSessionId } from "../../shared/terminal-contract";
import type {
  MonitorRequest,
  MonitorResult,
  MonitorSample,
} from "../../shared/system-monitor";

export const MONITOR_HISTORY_LENGTH = 60;

export interface MonitorHistory {
  readonly cpu: readonly number[];
  readonly memory: readonly number[];
  readonly rx: readonly number[];
  readonly tx: readonly number[];
}

export interface MonitorReading {
  readonly result: MonitorResult;
  readonly history: MonitorHistory;
}

export interface MonitorConsumer {
  // Per-process figures; only the Monitor panel asks for them.
  readonly detail: boolean;
  readonly update: (reading: MonitorReading) => void;
}

export interface MonitorSampler {
  // Polling runs only while at least one consumer is registered and the
  // window is visible; the returned function unregisters.
  attach(consumer: MonitorConsumer): () => void;
  setInterval(seconds: number): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  // The focused pane changed: measure it now instead of at the next tick.
  refresh(): void;
  latest(): MonitorReading | undefined;
  dispose(): void;
}

// One poller per window shared by the status bar and the Monitor panel.
// Requests never overlap; each waits for the previous answer, then the
// interval. History is kept per host, so switching tabs back shows its graph.
export function createMonitorSampler(options: {
  readonly document: Document;
  readonly sample: (request: MonitorRequest) => Promise<MonitorResult>;
  readonly focusedSessionId: () => TerminalSessionId | undefined;
  // The focused pane's local folder, for the disk it lives on.
  readonly directory: () => string | undefined;
  readonly interval: number;
  readonly setTimeout?: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout?: (handle: unknown) => void;
}): MonitorSampler {
  const schedule =
    options.setTimeout ??
    ((callback, ms) => globalThis.setTimeout(callback, ms));
  const cancel =
    options.clearTimeout ??
    ((handle) => globalThis.clearTimeout(handle as number));
  const consumers = new Set<MonitorConsumer>();
  const histories = new Map<string, MonitorHistory>();
  let intervalMs = options.interval * 1000;
  let timer: unknown;
  let running = false;
  let paused = false;
  let disposed = false;
  let generation = 0;
  let last: MonitorReading | undefined;

  const visible = () => options.document.visibilityState !== "hidden";
  const active = () => !disposed && !paused && consumers.size > 0 && visible();

  const push = (values: readonly number[], value: number) =>
    [...values, value].slice(-MONITOR_HISTORY_LENGTH);
  const record = (sample: MonitorSample): MonitorHistory => {
    const key = `${sample.source}:${sample.label}`;
    const previous = histories.get(key) ?? {
      cpu: [],
      memory: [],
      rx: [],
      tx: [],
    };
    const memory = sample.memory
      ? (sample.memory.used / Math.max(1, sample.memory.total)) * 100
      : undefined;
    const next: MonitorHistory = {
      cpu:
        sample.cpu?.percent === undefined
          ? previous.cpu
          : push(previous.cpu, sample.cpu.percent),
      memory:
        memory === undefined ? previous.memory : push(previous.memory, memory),
      rx: sample.network ? push(previous.rx, sample.network.rx) : previous.rx,
      tx: sample.network ? push(previous.tx, sample.network.tx) : previous.tx,
    };
    histories.delete(key);
    histories.set(key, next);
    if (histories.size > 32) histories.delete(histories.keys().next().value!);
    return next;
  };

  const stop = () => {
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  };

  const tick = async () => {
    timer = undefined;
    if (!active() || running) return;
    running = true;
    const current = generation;
    const sessionId = options.focusedSessionId();
    const directory = options.directory();
    const detail = [...consumers].some((consumer) => consumer.detail);
    let result: MonitorResult;
    try {
      result = await options.sample({
        ...(sessionId === undefined ? {} : { sessionId }),
        ...(directory === undefined ? {} : { directory }),
        detail,
      });
    } catch {
      result = { ok: false, reason: "failed" };
    }
    running = false;
    if (disposed) return;
    // A refresh started while this request ran: its answer is for another
    // pane, so measure again right away.
    if (current !== generation) {
      void tick();
      return;
    }
    const history = result.ok
      ? record(result.sample)
      : { cpu: [], memory: [], rx: [], tx: [] };
    last = { result, history };
    for (const consumer of consumers) consumer.update(last);
    if (active()) timer = schedule(() => void tick(), intervalMs);
  };

  const restart = () => {
    stop();
    if (active()) void tick();
  };
  const onVisibility = () => {
    if (visible()) restart();
    else stop();
  };
  options.document.addEventListener("visibilitychange", onVisibility);

  return {
    attach(consumer) {
      consumers.add(consumer);
      if (last) consumer.update(last);
      // A consumer that needs process figures wants them now.
      if (consumers.size === 1 || consumer.detail) restart();
      return () => {
        consumers.delete(consumer);
        if (consumers.size === 0) stop();
      };
    },
    setInterval(seconds) {
      const next = Math.max(1, seconds) * 1000;
      if (next === intervalMs) return;
      intervalMs = next;
      if (timer !== undefined) restart();
    },
    setPaused(next) {
      paused = next;
      if (paused) stop();
      else restart();
    },
    isPaused: () => paused,
    refresh() {
      generation += 1;
      restart();
    },
    latest: () => last,
    dispose() {
      disposed = true;
      stop();
      consumers.clear();
      options.document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
