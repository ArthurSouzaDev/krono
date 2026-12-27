import { CaretLeft, Clock, FolderSimple } from "@phosphor-icons/react";
import { motion } from "motion/react";
import {
  formatCost,
  formatDuration,
  formatSessionTimestamp,
  formatTokens,
  shortModelName,
} from "../lib/format";
import type { CurrencyCode, SessionSummary } from "../types";
import { AgentIcon } from "./AgentIcon";

interface SessionDetailProps {
  session: SessionSummary;
  currency: CurrencyCode;
  brlRate: number;
  backLabel: string;
  onBack: () => void;
}

export function SessionDetail({
  session,
  currency,
  brlRate,
  backLabel,
  onBack,
}: SessionDetailProps) {
  return (
    <motion.div
      key="session-detail"
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 14 }}
      transition={{ type: "spring", stiffness: 360, damping: 32 }}
      className="flex flex-1 flex-col overflow-hidden"
    >
      {/* Back bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-medium text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.97]"
        >
          <CaretLeft size={14} weight="bold" />
          <span>{backLabel}</span>
        </button>
        <span className="flex items-center gap-1 font-mono text-[10.5px] tabular-nums text-[#8A93A2]">
          <Clock size={12} />
          {formatSessionTimestamp(session.lastActive ?? session.startedAt)}
        </span>
      </div>

      {/* Session identity */}
      <div className="shrink-0 border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-2">
          <FolderSimple
            size={15}
            weight="regular"
            style={{ color: "var(--accent)" }}
            className="shrink-0"
          />
          <h2 className="truncate text-[14.5px] font-semibold tracking-tight text-[#F2F4F7]">
            {session.projectName}
          </h2>
        </div>
        <p className="mt-0.5 font-mono text-[10px] text-[#5B6372]">
          {session.agents.length}{" "}
          {session.agents.length === 1
            ? "agente ativo nesta sessão"
            : "agentes ativos nesta sessão"}
        </p>
      </div>

      {/* Session Totals */}
      <div className="grid shrink-0 grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] bg-[#121418]/60">
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Tokens
          </span>
          <span className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums text-[#F2F4F7]">
            {session.tokens.total > 0 ? formatTokens(session.tokens.total) : "--"}
          </span>
        </div>
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Gasto Est.
          </span>
          <span
            className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums"
            style={{ color: "var(--accent)" }}
          >
            {session.tokens.total > 0
              ? formatCost(session.estimatedCostUsd, currency, brlRate)
              : "--"}
          </span>
        </div>
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Duração
          </span>
          <span className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums text-[#F2F4F7]">
            {formatDuration(session.activeSeconds)}
          </span>
        </div>
      </div>

      {/* Per-agent spending breakdown */}
      <div className="flex-1 overflow-y-auto krono-scroll px-4 py-3 space-y-3">
        <span className="block text-[11px] font-medium text-[#8A93A2]">
          Gasto por agente nesta sessão
        </span>

        {session.agents.map((ag) => (
          <div
            key={ag.agent}
            className="rounded-[6px] border border-white/[0.08] bg-[#121418]/75 p-3 space-y-2.5"
          >
            {/* Agent header + share */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span style={{ color: "var(--accent)" }}>
                  <AgentIcon agent={ag.agent} size={15} />
                </span>
                <span className="text-[12.5px] font-semibold text-[#F2F4F7]">
                  {ag.label}
                </span>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[#8A93A2]">
                {ag.sharePct.toFixed(0)}%
              </span>
            </div>

            {/* Proportional bar */}
            <div className="h-[3px] w-full overflow-hidden rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, Math.round(ag.sharePct))}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>

            {/* Agent metrics row */}
            <div className="grid grid-cols-3 gap-2 font-mono text-[11px] tabular-nums">
              <div>
                <span className="block text-[9.5px] text-[#5B6372]">Tokens</span>
                <span className="text-[#F2F4F7]">
                  {ag.trackingMode === "logs"
                    ? formatTokens(ag.tokens.total)
                    : "janela"}
                </span>
              </div>
              <div>
                <span className="block text-[9.5px] text-[#5B6372]">Gasto</span>
                <span style={{ color: "var(--accent)" }}>
                  {ag.trackingMode === "logs"
                    ? formatCost(ag.estimatedCostUsd, currency, brlRate)
                    : "--"}
                </span>
              </div>
              <div className="text-right">
                <span className="block text-[9.5px] text-[#5B6372]">Tempo</span>
                <span className="text-[#F2F4F7]">
                  {formatDuration(ag.activeSeconds)}
                </span>
              </div>
            </div>

            {/* Token split if log-tracked */}
            {ag.trackingMode === "logs" && ag.tokens.total > 0 && (
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-white/[0.06] pt-2 font-mono text-[10px] tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#5B6372]">Input</span>
                  <span className="text-[#8A93A2]">
                    {formatTokens(ag.tokens.input)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6372]">Output</span>
                  <span className="text-[#8A93A2]">
                    {formatTokens(ag.tokens.output)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6372]">Cache read</span>
                  <span className="text-[#8A93A2]">
                    {formatTokens(ag.tokens.cacheRead)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5B6372]">Cache write</span>
                  <span className="text-[#8A93A2]">
                    {formatTokens(ag.tokens.cacheWrite)}
                  </span>
                </div>
              </div>
            )}

            {/* Models inside this agent */}
            {ag.models.length > 0 && (
              <div className="border-t border-white/[0.06] pt-2 space-y-1">
                {ag.models.map((m) => (
                  <div
                    key={m.model}
                    className="flex items-center justify-between font-mono text-[10.5px] tabular-nums"
                  >
                    <span className="truncate pr-2 text-[#8A93A2]">
                      {shortModelName(m.model)}{" "}
                      <span className="text-[#5B6372]">({m.calls}×)</span>
                    </span>
                    <span className="shrink-0 text-[#F2F4F7]">
                      {formatTokens(m.tokens.total)} ·{" "}
                      <span style={{ color: "var(--accent)" }}>
                        {formatCost(m.estimatedCostUsd, currency, brlRate)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </motion.div>
  );
}
