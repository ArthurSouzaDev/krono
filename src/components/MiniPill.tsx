import { ArrowsOutSimple, PushPin, Timer } from "@phosphor-icons/react";
import { formatCost, formatDuration, formatTokens } from "../lib/format";
import type { AppSettings, UsageSnapshot } from "../types";

interface MiniPillProps {
  snapshot: UsageSnapshot | null;
  settings: AppSettings;
  pinned: boolean;
  onTogglePin: () => void;
  onExpand: () => void;
}

export function MiniPill({
  snapshot,
  settings,
  pinned,
  onTogglePin,
  onExpand,
}: MiniPillProps) {
  const isLive = Boolean(snapshot?.activeWindowAgent);
  const tokens = snapshot ? formatTokens(snapshot.totals.tokens.total) : "--";
  const cost = snapshot
    ? formatCost(
        snapshot.totals.estimatedCostUsd,
        settings.currency,
        settings.brlRate
      )
    : "--";
  const time = snapshot ? formatDuration(snapshot.totals.activeSeconds) : "--";

  return (
    <div
      data-tauri-drag-region
      style={{
        backgroundColor: `rgba(11, 12, 14, ${settings.opacity})`,
      }}
      className="flex h-full w-full items-center justify-between rounded-[10px] border border-white/[0.11] px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
    >
      <div
        data-tauri-drag-region
        className="flex items-center gap-2 border-r border-white/[0.08] pr-2"
      >
        <span className="relative flex h-2 w-2 items-center justify-center">
          {isLive && (
            <span
              className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
              style={{ backgroundColor: "var(--accent)" }}
            />
          )}
          <span
            className="relative inline-flex h-2 w-2 rounded-full"
            style={{
              backgroundColor: isLive ? "var(--accent)" : "#5B6372",
            }}
          />
        </span>
        <span
          data-tauri-drag-region
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[#F2F4F7]"
        >
          KRONO
        </span>
      </div>

      <div
        data-tauri-drag-region
        className="flex flex-1 items-center justify-evenly gap-2 px-2 font-mono text-[12px] tabular-nums"
      >
        <span data-tauri-drag-region className="font-medium text-[#F2F4F7]">
          {tokens}
        </span>
        <span className="text-white/15">/</span>
        <span
          data-tauri-drag-region
          className="font-medium"
          style={{ color: "var(--accent)" }}
        >
          {cost}
        </span>
        <span className="text-white/15">/</span>
        <span
          data-tauri-drag-region
          className="flex items-center gap-1 text-[#8A93A2]"
        >
          <Timer size={12} weight="regular" className="text-[#5B6372]" />
          {time}
        </span>
      </div>

      <div className="flex items-center gap-1 border-l border-white/[0.08] pl-1.5">
        <button
          type="button"
          onClick={onTogglePin}
          title={pinned ? "Desafixar do topo" : "Fixar sempre no topo"}
          className="flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors active:scale-[0.96]"
          style={
            pinned
              ? {
                  backgroundColor:
                    "color-mix(in srgb, var(--accent) 16%, transparent)",
                  color: "var(--accent)",
                }
              : { color: "#8A93A2" }
          }
        >
          <PushPin size={14} weight={pinned ? "fill" : "regular"} />
        </button>
        <button
          type="button"
          onClick={onExpand}
          title="Expandir HUD"
          className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.96]"
        >
          <ArrowsOutSimple size={14} weight="regular" />
        </button>
      </div>
    </div>
  );
}
