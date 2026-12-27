import {
  ArrowsOutSimple,
  PushPin,
  Timer,
} from "@phosphor-icons/react";
import { formatDuration, formatTokens, formatUsd } from "../lib/format";
import type { UsageSnapshot } from "../types";

interface MiniPillProps {
  snapshot: UsageSnapshot | null;
  pinned: boolean;
  onTogglePin: () => void;
  onExpand: () => void;
}

export function MiniPill({
  snapshot,
  pinned,
  onTogglePin,
  onExpand,
}: MiniPillProps) {
  const isLive = Boolean(snapshot?.activeWindowAgent);
  const tokens = snapshot ? formatTokens(snapshot.totals.tokens.total) : "--";
  const cost = snapshot ? formatUsd(snapshot.totals.estimatedCostUsd) : "--";
  const time = snapshot ? formatDuration(snapshot.totals.activeSeconds) : "--";

  return (
    <div
      data-tauri-drag-region
      className="flex h-full w-full items-center justify-between rounded-[10px] border border-white/[0.11] bg-[#0B0C0E]/95 px-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]"
    >
      {/* Left: Brand mark + Live indicator */}
      <div
        data-tauri-drag-region
        className="flex items-center gap-2 pr-2 border-r border-white/[0.08]"
      >
        <span className="relative flex h-2 w-2 items-center justify-center">
          {isLive && (
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F59E0B] opacity-75" />
          )}
          <span
            className={`relative inline-flex h-2 w-2 rounded-full ${
              isLive ? "bg-[#F59E0B]" : "bg-[#5B6372]"
            }`}
          />
        </span>
        <span
          data-tauri-drag-region
          className="font-mono text-[11px] font-semibold tracking-[0.12em] text-[#F2F4F7]"
        >
          KRONO
        </span>
      </div>

      {/* Center: Compact live telemetry */}
      <div
        data-tauri-drag-region
        className="flex flex-1 items-center justify-evenly gap-2 px-2 font-mono text-[12px] tabular-nums"
      >
        <span data-tauri-drag-region className="text-[#F2F4F7] font-medium">
          {tokens}
        </span>
        <span className="text-white/15">/</span>
        <span data-tauri-drag-region className="text-[#F59E0B] font-medium">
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

      {/* Right: Pin & Expand */}
      <div className="flex items-center gap-1 pl-1.5 border-l border-white/[0.08]">
        <button
          type="button"
          onClick={onTogglePin}
          title={pinned ? "Desafixar do topo" : "Fixar sempre no topo"}
          className={`flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors active:scale-[0.96] ${
            pinned
              ? "bg-[#F59E0B]/15 text-[#F59E0B]"
              : "text-[#8A93A2] hover:bg-white/[0.06] hover:text-[#F2F4F7]"
          }`}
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
