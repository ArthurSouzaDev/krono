import { CaretLeft, Clock, FolderSimple } from "@phosphor-icons/react";
import { motion } from "motion/react";
import {
  agentFullLabel,
  agentShortLabel,
  formatDuration,
  formatTokens,
  formatUsd,
  shortModelName,
} from "../lib/format";
import type { ProjectStats } from "../types";

interface ProjectDetailProps {
  project: ProjectStats;
  onBack: () => void;
}

export function ProjectDetail({ project, onBack }: ProjectDetailProps) {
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
      <div className="flex items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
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
      <div className="border-b border-white/[0.08] px-4 py-3">
        <div className="flex items-center gap-2">
          <FolderSimple
            size={16}
            weight="regular"
            className="shrink-0 text-[#F59E0B]"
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
      <div className="grid grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08] bg-[#121418]/60">
        <div className="px-3.5 py-3">
          <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Tokens
          </span>
          <span className="mt-0.5 block font-mono text-[15px] font-semibold tabular-nums text-[#F2F4F7]">
            {formatTokens(tokens.total)}
          </span>
        </div>
        <div className="px-3.5 py-3">
          <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Custo Est.
          </span>
          <span className="mt-0.5 block font-mono text-[15px] font-semibold tabular-nums text-[#F59E0B]">
            {formatUsd(project.estimatedCostUsd)}
          </span>
        </div>
        <div className="px-3.5 py-3">
          <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
            Tempo
          </span>
          <span className="mt-0.5 block font-mono text-[15px] font-semibold tabular-nums text-[#F2F4F7]">
            {formatDuration(project.activeSeconds)}
          </span>
        </div>
      </div>

      {/* Token composition */}
      <div className="border-b border-white/[0.08] px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#8A93A2]">
            Composição de tokens
          </span>
          <span className="flex items-center gap-1 font-mono text-[11px] tabular-nums text-[#5B6372]">
            <Clock size={12} />
            {project.sessions} {project.sessions === 1 ? "sessão" : "sessões"}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono text-[11px] tabular-nums">
          <div className="flex items-center justify-between">
            <span className="text-[#5B6372]">Input</span>
            <span className="text-[#F2F4F7]">{formatTokens(tokens.input)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5B6372]">Output</span>
            <span className="text-[#F2F4F7]">
              {formatTokens(tokens.output)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5B6372]">Cache read</span>
            <span className="text-[#8A93A2]">
              {formatTokens(tokens.cacheRead)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#5B6372]">Cache write</span>
            <span className="text-[#8A93A2]">
              {formatTokens(tokens.cacheWrite)}
            </span>
          </div>
        </div>
      </div>

      {/* Models used */}
      <div className="flex-1 overflow-y-auto krono-scroll px-4 py-3">
        <span className="mb-2 block text-[11px] font-medium text-[#8A93A2]">
          Modelos utilizados
        </span>

        {project.models.length === 0 ? (
          <p className="py-4 text-center text-[12px] text-[#5B6372]">
            Rastreamento por janela ativa (sem contagem de tokens).
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {project.models.map((m) => (
              <div
                key={`${m.agent}-${m.model}`}
                className="flex items-center justify-between py-2"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-mono text-[11.5px] font-medium text-[#F2F4F7]">
                      {shortModelName(m.model)}
                    </span>
                    <span className="rounded-[4px] border border-white/[0.08] px-1 py-0.2 font-mono text-[9px] text-[#5B6372]">
                      {agentShortLabel(m.agent)}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] tabular-nums text-[#5B6372]">
                    {m.calls} {m.calls === 1 ? "chamada" : "chamadas"}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="block text-[11.5px] font-medium text-[#F2F4F7]">
                    {formatTokens(m.tokens.total)}
                  </span>
                  <span className="block text-[10px] text-[#F59E0B]">
                    {formatUsd(m.estimatedCostUsd)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </motion.div>
  );
}
