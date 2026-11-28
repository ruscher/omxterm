import type {
  MonitorCpu,
  MonitorSample,
  MonitorSystem,
} from "../shared/system-monitor";
import {
  bounded,
  compact,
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
  parseUptime,
  rate,
  type CpuReading,
} from "./system-metrics-proc";

// The read-only probe the SSH channel runs. It is a fixed constant: no user,
// session or terminal text is ever placed in it. It is one line with no
// single quotes, backslashes or "!", so it survives being wrapped in single
// quotes for whatever login shell the account uses (sh, bash, zsh, fish,
// csh). Missing tools or files only leave their section empty.
const SECTIONS = [
  ["host", "hostname 2>/dev/null || cat /proc/sys/kernel/hostname 2>/dev/null"],
  ["user", "id -un 2>/dev/null"],
  ["uname", "uname -srm 2>/dev/null"],
  ["os", '( . /etc/os-release 2>/dev/null && echo "$PRETTY_NAME" )'],
  ["uptime", "cat /proc/uptime 2>/dev/null"],
  ["loadavg", "cat /proc/loadavg 2>/dev/null"],
  ["stat", 'grep "^cpu" /proc/stat 2>/dev/null'],
  [
    "meminfo",
    'grep -E "^(MemTotal|MemAvailable|MemFree|Buffers|Cached|SwapTotal|SwapFree):" /proc/meminfo 2>/dev/null',
  ],
  ["net", "cat /proc/net/dev 2>/dev/null"],
  ["df", 'df -kP / "$HOME" 2>/dev/null'],
  [
    "hwmon",
    'for h in /sys/class/hwmon/hwmon*; do echo "$(cat $h/name 2>/dev/null) $(cat $h/temp1_input 2>/dev/null)"; done 2>/dev/null | head -n 32',
  ],
  [
    "thermal",
    "cat /sys/class/thermal/thermal_zone*/temp 2>/dev/null | head -n 16",
  ],
] as const;
const DETAIL_SECTIONS = [
  ["ps", "ps -eo pid=,pcpu=,pmem=,comm= --sort=-pcpu 2>/dev/null | head -n 25"],
] as const;

export const REMOTE_SECTION_MARKER = "@@omx:";

export function remoteProbeScript(detail: boolean): string {
  const sections = detail ? [...SECTIONS, ...DETAIL_SECTIONS] : SECTIONS;
  return [
    "export LC_ALL=C",
    ...sections.map(
      ([name, command]) => `echo ${REMOTE_SECTION_MARKER}${name}; ${command}`,
    ),
    `echo ${REMOTE_SECTION_MARKER}end`,
  ].join("; ");
}

// The remote command ssh sends to the login shell: sh runs the probe.
export function remoteProbeCommand(detail: boolean): string {
  return `sh -c '${remoteProbeScript(detail)}'`;
}

export function splitSections(output: string): ReadonlyMap<string, string> {
  const sections = new Map<string, string>();
  let current: string | undefined;
  let lines: string[] = [];
  const flush = () => {
    if (current !== undefined) sections.set(current, lines.join("\n"));
  };
  for (const line of output.split("\n")) {
    if (line.startsWith(REMOTE_SECTION_MARKER)) {
      flush();
      current = line.slice(REMOTE_SECTION_MARKER.length).trim();
      lines = [];
    } else if (current !== undefined) lines.push(line);
  }
  flush();
  return sections;
}

// What a host's previous reading leaves for the next one.
export interface RemoteCounters {
  readonly cpu?: CpuReading;
  readonly network?: {
    readonly rx: number;
    readonly tx: number;
    readonly at: number;
  };
}

// A sample from the probe output. The output is untrusted text from the
// remote host: every field is parsed, bounded and checked.
export function remoteSample(
  output: string,
  context: {
    readonly label: string;
    readonly collectedAt: number;
    readonly responseMs: number;
    readonly detail: boolean;
    readonly previous: RemoteCounters | undefined;
  },
): { readonly sample: MonitorSample; readonly counters: RemoteCounters } {
  const sections = splitSections(output);
  const section = (name: string) => sections.get(name) ?? "";
  const cpu = parseCpuTimes(section("stat"));
  const memory = parseMeminfo(section("meminfo"));
  const totals = parseNetDev(section("net"));
  const network = totals && { ...totals, at: context.collectedAt };
  const processes = context.detail ? parsePs(section("ps")) : [];
  const sample: MonitorSample = {
    source: "remote",
    label: bounded(context.label),
    collectedAt: context.collectedAt,
    responseMs: Math.max(0, Math.round(context.responseMs)),
    system: remoteSystem(section),
    disks: parseDf(section("df")),
    ...compact({
      cpu: cpu && remoteCpu(cpu, context.previous?.cpu, section("loadavg")),
      memory: memory.memory,
      swap: memory.swap?.total ? memory.swap : undefined,
      network: network && rate(context.previous?.network, network),
      temperature:
        parseHwmon(section("hwmon")) ?? parseThermal(section("thermal")),
      processes: processes.length > 0 ? processes : undefined,
    }),
  };
  return { sample, counters: compact({ cpu, network }) };
}

function firstLine(text: string): string | undefined {
  const line = text.split("\n")[0]?.trim() ?? "";
  return line === "" ? undefined : bounded(line);
}

// Identity from hostname, id, uname -srm and os-release; uname's system
// name stands in for the OS when os-release is missing (BSD, macOS).
function remoteSystem(section: (name: string) => string): MonitorSystem {
  const [system, kernel, arch] =
    firstLine(section("uname"))?.split(/\s+/u) ?? [];
  return compact({
    hostname: firstLine(section("host")),
    user: firstLine(section("user")),
    os: parseOsRelease(section("os")) ?? system,
    kernel,
    arch,
    uptimeSeconds: parseUptime(section("uptime")),
  });
}

function remoteCpu(
  reading: CpuReading,
  previous: CpuReading | undefined,
  loadavg: string,
): MonitorCpu {
  const usage = cpuUsage(previous, reading);
  return {
    cores: usage?.cores ?? [],
    count: reading.cores.length,
    ...compact({ percent: usage?.percent, load: parseLoadavg(loadavg) }),
  };
}
