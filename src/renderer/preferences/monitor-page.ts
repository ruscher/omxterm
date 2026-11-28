import type { MessageKey } from "../../shared/i18n";
import {
  MAX_MONITOR_INTERVAL,
  MIN_MONITOR_INTERVAL,
  MONITOR_STATUS_ITEMS,
} from "../../shared/system-monitor";
import { checkbox } from "../ui/form";
import {
  heading,
  hint,
  numberField,
  page,
  toggle,
  type PreferencesContext,
} from "./preferences-pages";

// The System Monitor: status bar, refresh interval and indicators.
export function monitorPage(context: PreferencesContext): HTMLElement {
  const items = context.document.createElement("div");
  items.className = "preferences-monitor-items";
  items.setAttribute("role", "group");
  items.setAttribute("aria-label", context.t("prefs.monitorItems"));
  const controls = MONITOR_STATUS_ITEMS.map((item) => {
    const control = checkbox(
      context.document,
      context.t(`monitor.item.${item}` as MessageKey),
      context.snapshot().values.monitorStatusItems.includes(item),
    );
    control.input.addEventListener("change", () =>
      context.save({
        monitorStatusItems: MONITOR_STATUS_ITEMS.filter(
          (candidate, index) => controls[index]!.input.checked,
        ),
      }),
    );
    items.append(control.element);
    return control;
  });
  context.onSync((values) => {
    MONITOR_STATUS_ITEMS.forEach((item, index) => {
      controls[index]!.input.checked = values.monitorStatusItems.includes(item);
    });
  });
  return page(
    context,
    toggle(context, "monitorStatusBar", "prefs.monitorStatusBar"),
    hint(context, "prefs.monitorStatusBarHint"),
    numberField(
      context,
      "prefs.monitorInterval",
      (values) => values.monitorInterval,
      (value) => ({ monitorInterval: value }),
      { min: MIN_MONITOR_INTERVAL, max: MAX_MONITOR_INTERVAL, step: 1 },
      "prefs.monitorIntervalHint",
    ),
    heading(context, "prefs.monitorItems"),
    items,
  );
}
