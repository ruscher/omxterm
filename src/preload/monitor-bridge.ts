import type { IpcRenderer } from "electron";
import {
  isMonitorRequest,
  isMonitorResult,
  systemMonitorIpc,
} from "../shared/system-monitor";
import type { MonitorBridge } from "../shared/terminal-bridge";

// The System Monitor's access to main: one sampling request, checked on the
// way out and on the way back, and main's request to toggle the panel.
export function createMonitorBridge(ipc: IpcRenderer): MonitorBridge {
  return {
    async sample(request) {
      if (!isMonitorRequest(request))
        throw new TypeError("Invalid monitor request");
      const result: unknown = await ipc.invoke(systemMonitorIpc.sample, {
        ...(request.sessionId === undefined
          ? {}
          : { sessionId: request.sessionId }),
        ...(request.directory === undefined
          ? {}
          : { directory: request.directory }),
        detail: request.detail,
      });
      if (!isMonitorResult(result))
        throw new TypeError("Invalid monitor response");
      return result;
    },
    onToggle(listener) {
      const handler = () => listener();
      ipc.on(systemMonitorIpc.toggle, handler);
      return () => ipc.removeListener(systemMonitorIpc.toggle, handler);
    },
  };
}
