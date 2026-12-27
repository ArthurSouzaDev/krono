import { invoke } from "@tauri-apps/api/core";
import type {
  AppSettings,
  MonitorInfo,
  PeriodKey,
  ToolConnectionStatus,
  UsageSnapshot,
  WindowPosition,
} from "../types";

export const DEFAULT_SETTINGS: AppSettings = {
  accentColor: "#F59E0B",
  opacity: 0.96,
  currency: "USD",
  brlRate: 5.8,
  refreshIntervalSecs: 5,
  windowPosition: "floating",
  cornerStyle: "rounded",
  transparentMode: false,
  targetMonitor: null,
  tools: [
    { agent: "claude_code", enabled: true, customPath: null },
    { agent: "antigravity", enabled: true, customPath: null },
    { agent: "claude_desktop", enabled: true, customPath: null },
    { agent: "codex_cli", enabled: true, customPath: null },
    { agent: "gemini_cli", enabled: true, customPath: null },
    { agent: "cursor", enabled: true, customPath: null },
  ],
};

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function fetchUsageSnapshot(
  period: PeriodKey
): Promise<UsageSnapshot> {
  if (!isTauriRuntime()) {
    return {
      period,
      generatedAt: new Date().toISOString(),
      totals: {
        tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
        estimatedCostUsd: 0,
        activeSeconds: 0,
        sessions: 0,
        projectCount: 0,
      },
      agents: [],
      projects: [],
      sessions: [],
      activeWindowAgent: null,
    };
  }

  return invoke<UsageSnapshot>("get_usage_snapshot", { period });
}

export async function fetchSettings(): Promise<AppSettings> {
  if (!isTauriRuntime()) return DEFAULT_SETTINGS;
  return invoke<AppSettings>("get_settings");
}

export async function persistSettings(
  newSettings: AppSettings
): Promise<AppSettings> {
  if (!isTauriRuntime()) return newSettings;
  return invoke<AppSettings>("save_settings", { newSettings });
}

export async function fetchToolConnections(): Promise<ToolConnectionStatus[]> {
  if (!isTauriRuntime()) return [];
  return invoke<ToolConnectionStatus[]>("get_tool_connections");
}

export async function fetchMonitors(): Promise<MonitorInfo[]> {
  if (!isTauriRuntime()) return [];
  return invoke<MonitorInfo[]>("list_monitors");
}

export async function setAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_always_on_top", { alwaysOnTop });
}

export async function setWindowPosition(
  position: WindowPosition
): Promise<AppSettings | null> {
  if (!isTauriRuntime()) return null;
  return invoke<AppSettings>("set_window_position", { position });
}

export async function setCompactMode(compact: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_compact_mode", { compact });
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("hide_to_tray");
}
