import type { MessageKey, Translator } from "../../shared/i18n";
import {
  formatBytes,
  formatRate,
  formatUptime,
  usagePercent,
  type MonitorProcess,
  type MonitorSample,
  type MonitorUsage,
} from "../../shared/system-monitor";
import {
  button,
  element,
  FAILURE_MESSAGES,
  meter,
  percentText,
  sparkline,
} from "./monitor-dom";
import type {
  MonitorHistory,
  MonitorReading,
  MonitorSampler,
} from "./monitor-sampler";

type SortKey = "cpu" | "memory";

// What every section builder needs: the document, translations and the
// panel's small layout helpers.
interface Kit {
  readonly document: Document;
  readonly t: Translator["t"];
  readonly unavailable: string;
}

function section(kit: Kit, title: string, ...children: Node[]): HTMLElement {
  const node = element(kit.document, "section", "monitor-section");
  node.append(
    element(kit.document, "h3", "monitor-heading", title),
    ...children,
  );
  return node;
}

function row(kit: Kit, label: string, value: string): HTMLElement {
  const node = element(kit.document, "div", "monitor-row");
  node.append(
    element(kit.document, "span", "monitor-label", label),
    element(kit.document, "span", "monitor-value", value),
  );
  return node;
}

function usageRows(
  kit: Kit,
  title: string,
  usage: MonitorUsage,
): HTMLElement[] {
  const percent = usagePercent(usage);
  const amounts = kit.t("monitor.usage", {
    used: formatBytes(usage.used),
    total: formatBytes(usage.total),
  });
  return [
    row(kit, title, `${percentText(percent)} · ${amounts}`),
    meter(kit.document, percent, `${title} ${percentText(percent)}`),
  ];
}

function hostHeader(
  kit: Kit,
  sample: MonitorSample,
  paused: boolean,
): HTMLElement {
  const { system } = sample;
  const header = element(kit.document, "div", "monitor-host");
  const badge = element(
    kit.document,
    "span",
    "monitor-badge",
    kit.t(
      sample.source === "remote" ? "monitor.badgeRemote" : "monitor.badgeLocal",
    ),
  );
  badge.dataset.source = sample.source;
  badge.title = kit.t(
    sample.source === "remote" ? "monitor.sourceRemote" : "monitor.sourceLocal",
  );
  header.append(
    badge,
    element(
      kit.document,
      "span",
      "monitor-host-name",
      `${system.user ? `${system.user}@` : ""}${system.hostname ?? sample.label}`,
    ),
  );
  if (paused)
    header.append(
      element(kit.document, "span", "monitor-paused", kit.t("monitor.paused")),
    );
  return header;
}

function systemSection(kit: Kit, sample: MonitorSample): HTMLElement {
  const { system } = sample;
  const value = (text: string | undefined) => text ?? kit.unavailable;
  return section(
    kit,
    kit.t("monitor.system"),
    row(kit, kit.t("monitor.os"), value(system.os)),
    row(kit, kit.t("monitor.kernel"), value(system.kernel)),
    row(kit, kit.t("monitor.arch"), value(system.arch)),
    row(
      kit,
      kit.t("monitor.uptime"),
      value(
        system.uptimeSeconds === undefined
          ? undefined
          : formatUptime(system.uptimeSeconds),
      ),
    ),
    ...(sample.source === "remote"
      ? [row(kit, kit.t("monitor.latency"), `${sample.responseMs} ms`)]
      : []),
  );
}

function cpuSection(
  kit: Kit,
  sample: MonitorSample,
  history: MonitorHistory,
): HTMLElement[] {
  const cpu = sample.cpu;
  if (!cpu) return [];
  const cores = element(kit.document, "div", "monitor-cores");
  cpu.cores.forEach((value, index) => {
    const core = meter(
      kit.document,
      value,
      `${kit.t("monitor.cpu")} ${index}: ${percentText(value)}`,
    );
    core.title = `${index}: ${percentText(value)}`;
    cores.append(core);
  });
  const load = cpu.load
    ? [
        element(
          kit.document,
          "p",
          "monitor-hint",
          kit.t("monitor.load", {
            one: cpu.load[0].toFixed(2),
            five: cpu.load[1].toFixed(2),
            fifteen: cpu.load[2].toFixed(2),
          }),
        ),
      ]
    : [];
  return [
    section(
      kit,
      kit.t("monitor.cpu"),
      row(
        kit,
        cpu.model ?? kit.t("monitor.cores", { count: cpu.count }),
        cpu.percent === undefined ? "…" : percentText(cpu.percent),
      ),
      sparkline(kit.document, history.cpu, {
        max: 100,
        label: kit.t("monitor.cpu"),
      }),
      ...load,
      ...(cpu.cores.length > 0 ? [cores] : []),
    ),
  ];
}

function memorySection(
  kit: Kit,
  sample: MonitorSample,
  history: MonitorHistory,
): HTMLElement {
  const title = kit.t("monitor.memory");
  return section(
    kit,
    title,
    ...(sample.memory
      ? [
          ...usageRows(kit, title, sample.memory),
          sparkline(kit.document, history.memory, { max: 100, label: title }),
        ]
      : [row(kit, title, kit.unavailable)]),
    ...(sample.swap ? usageRows(kit, kit.t("monitor.swap"), sample.swap) : []),
  );
}

function disksSection(kit: Kit, sample: MonitorSample): HTMLElement[] {
  return sample.disks.length === 0
    ? []
    : [
        section(
          kit,
          kit.t("monitor.disks"),
          ...sample.disks.flatMap((disk) => usageRows(kit, disk.mount, disk)),
        ),
      ];
}

function networkSection(
  kit: Kit,
  sample: MonitorSample,
  history: MonitorHistory,
): HTMLElement {
  const down = kit.t("monitor.download");
  const up = kit.t("monitor.upload");
  return section(
    kit,
    kit.t("monitor.network"),
    ...(sample.network
      ? [
          row(kit, down, formatRate(sample.network.rx)),
          sparkline(kit.document, history.rx, { label: down }),
          row(kit, up, formatRate(sample.network.tx)),
          sparkline(kit.document, history.tx, { label: up }),
        ]
      : [row(kit, kit.t("monitor.network"), kit.unavailable)]),
  );
}

function sensorsSection(kit: Kit, sample: MonitorSample): HTMLElement[] {
  const { temperature, battery } = sample;
  if (temperature === undefined && !battery) return [];
  const charging = battery?.charging ? ` · ${kit.t("monitor.charging")}` : "";
  return [
    section(
      kit,
      `${kit.t("monitor.temperature")} · ${kit.t("monitor.battery")}`,
      row(
        kit,
        kit.t("monitor.temperature"),
        temperature === undefined
          ? kit.unavailable
          : `${temperature.toFixed(1)} °C`,
      ),
      row(
        kit,
        kit.t("monitor.battery"),
        battery
          ? `${percentText(battery.percent)}${charging}`
          : kit.unavailable,
      ),
    ),
  ];
}

function processTable(
  kit: Kit,
  processes: readonly MonitorProcess[],
  sortBy: SortKey,
  sort: (key: SortKey) => void,
): HTMLElement {
  const { document, t } = kit;
  const table = element(document, "table", "monitor-processes");
  const head = element(document, "thead");
  const headRow = element(document, "tr");
  const sortHeader = (key: SortKey, label: MessageKey) => {
    const cell = element(document, "th");
    cell.setAttribute("aria-sort", sortBy === key ? "descending" : "none");
    cell.append(button(document, "monitor-sort", t(label), () => sort(key)));
    return cell;
  };
  headRow.append(
    element(document, "th", undefined, t("monitor.pid")),
    element(document, "th", undefined, t("monitor.name")),
    sortHeader("cpu", "monitor.sortCpu"),
    sortHeader("memory", "monitor.sortMemory"),
  );
  head.append(headRow);
  const rows = element(document, "tbody");
  const sorted = [...processes].sort(
    (left, right) => right[sortBy] - left[sortBy],
  );
  for (const process of sorted) {
    const line = element(document, "tr");
    line.append(
      element(document, "td", "monitor-number", String(process.pid)),
      element(document, "td", "monitor-name", process.name),
      element(document, "td", "monitor-number", `${process.cpu.toFixed(1)}%`),
      element(
        document,
        "td",
        "monitor-number",
        `${process.memory.toFixed(1)}%`,
      ),
    );
    rows.append(line);
  }
  table.append(head, rows);
  return table;
}

// The Monitor sidebar panel: everything the host reports, with graphs. It
// holds the sampler (with per-process figures) only while it is shown.
export function createMonitorPanel(
  document: Document,
  options: {
    readonly translator: Translator;
    readonly sampler: Pick<
      MonitorSampler,
      "attach" | "isPaused" | "setPaused" | "refresh"
    >;
    readonly statusBarVisible: () => boolean;
    readonly setStatusBar?: (visible: boolean) => void;
  },
): {
  readonly element: HTMLElement;
  activate(): void;
  deactivate(): void;
  dispose(): void;
} {
  const t = options.translator.t.bind(options.translator);
  const kit: Kit = { document, t, unavailable: t("monitor.unavailable") };
  const { sampler } = options;
  let sortBy: SortKey = "cpu";
  let detach: (() => void) | undefined;
  let last: MonitorReading | undefined;

  const root = element(document, "div", "monitor-panel");
  const body = element(document, "div", "monitor-body");
  body.append(element(document, "p", "monitor-empty", t("monitor.loading")));
  const pause = button(document, "omx-button omx-button-default", "", () => {
    sampler.setPaused(!sampler.isPaused());
    rerender();
  });
  const refresh = button(
    document,
    "omx-button omx-button-default",
    t("monitor.refresh"),
    () => {
      if (sampler.isPaused()) sampler.setPaused(false);
      sampler.refresh();
      syncButtons();
    },
  );
  const statusToggle = button(
    document,
    "omx-button omx-button-default",
    "",
    () => options.setStatusBar?.(!options.statusBarVisible()),
  );
  const toolbar = element(document, "div", "monitor-toolbar");
  toolbar.append(
    pause,
    refresh,
    ...(options.setStatusBar ? [statusToggle] : []),
  );
  root.append(toolbar, body);

  function syncButtons() {
    pause.textContent = t(
      sampler.isPaused() ? "monitor.resume" : "monitor.pause",
    );
    pause.setAttribute("aria-pressed", String(sampler.isPaused()));
    statusToggle.textContent = t(
      options.statusBarVisible()
        ? "monitor.hideStatusBar"
        : "monitor.showStatusBar",
    );
  }
  function rerender() {
    syncButtons();
    if (last) render(last);
  }
  function render(reading: MonitorReading) {
    last = reading;
    syncButtons();
    const { result, history } = reading;
    if (!result.ok) {
      body.replaceChildren(
        ...(result.label
          ? [element(document, "p", "monitor-host", result.label)]
          : []),
        element(
          document,
          "p",
          "monitor-empty",
          t(FAILURE_MESSAGES[result.reason]),
        ),
      );
      return;
    }
    const sample = result.sample;
    const processes = sample.processes?.length
      ? processTable(kit, sample.processes, sortBy, (key) => {
          sortBy = key;
          rerender();
        })
      : element(
          document,
          "p",
          "monitor-hint",
          t("monitor.processesUnavailable"),
        );
    body.replaceChildren(
      hostHeader(kit, sample, sampler.isPaused()),
      systemSection(kit, sample),
      ...cpuSection(kit, sample, history),
      memorySection(kit, sample, history),
      ...disksSection(kit, sample),
      networkSection(kit, sample, history),
      ...sensorsSection(kit, sample),
      section(kit, t("monitor.processes"), processes),
    );
  }

  return {
    element: root,
    activate() {
      syncButtons();
      detach ??= sampler.attach({ detail: true, update: render });
    },
    deactivate() {
      detach?.();
      detach = undefined;
    },
    dispose() {
      detach?.();
      detach = undefined;
    },
  };
}
