import { invoke } from "@tauri-apps/api/core";
import type { PeriodKey, UsageSnapshot } from "../types";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function fetchUsageSnapshot(period: PeriodKey): Promise<UsageSnapshot> {
  if (!isTauriRuntime()) {
    // Graceful empty snapshot when previewing in a plain browser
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
      agents: [
        {
          agent: "claude_code",
          label: "Claude Code",
          trackingMode: "logs",
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
          estimatedCostUsd: 0,
          activeSeconds: 0,
          sessions: 0,
          isLive: false,
        },
        {
          agent: "antigravity",
          label: "Antigravity",
          trackingMode: "logs",
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
          estimatedCostUsd: 0,
          activeSeconds: 0,
          sessions: 0,
          isLive: false,
        },
        {
          agent: "claude_desktop",
          label: "Claude Desktop",
          trackingMode: "window",
          tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
          estimatedCostUsd: 0,
          activeSeconds: 0,
          sessions: 0,
          isLive: false,
        },
      ],
      projects: [],
      activeWindowAgent: null,
    };
  }

  return invoke<UsageSnapshot>("get_usage_snapshot", { period });
}

export async function setAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_always_on_top", { alwaysOnTop });
}

export async function setCompactMode(compact: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_compact_mode", { compact });
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("hide_to_tray");
}
