// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { createTranslator } from "../../src/shared/i18n";
import type {
  MonitorRequest,
  MonitorResult,
  MonitorSample,
} from "../../src/shared/system-monitor";
import {
  createMonitorSampler,
  type MonitorConsumer,
  type MonitorReading,
} from "../../src/renderer/monitor/monitor-sampler";
import { createMonitorPanel } from "../../src/renderer/monitor/monitor-panel";
import {
  createStatusBar,
  statusItemText,
} from "../../src/renderer/monitor/status-bar";
import { usageLevel } from "../../src/renderer/monitor/monitor-dom";

const translator = createTranslator("en");

function sample(overrides: Partial<MonitorSample> = {}): MonitorSample {
  return {
    source: "remote",
    label: "deploy@server",
    collectedAt: 1,
    responseMs: 37,
    system: {
      hostname: "server",
      user: "deploy",
      os: "Debian 12",
      uptimeSeconds: 7200,
    },
    cpu: { percent: 93, cores: [90, 96], count: 2, load: [1, 2, 3] },
    memory: { total: 100, used: 75 },
    disks: [{ mount: "/", total: 100, used: 10 }],
    network: { rx: 2048, tx: 0 },
    processes: [
      { pid: 1, name: "init", cpu: 0.1, memory: 9 },
      { pid: 2, name: "busy", cpu: 80, memory: 1 },
    ],
    ...overrides,
  };
}

// A manual clock: scheduled callbacks run only when the test says so.
function manualTimers() {
  const pending = new Map<number, () => void>();
  let next = 1;
  return {
    setTimeout: (callback: () => void) => {
      pending.set(next, callback);
      return next++;
    },
    clearTimeout: (handle: unknown) => pending.delete(handle as number),
    count: () => pending.size,
    runAll: () => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback();
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("monitor sampler", () => {
  it("polls only while attached, without overlapping requests", async () => {
    const timers = manualTimers();
    const requests: MonitorRequest[] = [];
    const sampleFn = vi.fn(
      async (request: MonitorRequest): Promise<MonitorResult> => {
        requests.push(request);
        return { ok: true, sample: sample() };
      },
    );
    const sampler = createMonitorSampler({
      document,
      sample: sampleFn,
      focusedSessionId: () => "pane-1" as never,
      directory: () => "/work",
      interval: 2,
      ...timers,
    });
    expect(sampleFn).not.toHaveBeenCalled();
    const update = vi.fn<(reading: MonitorReading) => void>();
    const detach = sampler.attach({ detail: false, update });
    await flush();
    expect(requests).toEqual([
      { sessionId: "pane-1", directory: "/work", detail: false },
    ]);
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0]![0].history.cpu).toEqual([93]);
    expect(timers.count()).toBe(1);

    // The panel asks for process figures at once.
    sampler.attach({ detail: true, update: vi.fn() });
    await flush();
    expect(requests.at(-1)?.detail).toBe(true);

    timers.runAll();
    await flush();
    expect(update.mock.calls.at(-1)![0].history.cpu).toEqual([93, 93, 93]);

    sampler.setPaused(true);
    expect(timers.count()).toBe(0);
    sampler.setPaused(false);
    await flush();
    detach();
    sampler.dispose();
    expect(timers.count()).toBe(0);
    const calls = sampleFn.mock.calls.length;
    timers.runAll();
    await flush();
    expect(sampleFn.mock.calls.length).toBe(calls);
  });

  it("stops while the window is hidden and turns errors into failures", async () => {
    const timers = manualTimers();
    let visibility = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    const sampleFn = vi.fn().mockRejectedValue(new Error("ipc"));
    const sampler = createMonitorSampler({
      document,
      sample: sampleFn,
      focusedSessionId: () => undefined,
      directory: () => undefined,
      interval: 1,
      ...timers,
    });
    const update = vi.fn<(reading: MonitorReading) => void>();
    sampler.attach({ detail: false, update });
    await flush();
    expect(update.mock.calls[0]![0].result).toEqual({
      ok: false,
      reason: "failed",
    });
    visibility = "hidden";
    document.dispatchEvent(new Event("visibilitychange"));
    expect(timers.count()).toBe(0);
    visibility = "visible";
    document.dispatchEvent(new Event("visibilitychange"));
    await flush();
    expect(sampleFn).toHaveBeenCalledTimes(2);
    sampler.dispose();
    delete (document as { visibilityState?: unknown }).visibilityState;
  });
});

describe("monitor views", () => {
  it("names usage levels by threshold", () => {
    expect([10, 70, 95].map(usageLevel)).toEqual(["ok", "warn", "high"]);
  });

  it("describes indicators, leaving out what a host does not report", () => {
    const t = translator.t.bind(translator);
    expect(statusItemText("host", sample(), t)?.text).toBe(
      "SSH · deploy@server",
    );
    expect(statusItemText("cpu", sample(), t)).toMatchObject({
      text: "CPU 93%",
      percent: 93,
    });
    expect(statusItemText("latency", sample(), t)?.text).toBe("37 ms");
    expect(
      statusItemText("latency", sample({ source: "local" }), t),
    ).toBeUndefined();
    expect(statusItemText("battery", sample(), t)).toBeUndefined();
    expect(
      statusItemText("cpu", sample({ cpu: { cores: [], count: 4 } }), t)?.text,
    ).toBe("CPU …");
  });

  it("shows the status bar only when enabled, attaching to the sampler", () => {
    document.body.innerHTML = "";
    const root = document.createElement("footer");
    document.body.append(root);
    let consumer: MonitorConsumer | undefined;
    const detach = vi.fn();
    const sampler = {
      attach: vi.fn((next: MonitorConsumer) => {
        consumer = next;
        return detach;
      }),
      latest: () => undefined,
    };
    const openMonitor = vi.fn();
    const bar = createStatusBar(root, {
      translator,
      sampler: sampler as never,
      openMonitor,
    });
    bar.apply({ visible: false, items: ["cpu"] });
    expect(root.hidden).toBe(true);
    expect(sampler.attach).not.toHaveBeenCalled();

    bar.apply({ visible: true, items: ["host", "cpu", "battery"] });
    expect(root.hidden).toBe(false);
    expect(document.body.classList.contains("status-bar-visible")).toBe(true);
    consumer!.update({
      result: { ok: true, sample: sample() },
      history: { cpu: [], memory: [], rx: [], tx: [] },
    } as never);
    const items = [
      ...root.querySelectorAll<HTMLButtonElement>(".status-bar-item"),
    ];
    expect(items.map((item) => item.textContent)).toEqual([
      "SSH · deploy@server",
      "CPU 93%",
    ]);
    expect(items[1]!.dataset.level).toBe("high");
    items[1]!.click();
    expect(openMonitor).toHaveBeenCalled();

    consumer!.update({
      result: { ok: false, reason: "no-shared-connection", label: "me@jump" },
      history: { cpu: [], memory: [], rx: [], tx: [] },
    } as never);
    expect(root.textContent).toBe("me@jump");
    expect(root.querySelector("button")?.title).toContain(
      "no shared connection",
    );

    bar.apply({ visible: false, items: ["cpu"] });
    expect(detach).toHaveBeenCalled();
    expect(root.hidden).toBe(true);
    bar.dispose();
  });

  it("renders the panel, sorts processes and releases the sampler when hidden", () => {
    document.body.innerHTML = "";
    let consumer: MonitorConsumer | undefined;
    const detach = vi.fn();
    let paused = false;
    const sampler = {
      attach: vi.fn((next: MonitorConsumer) => {
        consumer = next;
        return detach;
      }),
      isPaused: () => paused,
      setPaused: vi.fn((value: boolean) => {
        paused = value;
      }),
      refresh: vi.fn(),
    };
    const setStatusBar = vi.fn();
    const panel = createMonitorPanel(document, {
      translator,
      sampler: sampler as never,
      statusBarVisible: () => false,
      setStatusBar,
    });
    document.body.append(panel.element);
    panel.activate();
    expect(consumer?.detail).toBe(true);
    consumer!.update({
      result: { ok: true, sample: sample() },
      history: { cpu: [10, 20, 93], memory: [75], rx: [0, 2048], tx: [0, 0] },
    } as never);
    const text = panel.element.textContent ?? "";
    expect(text).toContain("deploy@server");
    expect(text).toContain("Debian 12");
    expect(text).toContain("Load average 1.00 · 2.00 · 3.00");
    expect(
      panel.element.querySelectorAll('[role="meter"]').length,
    ).toBeGreaterThan(2);
    expect(
      panel.element.querySelector(".monitor-sparkline polyline"),
    ).not.toBeNull();
    const names = () =>
      [...panel.element.querySelectorAll(".monitor-name")].map(
        (cell) => cell.textContent,
      );
    expect(names()).toEqual(["busy", "init"]);
    [...panel.element.querySelectorAll<HTMLButtonElement>(".monitor-sort")]
      .find((button) => button.textContent === "Memory")!
      .click();
    expect(names()).toEqual(["init", "busy"]);

    const buttons = [
      ...panel.element.querySelectorAll<HTMLButtonElement>(
        ".monitor-toolbar button",
      ),
    ];
    buttons.find((button) => button.textContent === "Pause")!.click();
    expect(sampler.setPaused).toHaveBeenCalledWith(true);
    expect(panel.element.textContent).toContain("Paused");
    buttons.find((button) => button.textContent === "Show Status Bar")!.click();
    expect(setStatusBar).toHaveBeenCalledWith(true);

    consumer!.update({
      result: { ok: false, reason: "not-connected" },
      history: { cpu: [], memory: [], rx: [], tx: [] },
    } as never);
    expect(panel.element.textContent).toContain(
      "Waiting for the session's SSH connection",
    );

    panel.deactivate();
    expect(detach).toHaveBeenCalledTimes(1);
    panel.activate();
    expect(sampler.attach).toHaveBeenCalledTimes(2);
    panel.dispose();
  });
});
