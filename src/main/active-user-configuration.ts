import { interfaceLocale, useInterfaceLanguage } from "./main-translator";
import {
  DEFAULT_MONITOR_SETTINGS,
  type MonitorSettings,
} from "../shared/system-monitor";
import type { TerminalRendererConfiguration } from "../shared/user-configuration";
import type { TerminalIpcRouter } from "./terminal-ipc-controller";
import type { LoadedUserConfiguration } from "./user-configuration";
import type { ActiveUserConfiguration } from "./user-configuration-reloader";
import type {
  NativeTerminalWindow,
  TerminalApplication,
} from "./terminal-application";
import {
  applyTerminalWindowConfiguration,
  type ConfigurableTerminalWindow,
} from "./terminal-window";

export function applyActiveUserConfiguration<
  Window extends NativeTerminalWindow & ConfigurableTerminalWindow,
>(
  state: ActiveUserConfiguration,
  committed: boolean,
  router: Pick<TerminalIpcRouter, "applyConfiguration">,
  windows: readonly Window[],
  application: TerminalApplication<Window> | undefined,
  options: {
    readonly rebuildMenu: () => void;
    readonly nativeTitleInset: 0 | 30;
    readonly platform: string;
    readonly applyBackgroundEffects?: (
      configuration: LoadedUserConfiguration,
    ) => void;
  },
): void {
  const rendererConfiguration = terminalRendererConfiguration(
    state,
    options.nativeTitleInset,
  );
  if (committed) options.applyBackgroundEffects?.(state.configuration);
  router.applyConfiguration(rendererConfiguration);
  if (!committed) return;
  applyTerminalWindowConfiguration(
    windows,
    state.configuration,
    options.platform,
  );
  application?.applyConfiguration({
    confirmClose: state.configuration.confirmClose,
    alwaysOnTopDefault: state.configuration.alwaysOnTop,
  });
  useInterfaceLanguage(state.configuration.language);
  options.rebuildMenu();
}

// Default monitor settings are left out of the renderer configuration, so
// windows (and their tests) only see the section once the user changes it.
function isDefaultMonitorSettings(settings: MonitorSettings): boolean {
  return (
    settings.statusBar === DEFAULT_MONITOR_SETTINGS.statusBar &&
    settings.interval === DEFAULT_MONITOR_SETTINGS.interval &&
    settings.statusItems.join() === DEFAULT_MONITOR_SETTINGS.statusItems.join()
  );
}

export function terminalRendererConfiguration(
  active: ActiveUserConfiguration,
  nativeTitleInset: 0 | 30,
): TerminalRendererConfiguration {
  const configuration: LoadedUserConfiguration = active.configuration;
  return Object.freeze({
    language: interfaceLocale(configuration.language),
    ...(configuration.fontFamily
      ? { fontFamily: configuration.fontFamily }
      : {}),
    fontSize: configuration.fontSize,
    fontLineHeight: configuration.fontLineHeight,
    fontLigatures: configuration.fontLigatures,
    terminalPadding: configuration.terminalPadding,
    scrollbackLines: configuration.scrollbackLines,
    optionKeyMode: configuration.optionKeyMode,
    nativeTitleInset: configuration.showTitleBar ? nativeTitleInset : 0,
    showTabBar: configuration.showTabBar,
    ...(configuration.cornerRadius > 0
      ? { cornerRadius: configuration.cornerRadius }
      : {}),
    ...(configuration.autoHideTitleBar ? { autoHideTitleBar: true } : {}),
    ...(configuration.filePreview ? {} : { filePreview: false as const }),
    ...(isDefaultMonitorSettings(configuration.monitor)
      ? {}
      : { monitor: configuration.monitor }),
    transparency: configuration.transparency,
    terminalTheme: active.configuration.terminalTheme,
    userFileErrors: active.userFileErrors,
  });
}
