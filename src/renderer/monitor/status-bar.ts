import type { MessageKey, Translator } from "../../shared/i18n";
import {
  formatBytes,
  formatRate,
  formatUptime,
  MONITOR_STATUS_ITEMS,
  usagePercent,
  type MonitorSample,
  type MonitorStatusItem,
  type MonitorUsage,
} from "../../shared/system-monitor";
import { showContextMenu } from "../ui/context-menu";
import {
  button,
  FAILURE_MESSAGES,
  percentText,
  usageLevel,
} from "./monitor-dom";
import type { MonitorReading, MonitorSampler } from "./monitor-sampler";

export interface StatusItemView {
  readonly text: string;
  readonly title: string;
  readonly percent?: number;
}

type Describe = (
  sample: MonitorSample,
  t: Translator["t"],
) => StatusItemView | undefined;

const usageText = (usage: MonitorUsage, t: Translator["t"]) =>
  t("monitor.usage", {
    used: formatBytes(usage.used),
    total: formatBytes(usage.total),
  });

const usageView = (
  label: string,
  usage: MonitorUsage | undefined,
  t: Translator["t"],
  title = "",
): StatusItemView | undefined =>
  usage && {
    text: `${label} ${percentText(usagePercent(usage))}`,
    title: `${title}${usageText(usage, t)}`,
    percent: usagePercent(usage),
  };

// One describer per indicator; undefined when the host does not report it.
const DESCRIBE: Readonly<Record<MonitorStatusItem, Describe>> = {
  host: (sample, t) => ({
    text: `${t(sample.source === "remote" ? "monitor.badgeRemote" : "monitor.badgeLocal")} · ${sample.system.user ? `${sample.system.user}@` : ""}${sample.system.hostname ?? sample.label}`,
    title: `${t(sample.source === "remote" ? "monitor.sourceRemote" : "monitor.sourceLocal")}: ${sample.label}`,
  }),
  os: ({ system }) =>
    system.os
      ? {
          text: system.os,
          title: [system.os, system.kernel, system.arch]
            .filter(Boolean)
            .join(" · "),
        }
      : undefined,
  cpu: ({ cpu }, t) =>
    cpu && {
      text: `${t("monitor.cpu")} ${cpu.percent === undefined ? "…" : percentText(cpu.percent)}`,
      title: t("monitor.cores", { count: cpu.count }),
      ...(cpu.percent === undefined ? {} : { percent: cpu.percent }),
    },
  memory: ({ memory }, t) => usageView(t("monitor.memory"), memory, t),
  swap: ({ swap }, t) => usageView(t("monitor.swap"), swap, t),
  disk: ({ disks }, t) =>
    usageView(
      t("monitor.item.disk"),
      disks[0],
      t,
      disks[0] ? `${disks[0].mount}: ` : "",
    ),
  network: ({ network }, t) =>
    network && {
      text: `↓ ${formatRate(network.rx)} ↑ ${formatRate(network.tx)}`,
      title: t("monitor.network"),
    },
  uptime: ({ system }, t) =>
    system.uptimeSeconds === undefined
      ? undefined
      : {
          text: formatUptime(system.uptimeSeconds),
          title: t("monitor.uptime"),
        },
  // Only SSH hosts have a round trip worth showing.
  latency: (sample, t) =>
    sample.source === "remote"
      ? { text: `${sample.responseMs} ms`, title: t("monitor.latency") }
      : undefined,
  temperature: ({ temperature }, t) =>
    temperature === undefined
      ? undefined
      : {
          text: `${temperature.toFixed(0)} °C`,
          title: t("monitor.temperature"),
        },
  battery: ({ battery }, t) =>
    battery && {
      text: `${t("monitor.battery")} ${percentText(battery.percent)}${battery.charging ? " ⚡" : ""}`,
      title: t(battery.charging ? "monitor.charging" : "monitor.battery"),
    },
};

export function statusItemText(
  item: MonitorStatusItem,
  sample: MonitorSample,
  t: Translator["t"],
): StatusItemView | undefined {
  return DESCRIBE[item](sample, t);
}

export interface StatusBar {
  apply(settings: {
    readonly visible: boolean;
    readonly items: readonly MonitorStatusItem[];
  }): void;
  dispose(): void;
}

export type StatusBarPatch = {
  readonly monitorStatusBar?: boolean;
  readonly monitorStatusItems?: readonly MonitorStatusItem[];
};

// The status bar below the terminal. It subscribes to the sampler only
// while visible, so a hidden bar measures nothing.
export function createStatusBar(
  root: HTMLElement,
  options: {
    readonly translator: Translator;
    readonly sampler: Pick<MonitorSampler, "attach" | "latest">;
    readonly openMonitor: () => void;
    // Persists a change made from the bar's own menu (config.json).
    readonly save?: (patch: StatusBarPatch) => void;
  },
): StatusBar {
  const document = root.ownerDocument;
  const t = options.translator.t.bind(options.translator);
  let items: readonly MonitorStatusItem[] = [];
  let detach: (() => void) | undefined;
  root.setAttribute("role", "status");
  root.setAttribute("aria-label", t("monitor.statusBarLabel"));
  root.hidden = true;

  const render = ({ result }: MonitorReading) => {
    if (!result.ok) {
      const message = button(
        document,
        "status-bar-item status-bar-message",
        result.label ?? t("monitor.unavailable"),
        options.openMonitor,
      );
      message.title = t(FAILURE_MESSAGES[result.reason]);
      root.replaceChildren(message);
      return;
    }
    const nodes = items.flatMap((item) => {
      const view = statusItemText(item, result.sample, t);
      if (!view) return [];
      const node = button(
        document,
        "status-bar-item",
        view.text,
        options.openMonitor,
      );
      node.dataset.item = item;
      node.title = `${view.title} — ${t("monitor.openMonitor")}`;
      if (view.percent !== undefined)
        node.dataset.level = usageLevel(view.percent);
      return [node];
    });
    root.replaceChildren(...nodes);
  };

  const toggled = (item: MonitorStatusItem) =>
    items.includes(item)
      ? items.filter((current) => current !== item)
      : MONITOR_STATUS_ITEMS.filter(
          (candidate) => candidate === item || items.includes(candidate),
        );
  const onContextMenu = (event: MouseEvent) => {
    const save = options.save;
    if (!save) return;
    event.preventDefault();
    showContextMenu(document, { x: event.clientX, y: event.clientY }, [
      { label: t("monitor.openMonitor"), action: options.openMonitor },
      { separator: true },
      ...MONITOR_STATUS_ITEMS.map((item) => ({
        label: `${items.includes(item) ? "✓ " : "   "}${t(`monitor.item.${item}` as MessageKey)}`,
        action: () => save({ monitorStatusItems: toggled(item) }),
      })),
      { separator: true },
      {
        label: t("monitor.hideStatusBar"),
        action: () => save({ monitorStatusBar: false }),
      },
    ]);
  };
  root.addEventListener("contextmenu", onContextMenu);

  const hide = () => {
    detach?.();
    detach = undefined;
    root.replaceChildren();
  };
  return {
    apply(settings) {
      items = settings.items;
      const visible = settings.visible && items.length > 0;
      root.hidden = !visible;
      document.body.classList.toggle("status-bar-visible", visible);
      if (!visible) hide();
      else if (!detach)
        detach = options.sampler.attach({ detail: false, update: render });
      else {
        const latest = options.sampler.latest();
        if (latest) render(latest);
      }
    },
    dispose() {
      hide();
      root.removeEventListener("contextmenu", onContextMenu);
      root.hidden = true;
      document.body.classList.remove("status-bar-visible");
    },
  };
}
