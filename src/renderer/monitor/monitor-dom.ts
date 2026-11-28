import type { MessageKey } from "../../shared/i18n";
import type { MonitorFailure } from "../../shared/system-monitor";

const SVG = "http://www.w3.org/2000/svg";

export const FAILURE_MESSAGES: Readonly<Record<MonitorFailure, MessageKey>> = {
  "no-shared-connection": "monitor.noSharedConnection",
  "not-connected": "monitor.notConnected",
  failed: "monitor.failed",
};

// Usage levels are told by text as well as color (the percentage is always
// printed next to them), so color is never the only signal.
export function usageLevel(percent: number): "ok" | "warn" | "high" {
  if (percent >= 90) return "high";
  if (percent >= 70) return "warn";
  return "ok";
}

export const percentText = (value: number): string => `${Math.round(value)}%`;

export function element<K extends keyof HTMLElementTagNameMap>(
  document: Document,
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function button(
  document: Document,
  className: string,
  text: string,
  onClick: () => void,
): HTMLButtonElement {
  const node = element(document, "button", className, text);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

// A bar with its value exposed to assistive technology.
export function meter(
  document: Document,
  percent: number,
  label: string,
): HTMLElement {
  const bar = element(document, "div", "monitor-meter");
  bar.setAttribute("role", "meter");
  bar.setAttribute("aria-valuemin", "0");
  bar.setAttribute("aria-valuemax", "100");
  bar.setAttribute("aria-valuenow", String(Math.round(percent)));
  bar.setAttribute("aria-label", label);
  bar.dataset.level = usageLevel(percent);
  const fill = element(document, "div", "monitor-meter-fill");
  fill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
  bar.append(fill);
  return bar;
}

// A small line graph of the last values (0 to max), drawn as SVG nodes
// rather than parsed markup.
export function sparkline(
  document: Document,
  values: readonly number[],
  options: { readonly max?: number; readonly label: string },
): SVGSVGElement {
  const width = 120;
  const height = 28;
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", "monitor-sparkline");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", options.label);
  if (values.length < 2) return svg;
  const max = Math.max(options.max ?? 0, ...values, 1);
  const step = width / (values.length - 1);
  const points = values.map(
    (value, index) =>
      `${(index * step).toFixed(1)},${(height - (value / max) * (height - 2) - 1).toFixed(1)}`,
  );
  const end = ((values.length - 1) * step).toFixed(1);
  const area = document.createElementNS(SVG, "polygon");
  area.setAttribute("class", "monitor-sparkline-area");
  area.setAttribute(
    "points",
    `0,${height} ${points.join(" ")} ${end},${height}`,
  );
  const line = document.createElementNS(SVG, "polyline");
  line.setAttribute("class", "monitor-sparkline-line");
  line.setAttribute("points", points.join(" "));
  svg.append(area, line);
  return svg;
}
