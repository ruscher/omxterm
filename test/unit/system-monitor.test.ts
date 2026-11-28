import { describe, expect, it, vi } from "vitest";
import {
  cpuUsage,
  parseCpuTimes,
  parseDf,
  parseHwmon,
  parseLoadavg,
  parseMeminfo,
  parseNetDev,
  parseOsRelease,
  parsePs,
  parseThermal,
  rate,
} from "../../src/main/system-metrics-proc";
import {
  remoteProbeCommand,
  remoteProbeScript,
  remoteSample,
  splitSections,
} from "../../src/main/system-metrics-remote";
import { createLocalCollector } from "../../src/main/system-metrics-local";
import {
  createSystemMonitor,
  type ProbeRunner,
} from "../../src/main/system-monitor-wiring";
import { monitorProbeArguments } from "../../src/main/ssh-command";
import { validateUserConfiguration } from "../../src/main/user-configuration";
import {
  DEFAULT_MONITOR_SETTINGS,
  formatBytes,
  formatUptime,
  isMonitorRequest,
  isMonitorResult,
  isMonitorSample,
  type MonitorSample,
} from "../../src/shared/system-monitor";
import { isPreferencesPatch } from "../../src/shared/preferences";

const STAT_1 = `cpu  100 0 100 800 0 0 0 0 0 0
cpu0 50 0 50 400 0 0 0 0 0 0
cpu1 50 0 50 400 0 0 0 0 0 0
intr 12345`;
const STAT_2 = `cpu  200 0 200 1000 0 0 0 0 0 0
cpu0 150 0 50 400 0 0 0 0 0 0
cpu1 50 0 150 600 0 0 0 0 0 0`;

const MEMINFO = `MemTotal:       16000000 kB
MemFree:         2000000 kB
MemAvailable:    8000000 kB
SwapTotal:       4000000 kB
SwapFree:        3000000 kB`;

const NET = `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo: 999999      10    0    0    0     0          0         0   999999      10    0    0    0     0       0          0
  eth0: 1000       10    0    0    0     0          0         0   2000       10    0    0    0     0       0          0
 wlan0: 500        10    0    0    0     0          0         0   500        10    0    0    0     0       0          0`;

const DF = `Filesystem     1024-blocks     Used Available Capacity Mounted on
/dev/sda2        100000000 40000000  50000000      45% /
/dev/sda3        200000000 10000000 190000000       5% /home/user name
/dev/sda2        100000000 40000000  50000000      45% /`;

describe("System Monitor /proc parsers", () => {
  it("computes total and per-core CPU usage between two readings", () => {
    const first = parseCpuTimes(STAT_1)!;
    const second = parseCpuTimes(STAT_2)!;
    expect(first.cores).toHaveLength(2);
    expect(cpuUsage(undefined, first)).toBeUndefined();
    const usage = cpuUsage(first, second)!;
    // 200 busy of 400 total ticks.
    expect(usage.percent).toBeCloseTo(50);
    expect(usage.cores[0]).toBeCloseTo(100);
    expect(usage.cores[1]).toBeCloseTo(100 / 3);
  });

  it("refuses to compare readings after a counter reset", () => {
    expect(
      cpuUsage(parseCpuTimes(STAT_2), parseCpuTimes(STAT_1)!),
    ).toBeUndefined();
    expect(parseCpuTimes("garbage\ncpu x y z")).toBeUndefined();
  });

  it("reads memory as total minus available, and swap", () => {
    const { memory, swap } = parseMeminfo(MEMINFO);
    expect(memory).toEqual({
      total: 16_000_000 * 1024,
      used: 8_000_000 * 1024,
    });
    expect(swap).toEqual({ total: 4_000_000 * 1024, used: 1_000_000 * 1024 });
    expect(parseMeminfo("nothing here")).toEqual({});
  });

  it("sums network bytes without loopback and derives rates", () => {
    expect(parseNetDev(NET)).toEqual({ rx: 1500, tx: 2500 });
    expect(parseNetDev("lo: 1 2 3 4 5 6 7 8 9")).toBeUndefined();
    expect(
      rate({ rx: 0, tx: 0, at: 0 }, { rx: 2048, tx: 1024, at: 2000 }),
    ).toEqual({ rx: 1024, tx: 512 });
    expect(
      rate({ rx: 10, tx: 10, at: 0 }, { rx: 0, tx: 0, at: 1000 }),
    ).toBeUndefined();
  });

  it("parses df lines like df's Use%, deduplicating mounts with spaces", () => {
    const disks = parseDf(DF);
    expect(disks.map((disk) => disk.mount)).toEqual(["/", "/home/user name"]);
    expect(disks[0]).toEqual({
      mount: "/",
      total: 90_000_000 * 1024,
      used: 40_000_000 * 1024,
    });
  });

  it("parses ps output, load, OS name and the hottest sane sensor", () => {
    const processes = parsePs(
      "  10  2.5  1.0 sshd\n 200 50.0 12.3 node server\nbroken line\n",
    );
    expect(processes[0]).toEqual({
      pid: 200,
      name: "node server",
      cpu: 50,
      memory: 12.3,
    });
    expect(parseLoadavg("0.50 1.25 2.00 1/200 999")).toEqual([0.5, 1.25, 2]);
    expect(parseLoadavg("x")).toBeUndefined();
    expect(parseOsRelease('NAME=Fedora\nPRETTY_NAME="Fedora Linux 44"\n')).toBe(
      "Fedora Linux 44",
    );
    expect(parseOsRelease("Ubuntu 24.04 LTS")).toBe("Ubuntu 24.04 LTS");
    expect(parseThermal("45000\n-273000\n61500\n999999\n")).toBe(61.5);
    expect(parseThermal("")).toBeUndefined();
  });
});

describe("CPU temperature sensors", () => {
  it("prefers the CPU's hwmon sensor over GPU and NVMe readings", () => {
    expect(
      parseHwmon("nvme 33850\namdgpu 72000\nk10temp 54625\nacpitz 40000"),
    ).toBe(54.6);
    expect(parseHwmon("acpitz 40000\nnvme 30000")).toBe(40);
    expect(parseHwmon("amdgpu 72000\nnvme 33850\nbroken")).toBeUndefined();
    // A broken reading does not hide a valid one from the same driver.
    expect(parseHwmon("coretemp -1\ncoretemp 50000")).toBe(50);
  });
});

describe("System Monitor SSH probe", () => {
  it("is a single fixed line that survives single quoting in any login shell", () => {
    for (const detail of [false, true]) {
      const script = remoteProbeScript(detail);
      expect(script).not.toMatch(/['\\!\n\r]/u);
      expect(remoteProbeCommand(detail)).toBe(`sh -c '${script}'`);
    }
    expect(remoteProbeScript(false)).not.toContain("ps -eo");
    expect(remoteProbeScript(true)).toContain("ps -eo");
  });

  it("builds a bounded sample from untrusted output, using previous counters", () => {
    const output = (stat: string, net: string) =>
      [
        "@@omx:host",
        "server\u001b[31m",
        "@@omx:user",
        "deploy",
        "@@omx:uname",
        "Linux 6.8.0 x86_64",
        "@@omx:os",
        "Debian GNU/Linux 12 (bookworm)",
        "@@omx:uptime",
        "3600.5 100",
        "@@omx:loadavg",
        "0.10 0.20 0.30 1/100 42",
        "@@omx:stat",
        stat,
        "@@omx:meminfo",
        MEMINFO,
        "@@omx:net",
        net,
        "@@omx:df",
        DF,
        "@@omx:thermal",
        "@@omx:end",
      ].join("\n");
    const first = remoteSample(output(STAT_1, NET), {
      label: "deploy@server",
      collectedAt: 1_000,
      responseMs: 42.4,
      detail: false,
      previous: undefined,
    });
    expect(first.sample.cpu?.percent).toBeUndefined();
    expect(first.sample.system).toEqual({
      hostname: "server [31m",
      user: "deploy",
      os: "Debian GNU/Linux 12 (bookworm)",
      kernel: "6.8.0",
      arch: "x86_64",
      uptimeSeconds: 3600.5,
    });
    expect(first.sample.responseMs).toBe(42);
    expect(first.sample.temperature).toBeUndefined();
    expect(isMonitorSample(first.sample)).toBe(true);

    const second = remoteSample(output(STAT_2, NET.replace("1000 ", "3000 ")), {
      label: "deploy@server",
      collectedAt: 3_000,
      responseMs: 10,
      detail: false,
      previous: first.counters,
    });
    expect(second.sample.cpu?.percent).toBeCloseTo(50);
    expect(second.sample.network).toEqual({ rx: 1000, tx: 0 });
    expect(isMonitorSample(second.sample)).toBe(true);
  });

  it("splits sections and ignores text before the first marker", () => {
    const sections = splitSections("motd\n@@omx:a\n1\n2\n@@omx:b\n@@omx:end\n");
    expect(sections.get("a")).toBe("1\n2");
    expect(sections.get("b")).toBe("");
    expect(sections.has("motd")).toBe(false);
  });
});

describe("System Monitor ssh arguments", () => {
  const options = {
    platform: "linux",
    homeDirectory: "/home/me",
    controlDirectory: "/run/omx",
  };
  const session = {
    host: "[::1]",
    port: 2222,
    user: "deploy",
    authentication: "password" as const,
  };

  it("only reuses the shared connection, never prompting or forwarding", () => {
    const probe = monitorProbeArguments(session, options, "PROBE")!;
    expect(probe.check).toEqual([
      "-o",
      "ControlPath=/run/omx/%C",
      "-o",
      "ControlMaster=no",
      "-p",
      "2222",
      "-l",
      "deploy",
      "-O",
      "check",
      "::1",
    ]);
    expect(probe.exec.slice(0, 4)).toEqual([
      "-o",
      "BatchMode=yes",
      "-o",
      "ConnectTimeout=5",
    ]);
    expect(probe.exec).toContain("-T");
    expect(probe.exec).toContain("-x");
    expect(probe.exec).toContain("-a");
    expect(probe.exec.at(-2)).toBe("::1");
    expect(probe.exec.at(-1)).toBe("PROBE");
  });

  it.each([
    [{ platform: "win32" }, {}],
    [{}, { proxyJump: "bastion" }],
    [{}, { x11: true }],
    [{}, { multiplex: false }],
    [{}, { forwards: [{ kind: "dynamic" as const, listenPort: 1080 }] }],
  ])(
    "has no probe without connection sharing (%j %j)",
    (extraOptions, extraSession) => {
      expect(
        monitorProbeArguments(
          { ...session, ...extraSession },
          { ...options, ...extraOptions },
          "PROBE",
        ),
      ).toBeUndefined();
    },
  );
});

function localSample(label = "here"): MonitorSample {
  return {
    source: "local",
    label,
    collectedAt: 1,
    responseMs: 1,
    system: {},
    disks: [],
  };
}

describe("System Monitor service", () => {
  const target = {
    executable: "ssh",
    check: ["-O", "check", "host"],
    exec: ["host", "PROBE"],
    label: "me@host",
  };

  it("reports SSH panes without a shared connection instead of probing", async () => {
    const run = vi.fn<ProbeRunner>();
    const monitor = createSystemMonitor({ local: vi.fn(), run, now: () => 0 });
    expect(
      await monitor.sample(
        { detail: false, sessionId: "a" as never },
        undefined,
      ),
    ).toEqual({
      ok: false,
      reason: "no-shared-connection",
    });
    expect(run).not.toHaveBeenCalled();
  });

  it("does not run the probe while the master connection is down", async () => {
    const run = vi
      .fn<ProbeRunner>()
      .mockResolvedValue({ code: 255, stdout: "" });
    const monitor = createSystemMonitor({ local: vi.fn(), run, now: () => 0 });
    expect(await monitor.sample({ detail: false }, target)).toEqual({
      ok: false,
      reason: "not-connected",
      label: "me@host",
    });
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("fails cleanly on truncated output and shares concurrent requests", async () => {
    let clock = 0;
    const run = vi
      .fn<ProbeRunner>()
      .mockResolvedValueOnce({ code: 0, stdout: "" })
      .mockResolvedValueOnce({ code: 0, stdout: "@@omx:host\nh\n" });
    const monitor = createSystemMonitor({
      local: vi.fn(),
      run,
      now: () => clock,
    });
    const [first, second] = await Promise.all([
      monitor.sample({ detail: false }, target),
      monitor.sample({ detail: false }, target),
    ]);
    expect(first).toEqual({ ok: false, reason: "failed", label: "me@host" });
    expect(second).toBe(first);
    expect(run).toHaveBeenCalledTimes(2);
    clock = 10_000;
    run.mockResolvedValue({ code: 0, stdout: "@@omx:host\nh\n@@omx:end\n" });
    const ok = await monitor.sample({ detail: false }, target);
    expect(ok.ok).toBe(true);
    expect(isMonitorResult(ok)).toBe(true);
  });

  it("measures this computer for local panes and turns errors into failures", async () => {
    const local = vi
      .fn()
      .mockResolvedValueOnce(localSample())
      .mockRejectedValueOnce(new Error("boom"));
    let clock = 0;
    const monitor = createSystemMonitor({
      local,
      run: vi.fn(),
      now: () => clock,
    });
    expect(
      await monitor.sample({ detail: true, directory: "/tmp" }, "local"),
    ).toEqual({
      ok: true,
      sample: localSample(),
    });
    expect(local).toHaveBeenCalledWith({ directory: "/tmp", detail: true });
    clock = 10_000;
    expect(
      await monitor.sample({ detail: true, directory: "/tmp" }, "local"),
    ).toEqual({
      ok: false,
      reason: "failed",
    });
  });
});

describe("local collector", () => {
  const files: Record<string, string> = {
    "/proc/stat": STAT_1,
    "/proc/meminfo": MEMINFO,
    "/proc/net/dev": NET,
    "/proc/loadavg": "1 2 3 1/1 1",
    "/proc/uptime": "120 1",
    "/etc/os-release": 'PRETTY_NAME="Test Linux"',
    "/sys/class/power_supply/BAT0/type": "Battery\n",
    "/sys/class/power_supply/BAT0/capacity": "87\n",
    "/sys/class/power_supply/BAT0/status": "Charging\n",
    "/sys/class/thermal/thermal_zone0/temp": "50000",
    "/proc/7/stat":
      "7 (my (odd) proc) S 1 1 1 0 -1 0 0 0 0 0 100 50 0 0 20 0 1 0 0 0 256",
  };
  const fakeOs = {
    hostname: () => "box",
    userInfo: () => ({ username: "me" }) as never,
    type: () => "Linux",
    release: () => "6.1.0",
    version: () => "#1 SMP",
    arch: () => "arm64",
    uptime: () => 5,
    cpus: () => [
      {
        model: "Test CPU",
        speed: 1,
        times: { user: 1, nice: 0, sys: 1, idle: 8, irq: 0 },
      },
    ],
    loadavg: () => [0, 0, 0],
    totalmem: () => 1024 * 1024,
    freemem: () => 512 * 1024,
  };

  it("reads Linux /proc and /sys, with processes only on request", async () => {
    let now = 1_000;
    const collect = createLocalCollector({
      platform: "linux",
      readText: async (file) => {
        if (file in files) return files[file]!;
        throw new Error("ENOENT");
      },
      readSmallTextSync: (file) => {
        if (file in files) return files[file]!;
        throw new Error("ENOENT");
      },
      listDirectory: async (directory) =>
        ({
          "/sys/class/power_supply": ["AC", "BAT0"],
          "/sys/class/thermal": ["thermal_zone0", "cooling_device0"],
          "/proc": ["7", "8", "self", "cpuinfo"],
        })[directory] ?? [],
      statfs: async () => ({ blocks: 100, bfree: 40, bavail: 30, bsize: 1024 }),
      os: fakeOs as never,
      now: () => now,
      homeDirectory: "/home/me",
    });
    const sample = await collect({
      directory: "/home/me/project",
      detail: false,
    });
    expect(sample.system).toMatchObject({
      hostname: "box",
      user: "me",
      os: "Test Linux",
      uptimeSeconds: 120,
    });
    expect(sample.cpu).toMatchObject({
      count: 2,
      load: [1, 2, 3],
      model: "Test CPU",
    });
    expect(sample.cpu?.percent).toBeUndefined();
    expect(sample.disks).toEqual([
      { mount: "/home/me/project", total: 90 * 1024, used: 60 * 1024 },
    ]);
    expect(sample.battery).toEqual({ percent: 87, charging: true });
    expect(sample.temperature).toBe(50);
    expect(sample.processes).toBeUndefined();
    expect(isMonitorSample(sample)).toBe(true);

    now = 2_000;
    files["/proc/stat"] = STAT_2;
    const detailed = await collect({ detail: true });
    expect(detailed.cpu?.percent).toBeCloseTo(50);
    expect(detailed.processes?.[0]).toMatchObject({
      pid: 7,
      name: "my (odd) proc",
    });
    expect(isMonitorSample(detailed)).toBe(true);
  });

  it("uses portable figures elsewhere and leaves out what is unknown", async () => {
    const collect = createLocalCollector({
      platform: "win32",
      readText: async () => {
        throw new Error("no /proc here");
      },
      readSmallTextSync: () => {
        throw new Error("no /proc here");
      },
      listDirectory: async () => [],
      statfs: async () => {
        throw new Error("unreadable");
      },
      os: fakeOs as never,
      now: () => 0,
      homeDirectory: "C:\\Users\\me",
    });
    const sample = await collect({ detail: true });
    expect(sample.memory).toEqual({ total: 1024 * 1024, used: 512 * 1024 });
    expect(sample.cpu?.load).toBeUndefined();
    expect(sample.swap).toBeUndefined();
    expect(sample.network).toBeUndefined();
    expect(sample.processes).toBeUndefined();
    expect(sample.disks).toEqual([]);
    expect(sample.system.os).toBe("#1 SMP");
    expect(isMonitorSample(sample)).toBe(true);
  });
});

describe("System Monitor contract and configuration", () => {
  it("validates requests and rejects unexpected keys", () => {
    expect(isMonitorRequest({ detail: false })).toBe(true);
    expect(isMonitorRequest({ detail: true, directory: "/x" })).toBe(true);
    expect(isMonitorRequest({ detail: true, host: "evil" })).toBe(false);
    expect(isMonitorRequest({ detail: true, directory: "a\0b" })).toBe(false);
    expect(isMonitorResult({ ok: false, reason: "other" })).toBe(false);
    expect(
      isMonitorSample({ ...localSample(), memory: { total: 1, used: 2 } }),
    ).toBe(false);
  });

  it("defaults the monitor section to a hidden status bar", () => {
    expect(
      validateUserConfiguration({ version: 1 }, "/c.json", new Set()).monitor,
    ).toEqual(DEFAULT_MONITOR_SETTINGS);
    expect(DEFAULT_MONITOR_SETTINGS.statusBar).toBe(false);
  });

  it("accepts a complete monitor section", () => {
    expect(
      validateUserConfiguration(
        {
          version: 1,
          monitor: {
            statusBar: true,
            interval: 5,
            statusItems: ["cpu", "battery"],
          },
        },
        "/c.json",
        new Set(),
      ).monitor,
    ).toEqual({
      statusBar: true,
      interval: 5,
      statusItems: ["cpu", "battery"],
    });
  });

  it.each([
    [{ interval: 0 }, "monitor.interval"],
    [{ interval: 61 }, "monitor.interval"],
    [{ statusBar: "yes" }, "monitor.statusBar"],
    [{ statusItems: ["cpu", "cpu"] }, "monitor.statusItems"],
    [{ statusItems: ["gpu"] }, "monitor.statusItems"],
    [{ colors: true }, "monitor.colors"],
  ])("rejects monitor %j at %s", (monitor, location) => {
    expect(() =>
      validateUserConfiguration({ version: 1, monitor }, "/c.json", new Set()),
    ).toThrow(expect.objectContaining({ location }));
  });

  it("checks monitor preferences patches", () => {
    expect(isPreferencesPatch({ monitorStatusBar: true })).toBe(true);
    expect(isPreferencesPatch({ monitorInterval: 3 })).toBe(true);
    expect(isPreferencesPatch({ monitorInterval: 0 })).toBe(false);
    expect(isPreferencesPatch({ monitorStatusItems: ["cpu", "disk"] })).toBe(
      true,
    );
    expect(isPreferencesPatch({ monitorStatusItems: ["nope"] })).toBe(false);
  });

  it("formats sizes and durations", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.50 KiB");
    expect(formatBytes(150 * 1024 * 1024)).toBe("150 MiB");
    expect(formatUptime(59)).toBe("0m");
    expect(formatUptime(3 * 3600 + 120)).toBe("3h 2m");
    expect(formatUptime(2 * 86_400 + 3600)).toBe("2d 1h");
  });
});
