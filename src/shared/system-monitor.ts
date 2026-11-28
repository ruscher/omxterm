import {
  isTerminalSessionId,
  type TerminalSessionId,
} from "./terminal-contract";

// The System Monitor: host metrics for the focused pane, read locally from
// the operating system or, for an SSH pane, through the connection the
// terminal already authenticated. Nothing is sent anywhere else.
export const systemMonitorIpc = {
  sample: "monitor:sample",
  // Main asks the focused window to show or hide the Monitor panel.
  toggle: "monitor:toggle",
} as const;

// Status bar indicators, in display order.
export const MONITOR_STATUS_ITEMS = [
  "host",
  "os",
  "cpu",
  "memory",
  "swap",
  "disk",
  "network",
  "uptime",
  "latency",
  "temperature",
  "battery",
] as const;
export type MonitorStatusItem = (typeof MONITOR_STATUS_ITEMS)[number];

export const DEFAULT_MONITOR_STATUS_ITEMS: readonly MonitorStatusItem[] =
  Object.freeze(["host", "cpu", "memory", "disk", "latency"]);
export const MIN_MONITOR_INTERVAL = 1;
export const MAX_MONITOR_INTERVAL = 60;
export const DEFAULT_MONITOR_INTERVAL = 2;

// What config.json's "monitor" section resolves to.
export interface MonitorSettings {
  readonly statusBar: boolean;
  // Seconds between samples while the status bar or the panel is visible.
  readonly interval: number;
  readonly statusItems: readonly MonitorStatusItem[];
}

export const DEFAULT_MONITOR_SETTINGS: MonitorSettings = Object.freeze({
  statusBar: false,
  interval: DEFAULT_MONITOR_INTERVAL,
  statusItems: DEFAULT_MONITOR_STATUS_ITEMS,
});

export function isMonitorStatusItems(
  value: unknown,
): value is readonly MonitorStatusItem[] {
  return (
    Array.isArray(value) &&
    value.length <= MONITOR_STATUS_ITEMS.length &&
    new Set(value).size === value.length &&
    value.every((item) =>
      (MONITOR_STATUS_ITEMS as readonly unknown[]).includes(item),
    )
  );
}

export function isMonitorInterval(value: unknown): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= MIN_MONITOR_INTERVAL &&
    (value as number) <= MAX_MONITOR_INTERVAL
  );
}

export function isMonitorSettings(value: unknown): value is MonitorSettings {
  return (
    isRecord(value) &&
    Object.keys(value).length === 3 &&
    typeof value.statusBar === "boolean" &&
    isMonitorInterval(value.interval) &&
    isMonitorStatusItems(value.statusItems)
  );
}

export interface MonitorRequest {
  // The pane whose host is measured; absent measures this computer.
  readonly sessionId?: TerminalSessionId;
  // The pane's local folder, for the disk it lives on.
  readonly directory?: string;
  // Per-process figures cost more, so only the Monitor panel asks for them.
  readonly detail: boolean;
}

export interface MonitorUsage {
  readonly total: number;
  readonly used: number;
}

export interface MonitorDisk extends MonitorUsage {
  readonly mount: string;
}

export interface MonitorProcess {
  readonly pid: number;
  readonly name: string;
  // Percent of one CPU, like top.
  readonly cpu: number;
  // Percent of physical memory.
  readonly memory: number;
}

export interface MonitorSystem {
  readonly hostname?: string;
  readonly user?: string;
  readonly os?: string;
  readonly kernel?: string;
  readonly arch?: string;
  readonly uptimeSeconds?: number;
}

export interface MonitorCpu {
  // Absent on the first sample: usage needs two readings.
  readonly percent?: number;
  readonly cores: readonly number[];
  readonly count: number;
  readonly load?: readonly [number, number, number];
  readonly model?: string;
}

export interface MonitorSample {
  readonly source: "local" | "remote";
  // user@host:port for SSH panes, the host name otherwise.
  readonly label: string;
  readonly collectedAt: number;
  // How long the reading took; over SSH this is the round trip through the
  // shared connection.
  readonly responseMs: number;
  readonly system: MonitorSystem;
  readonly cpu?: MonitorCpu;
  readonly memory?: MonitorUsage;
  readonly swap?: MonitorUsage;
  readonly disks: readonly MonitorDisk[];
  // Bytes per second over all non-loopback interfaces.
  readonly network?: { readonly rx: number; readonly tx: number };
  readonly temperature?: number;
  readonly battery?: { readonly percent: number; readonly charging: boolean };
  readonly processes?: readonly MonitorProcess[];
}

// Why a pane's host could not be measured.
export const MONITOR_FAILURES = [
  // The SSH pane has no shared connection to reuse (Windows, jump hosts,
  // forwards, X11, sharing turned off) and OMXTerm will not open another.
  "no-shared-connection",
  // The shared connection is not up (the session ended or is connecting).
  "not-connected",
  // The probe ran but failed or timed out.
  "failed",
] as const;
export type MonitorFailure = (typeof MONITOR_FAILURES)[number];

export type MonitorResult =
  | { readonly ok: true; readonly sample: MonitorSample }
  | {
      readonly ok: false;
      readonly reason: MonitorFailure;
      readonly label?: string;
    };

export const MAX_MONITOR_CORES = 512;
export const MAX_MONITOR_DISKS = 32;
export const MAX_MONITOR_PROCESSES = 25;
const MAX_TEXT = 256;
const MAX_PATH = 4_096;

export function isMonitorRequest(value: unknown): value is MonitorRequest {
  if (!isRecord(value)) return false;
  return (
    Object.keys(value).every((key) =>
      ["sessionId", "directory", "detail"].includes(key),
    ) &&
    typeof value.detail === "boolean" &&
    (value.sessionId === undefined || isTerminalSessionId(value.sessionId)) &&
    (value.directory === undefined ||
      (typeof value.directory === "string" &&
        value.directory.length > 0 &&
        value.directory.length <= MAX_PATH &&
        !value.directory.includes("\0")))
  );
}

export function isMonitorResult(value: unknown): value is MonitorResult {
  if (!isRecord(value)) return false;
  if (value.ok === true) return isMonitorSample(value.sample);
  return (
    value.ok === false &&
    (MONITOR_FAILURES as readonly unknown[]).includes(value.reason) &&
    (value.label === undefined || isText(value.label))
  );
}

export function isMonitorSample(value: unknown): value is MonitorSample {
  return (
    isRecord(value) &&
    (value.source === "local" || value.source === "remote") &&
    isText(value.label) &&
    isFiniteNumber(value.collectedAt) &&
    isNonNegative(value.responseMs) &&
    isSystem(value.system) &&
    optional(value.cpu, isCpu) &&
    optional(value.memory, isUsage) &&
    optional(value.swap, isUsage) &&
    isDisks(value.disks) &&
    optional(value.network, isNetwork) &&
    optional(value.temperature, isFiniteNumber) &&
    optional(value.battery, isBattery) &&
    optional(value.processes, isProcesses)
  );
}

const optional = (
  value: unknown,
  check: (value: unknown) => boolean,
): boolean => value === undefined || check(value);

const isDisks = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= MAX_MONITOR_DISKS &&
  value.every(
    (disk) => isUsage(disk) && isText((disk as { mount?: unknown }).mount),
  );

const isNetwork = (value: unknown): boolean =>
  isRecord(value) && isNonNegative(value.rx) && isNonNegative(value.tx);

const isBattery = (value: unknown): boolean =>
  isRecord(value) &&
  isPercent(value.percent) &&
  typeof value.charging === "boolean";

const isProcesses = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.length <= MAX_MONITOR_PROCESSES &&
  value.every(isProcess);

function isSystem(value: unknown): value is MonitorSystem {
  return (
    isRecord(value) &&
    ["hostname", "user", "os", "kernel", "arch"].every(
      (key) => value[key] === undefined || isText(value[key]),
    ) &&
    (value.uptimeSeconds === undefined || isNonNegative(value.uptimeSeconds))
  );
}

function isCpu(value: unknown): value is MonitorCpu {
  return (
    isRecord(value) &&
    (value.percent === undefined || isPercent(value.percent)) &&
    Array.isArray(value.cores) &&
    value.cores.length <= MAX_MONITOR_CORES &&
    value.cores.every(isPercent) &&
    Number.isInteger(value.count) &&
    (value.count as number) >= 0 &&
    (value.count as number) <= MAX_MONITOR_CORES &&
    (value.load === undefined ||
      (Array.isArray(value.load) &&
        value.load.length === 3 &&
        value.load.every(isNonNegative))) &&
    (value.model === undefined || isText(value.model))
  );
}

function isUsage(value: unknown): value is MonitorUsage {
  return (
    isRecord(value) &&
    isNonNegative(value.total) &&
    isNonNegative(value.used) &&
    (value.used as number) <= (value.total as number)
  );
}

function isProcess(value: unknown): value is MonitorProcess {
  return (
    isRecord(value) &&
    Number.isInteger(value.pid) &&
    (value.pid as number) >= 0 &&
    isText(value.name) &&
    isNonNegative(value.cpu) &&
    isPercent(value.memory)
  );
}

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.length <= MAX_TEXT;
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const isNonNegative = (value: unknown): value is number =>
  isFiniteNumber(value) && value >= 0;
const isPercent = (value: unknown): value is number =>
  isNonNegative(value) && value <= 100;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Display helpers shared by the status bar and the Monitor panel.
const BYTE_UNITS = ["B", "KiB", "MiB", "GiB", "TiB", "PiB"] as const;

export function formatBytes(bytes: number): string {
  let value = Math.max(0, bytes);
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = unit === 0 || value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${BYTE_UNITS[unit]}`;
}

export function formatRate(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

export function usagePercent(usage: MonitorUsage): number {
  return usage.total > 0 ? (usage.used / usage.total) * 100 : 0;
}

// "3d 4h", "5h 12m", "7m".
export function formatUptime(seconds: number): string {
  const total = Math.floor(Math.max(0, seconds) / 60);
  const days = Math.floor(total / 1_440);
  const hours = Math.floor((total % 1_440) / 60);
  const minutes = total % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}
