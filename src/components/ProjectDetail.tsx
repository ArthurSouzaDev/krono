import {
  CaretLeft,
  CaretRight,
  Clock,
  FolderSimple,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import {
  agentFullLabel,
  agentShortLabel,
  formatCost,
  formatDuration,
  formatSessionTimestamp,
  formatTokens,
  shortModelName,
} from "../lib/format";
import type { CurrencyCode, ProjectStats, SessionSummary } from "../types";
import { AgentIcon } from "./AgentIcon";

interface ProjectDetailProps {
  project: ProjectStats;
  projectSessions: SessionSummary[];
  currency: CurrencyCode;
  brlRate: number;
  onSelectSession: (sessionId: string) => void;
  onBack: () => void;
}

export function ProjectDetail({
  project,
  projectSessions,
  currency,
  brlRate,
  onSelectSession,
  onBack,
}: ProjectDetailProps) {
  const { tokens } = project;

  return (
    <motion.div
      key="project-detail"
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 14 }}
      transition={{ type: "spring", stiffness: 360, damping: 32 }}
      className="flex flex-1 flex-col overflow-hidden"
    >
      {/* Back header */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-medium text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.97]"
        >
          <CaretLeft size={14} weight="bold" />
          <span>Projetos</span>
        </button>
        <div className="flex items-center gap-1">
          {project.agents.map((a) => (
            <span
              key={a}
              title={agentFullLabel(a)}
              className="rounded-[4px] border border-white/[0.1] bg-[#121418] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#8A93A2]"
            >
              {agentShortLabel(a)}
            </span>
          ))}
        </div>
      </div>

      {/* Project Identity */}
      <div className="shrink-0 border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-2">
          <FolderSimple
            size={16}
            weight="regular"
            style={{ color: "var(--accent)" }}
            className="shrink-0"
          />
          <h2 className="truncate text-[15px] font-semibold tracking-tight text-[#F2F4F7]">
            {project.name}
          </h2>
        </div>
        {project.path && (
          <p
            title={project.path}
            className="mt-1 truncate font-mono text-[10px] text-[#5B6372]"
          >
            {project.path}
          </p>
        )}
      </div>

      {/* Primary KPIs */}
      <div className="grid shrink-0 grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] bg-[#121418]/60">
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Tokens
          </span>
          <span className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums text-[#F2F4F7]">
            {formatTokens(tokens.total)}
          </span>
        </div>
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Custo Est.
          </span>
          <span
            className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums"
            style={{ color: "var(--accent)" }}
          >
            {formatCost(project.estimatedCostUsd, currency, brlRate)}
          </span>
        </div>
        <div className="px-3.5 py-2.5">
          <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Tempo
          </span>
          <span className="mt-0.5 block font-mono text-[14.5px] font-semibold tabular-nums text-[#F2F4F7]">
            {formatDuration(project.activeSeconds)}
          </span>
        </div>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto krono-scroll divide-y divide-white/[0.08]">
        {/* Per-agent spend breakdown */}
        <div className="px-4 py-3 space-y-2">
          <span className="block text-[11px] font-medium text-[#8A93A2]">
            Gasto por agente no projeto
          </span>
          {project.agentBreakdown.map((ag) => (
            <div key={ag.agent} className="space-y-1">
              <div className="flex items-center justify-between text-[11.5px]">
                <div className="flex items-center gap-1.5">
                  <span style={{ color: "var(--accent)" }}>
                    <AgentIcon agent={ag.agent} size={13} />
                  </span>
                  <span className="font-medium text-[#F2F4F7]">{ag.label}</span>
                  <span className="font-mono text-[10px] text-[#5B6372]">
                    {ag.sharePct.toFixed(0)}%
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                  <span className="text-[#F2F4F7]">
                    {ag.trackingMode === "logs"
                      ? formatTokens(ag.tokens.total)
                      : "janela"}
                  </span>
                  <span style={{ color: "var(--accent)" }}>
                    {ag.trackingMode === "logs"
                      ? formatCost(ag.estimatedCostUsd, currency, brlRate)
                      : formatDuration(ag.activeSeconds)}
                  </span>
                </div>
              </div>
              <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(4, Math.round(ag.sharePct))}%`,
                    backgroundColor: "var(--accent)",
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Clickable sessions in this project */}
        {projectSessions.length > 0 && (
          <div className="px-4 py-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#8A93A2]">
                Sessões ({projectSessions.length})
              </span>
              <span className="font-mono text-[10px] text-[#5B6372]">
                clique para detalhar
              </span>
            </div>
            <div className="divide-y divide-white/[0.06]">
              {projectSessions.slice(0, 12).map((sess) => (
                <button
                  key={sess.id}
                  type="button"
                  onClick={() => onSelectSession(sess.id)}
                  className="group flex w-full items-center justify-between py-2 text-left transition-colors hover:bg-white/[0.03]"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5 font-mono text-[11px] text-[#F2F4F7]">
                      <Clock size={11} className="text-[#5B6372]" />
                      <span>
                        {formatSessionTimestamp(
                          sess.lastActive ?? sess.startedAt
                        )}
                      </span>
                      <div className="flex items-center gap-1">
                        {sess.agents.map((a) => (
                          <span
                            key={a.agent}
                            className="rounded-[4px] border border-white/[0.08] bg-[#121418] px-1 text-[9px] text-[#8A93A2]"
                          >
                            {agentShortLabel(a.agent)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <span className="font-mono text-[10px] tabular-nums text-[#5B6372]">
                      {formatDuration(sess.activeSeconds)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                    <div className="text-right">
                      <span className="block text-[#F2F4F7]">
                        {sess.tokens.total > 0
                          ? formatTokens(sess.tokens.total)
                          : "--"}
                      </span>
                      <span
                        className="block text-[10px]"
                        style={{ color: "var(--accent)" }}
                      >
                        {sess.tokens.total > 0
                          ? formatCost(sess.estimatedCostUsd, currency, brlRate)
                          : "tempo"}
                      </span>
                    </div>
                    <CaretRight
                      size={12}
                      weight="bold"
                      className="text-[#5B6372] group-hover:text-[#F2F4F7]"
                    />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Models used */}
        <div className="px-4 py-3">
          <span className="mb-1.5 block text-[11px] font-medium text-[#8A93A2]">
            Modelos utilizados
          </span>
          {project.models.length === 0 ? (
            <p className="py-2 text-[11.5px] text-[#5B6372]">
              Rastreamento por janela ativa (sem contagem de tokens).
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {project.models.map((m) => (
                <div
                  key={`${m.agent}-${m.model}`}
                  className="flex items-center justify-between py-1.5"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-mono text-[11px] font-medium text-[#F2F4F7]">
                        {shortModelName(m.model)}
                      </span>
                      <span className="rounded-[4px] border border-white/[0.08] px-1 font-mono text-[9px] text-[#5B6372]">
                        {agentShortLabel(m.agent)}
                      </span>
                    </div>
                    <span className="font-mono text-[9.5px] tabular-nums text-[#5B6372]">
                      {m.calls} {m.calls === 1 ? "chamada" : "chamadas"}
                    </span>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="block text-[11px] font-medium text-[#F2F4F7]">
                      {formatTokens(m.tokens.total)}
                    </span>
                    <span
                      className="block text-[10px]"
                      style={{ color: "var(--accent)" }}
                    >
                      {formatCost(m.estimatedCostUsd, currency, brlRate)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}
