import type { Translator } from "../../shared/i18n";
import type { PreferencesPatch } from "../../shared/preferences";
import {
  DEFAULT_MONITOR_SETTINGS,
  type MonitorSettings,
} from "../../shared/system-monitor";
import type { TerminalSessionId } from "../../shared/terminal-contract";
import type {
  FilesBridge,
  MonitorBridge,
  PreferencesBridge,
} from "../../shared/terminal-bridge";
import type { DirectoryTracker } from "../files/directory-tracker";
import type {
  WorkspacePanelDefinition,
  WorkspaceSidebar,
} from "../workspace-sidebar";
import { createMonitorPanel } from "./monitor-panel";
import { createMonitorSampler } from "./monitor-sampler";
import { createStatusBar, type StatusBar } from "./status-bar";

export interface MonitorSettingsSource {
  current(): MonitorSettings;
  subscribe(listener: (settings: MonitorSettings) => void): () => void;
}

// A settings source that follows configuration reloads: the window host
// publishes each reloaded monitor section to it.
export function createMonitorSettingsChannel(
  initial: MonitorSettings | undefined,
): MonitorSettingsSource & {
  publish(settings: MonitorSettings | undefined): void;
} {
  let current = initial ?? DEFAULT_MONITOR_SETTINGS;
  const listeners = new Set<(settings: MonitorSettings) => void>();
  return {
    current: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    publish(settings) {
      current = settings ?? DEFAULT_MONITOR_SETTINGS;
      for (const listener of listeners) listener(current);
    },
  };
}

// The System Monitor of one window: one sampler shared by the status bar
// and the Monitor panel, the folder the focused pane is in (resolved from
// its OSC 7 report) and main's toggle requests.
export function mountMonitor(
  workspace: {
    readonly monitor?: MonitorBridge;
    readonly files?: Pick<FilesBridge, "resolve">;
    readonly preferences?: Pick<PreferencesBridge, "save">;
    readonly statusBar?: HTMLElement;
    readonly element: HTMLElement;
  },
  context: {
    readonly translator: Translator;
    readonly tabs: { focusedSessionId(): TerminalSessionId | undefined };
    readonly directories: Pick<DirectoryTracker, "subscribe">;
    readonly isBlocked: () => boolean;
    readonly monitorSettings?: MonitorSettingsSource | undefined;
  },
  notify: (message: string) => void,
):
  | {
      readonly panel: WorkspacePanelDefinition;
      connect(sidebar: Pick<WorkspaceSidebar, "show" | "toggle">): void;
      dispose(): void;
    }
  | undefined {
  const bridge = workspace.monitor;
  if (!bridge) return undefined;
  const document = workspace.element.ownerDocument;
  const settings = context.monitorSettings;
  let directory: string | undefined;
  let directoryRequest = 0;
  const sampler = createMonitorSampler({
    document,
    sample: (request) => bridge.sample(request),
    focusedSessionId: () => context.tabs.focusedSessionId(),
    directory: () => directory,
    interval: settings?.current().interval ?? DEFAULT_MONITOR_SETTINGS.interval,
  });
  // A local pane's OSC 7 folder names the disk to show; an SSH pane's
  // remote folder does not resolve locally and is left out.
  const removeDirectories = context.directories.subscribe((uri) => {
    const request = ++directoryRequest;
    directory = undefined;
    sampler.refresh();
    if (!uri || !workspace.files) return;
    void workspace.files
      .resolve(uri)
      .catch(() => null)
      .then((resolved) => {
        if (request !== directoryRequest || !resolved) return;
        directory = resolved;
        sampler.refresh();
      });
  });
  const preferences = workspace.preferences;
  const save = preferences
    ? (patch: PreferencesPatch) =>
        void preferences
          .save(patch)
          .then((result) => {
            if (!result.ok) notify(result.error);
          })
          .catch((cause: unknown) => notify(String(cause)))
    : undefined;
  const statusBarVisible = () => settings?.current().statusBar ?? false;
  let statusBar: StatusBar | undefined;
  const removers: (() => void)[] = [];
  const apply = (next: MonitorSettings) => {
    sampler.setInterval(next.interval);
    statusBar?.apply({ visible: next.statusBar, items: next.statusItems });
  };

  return {
    panel: {
      id: "monitor",
      label: "sidebar.monitor",
      create: () =>
        createMonitorPanel(document, {
          translator: context.translator,
          sampler,
          statusBarVisible,
          ...(save
            ? {
                setStatusBar: (visible: boolean) =>
                  save({ monitorStatusBar: visible }),
              }
            : {}),
        }),
    },
    connect(sidebar) {
      const openMonitor = () => {
        if (!context.isBlocked()) sidebar.show("monitor");
      };
      if (workspace.statusBar)
        statusBar = createStatusBar(workspace.statusBar, {
          translator: context.translator,
          sampler,
          openMonitor,
          ...(save ? { save } : {}),
        });
      if (settings) {
        apply(settings.current());
        removers.push(settings.subscribe(apply));
      }
      removers.push(
        bridge.onToggle(() => {
          if (!context.isBlocked()) sidebar.toggle("monitor");
        }),
      );
    },
    dispose() {
      for (const remove of removers.splice(0)) remove();
      removeDirectories();
      statusBar?.dispose();
      sampler.dispose();
    },
  };
}
