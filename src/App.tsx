import {
  ArrowClockwise,
  ArrowsInSimple,
  CaretRight,
  Desktop,
  FolderSimple,
  Minus,
  PushPin,
  Sparkle,
  TerminalWindow,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MiniPill } from "./components/MiniPill";
import { ProjectDetail } from "./components/ProjectDetail";
import {
  agentFullLabel,
  agentShortLabel,
  formatDuration,
  formatTokens,
  formatUsd,
} from "./lib/format";
import {
  fetchUsageSnapshot,
  hideToTray,
  setAlwaysOnTop,
  setCompactMode,
} from "./lib/tauri";
import type {
  AgentKind,
  PeriodKey,
  ProjectStats,
  SortKey,
  UsageSnapshot,
} from "./types";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "today", label: "Hoje" },
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
  { key: "all", label: "Tudo" },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: "tokens", label: "Tokens" },
  { key: "cost", label: "Custo" },
  { key: "time", label: "Tempo" },
];

function AgentIcon({ agent }: { agent: AgentKind }) {
  switch (agent) {
    case "claude_code":
      return <TerminalWindow size={14} weight="regular" />;
    case "antigravity":
      return <Sparkle size={14} weight="regular" />;
    case "claude_desktop":
      return <Desktop size={14} weight="regular" />;
  }
}

export default function App() {
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [sortBy, setSortBy] = useState<SortKey>("tokens");
  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [compact, setCompact] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  const loadSnapshot = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const data = await fetchUsageSnapshot(period);
        setSnapshot(data);
      } catch (err) {
        console.error("Failed to fetch usage snapshot:", err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [period]
  );

  useEffect(() => {
    loadSnapshot(false);
    const id = window.setInterval(() => {
      loadSnapshot(true);
    }, 5000);
    return () => window.clearInterval(id);
  }, [loadSnapshot]);

  const handleTogglePin = async () => {
    const next = !pinned;
    setPinned(next);
    await setAlwaysOnTop(next);
  };

  const handleToggleCompact = async () => {
    const next = !compact;
    setCompact(next);
    await setCompactMode(next);
  };

  const handleHide = async () => {
    await hideToTray();
  };

  const sortedProjects = useMemo(() => {
    if (!snapshot) return [];
    const list = [...snapshot.projects];
    list.sort((a, b) => {
      if (sortBy === "cost") {
        return b.estimatedCostUsd - a.estimatedCostUsd;
      }
      if (sortBy === "time") {
        return b.activeSeconds - a.activeSeconds;
      }
      return b.tokens.total - a.tokens.total;
    });
    return list;
  }, [snapshot, sortBy]);

  const selectedProject: ProjectStats | null = useMemo(() => {
    if (!selectedProjectId || !snapshot) return null;
    return snapshot.projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [selectedProjectId, snapshot]);

  if (compact) {
    return (
      <MiniPill
        snapshot={snapshot}
        pinned={pinned}
        onTogglePin={handleTogglePin}
        onExpand={handleToggleCompact}
      />
    );
  }

  const totalTokens = snapshot?.totals.tokens.total ?? 0;
  const maxAgentTokens = Math.max(
    1,
    ...(snapshot?.agents.map((a) => a.tokens.total) ?? [1])
  );
  const liveAgent = snapshot?.activeWindowAgent ?? null;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-[10px] border border-white/[0.11] bg-[#0B0C0E]/96 text-[#F2F4F7] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]">
      {/* Draggable Titlebar */}
      <header
        data-tauri-drag-region
        className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5"
      >
        <div
          data-tauri-drag-region
          className="flex items-center gap-2.5"
        >
          <span className="relative flex h-2 w-2 items-center justify-center">
            {liveAgent && (
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#F59E0B] opacity-75" />
            )}
            <span
              className={`relative inline-flex h-2 w-2 rounded-full ${
                liveAgent ? "bg-[#F59E0B]" : "bg-[#5B6372]"
              }`}
            />
          </span>
          <span
            data-tauri-drag-region
            className="font-mono text-[12px] font-semibold tracking-[0.14em] text-[#F2F4F7]"
          >
            KRONO
          </span>
          {liveAgent && (
            <span
              data-tauri-drag-region
              className="rounded-[4px] bg-[#F59E0B]/12 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#F59E0B]"
            >
              {agentFullLabel(liveAgent)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => loadSnapshot(false)}
            title="Atualizar agora"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.95]"
          >
            <ArrowClockwise
              size={14}
              weight="regular"
              className={refreshing ? "animate-spin text-[#F59E0B]" : ""}
            />
          </button>
          <button
            type="button"
            onClick={handleTogglePin}
            title={pinned ? "Desafixar do topo" : "Fixar sempre no topo"}
            className={`flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors active:scale-[0.95] ${
              pinned
                ? "bg-[#F59E0B]/15 text-[#F59E0B]"
                : "text-[#8A93A2] hover:bg-white/[0.06] hover:text-[#F2F4F7]"
            }`}
          >
            <PushPin size={14} weight={pinned ? "fill" : "regular"} />
          </button>
          <button
            type="button"
            onClick={handleToggleCompact}
            title="Modo barra compacta"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.95]"
          >
            <ArrowsInSimple size={14} weight="regular" />
          </button>
          <button
            type="button"
            onClick={handleHide}
            title="Minimizar para bandeja"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.95]"
          >
            <Minus size={14} weight="bold" />
          </button>
        </div>
      </header>

      {/* Period Filter Strip */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#121418]/50 px-3.5 py-2">
        <div className="flex items-center gap-1">
          {PERIODS.map((p) => {
            const active = period === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setPeriod(p.key);
                  setSelectedProjectId(null);
                }}
                className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors active:scale-[0.97] ${
                  active
                    ? "bg-[#F59E0B] text-[#0B0C0E] font-semibold"
                    : "text-[#8A93A2] hover:bg-white/[0.06] hover:text-[#F2F4F7]"
                }`}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <span className="font-mono text-[10px] tabular-nums text-[#5B6372]">
          {snapshot ? `${snapshot.totals.sessions} sessões` : "lendo logs..."}
        </span>
      </div>

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        {selectedProject ? (
          <ProjectDetail
            project={selectedProject}
            onBack={() => setSelectedProjectId(null)}
          />
        ) : (
          <motion.main
            key="overview"
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className="flex flex-1 flex-col overflow-hidden"
          >
            {/* Hero Telemetry Strip */}
            <section className="grid shrink-0 grid-cols-3 divide-x divide-white/[0.08] border-b border-white/[0.08]">
              <div className="px-3.5 py-3.5">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Tokens
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-16 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span className="mt-0.5 block font-mono text-[18px] font-semibold tracking-tight tabular-nums text-[#F2F4F7]">
                    {formatTokens(totalTokens)}
                  </span>
                )}
              </div>

              <div className="px-3.5 py-3.5">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Custo Est.
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-14 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span className="mt-0.5 block font-mono text-[18px] font-semibold tracking-tight tabular-nums text-[#F59E0B]">
                    {formatUsd(snapshot?.totals.estimatedCostUsd ?? 0)}
                  </span>
                )}
              </div>

              <div className="px-3.5 py-3.5">
                <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Tempo Ativo
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-14 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span className="mt-0.5 block font-mono text-[18px] font-semibold tracking-tight tabular-nums text-[#F2F4F7]">
                    {formatDuration(snapshot?.totals.activeSeconds ?? 0)}
                  </span>
                )}
              </div>
            </section>

            {/* Agents Strip */}
            <section className="shrink-0 border-b border-white/[0.08] px-3.5 py-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#8A93A2]">
                  Agentes monitorados
                </span>
                <span className="font-mono text-[10px] text-[#5B6372]">
                  3 fontes locais
                </span>
              </div>

              <div className="space-y-2">
                {(snapshot?.agents ?? []).map((item) => {
                  const pct =
                    item.trackingMode === "logs" && totalTokens > 0
                      ? Math.max(
                          item.tokens.total > 0 ? 4 : 0,
                          Math.round((item.tokens.total / maxAgentTokens) * 100)
                        )
                      : 0;

                  return (
                    <div key={item.agent} className="space-y-1">
                      <div className="flex items-center justify-between text-[12px]">
                        <div className="flex items-center gap-2">
                          <span
                            className={
                              item.isLive
                                ? "text-[#F59E0B]"
                                : "text-[#8A93A2]"
                            }
                          >
                            <AgentIcon agent={item.agent} />
                          </span>
                          <span className="font-medium text-[#F2F4F7]">
                            {item.label}
                          </span>
                          {item.isLive && (
                            <span className="font-mono text-[9px] uppercase tracking-wider text-[#F59E0B]">
                              ao vivo
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 font-mono text-[11px] tabular-nums">
                          {item.trackingMode === "logs" ? (
                            <>
                              <span className="text-[#F2F4F7]">
                                {formatTokens(item.tokens.total)}
                              </span>
                              <span className="text-[#F59E0B]">
                                {formatUsd(item.estimatedCostUsd)}
                              </span>
                              <span className="w-11 text-right text-[#8A93A2]">
                                {formatDuration(item.activeSeconds)}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="text-[10px] text-[#5B6372]">
                                janela ativa
                              </span>
                              <span className="w-11 text-right text-[#F2F4F7]">
                                {formatDuration(item.activeSeconds)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {item.trackingMode === "logs" && (
                        <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className="h-full rounded-full bg-[#F59E0B] transition-all duration-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Projects List */}
            <section className="flex flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2">
                <span className="text-[11px] font-medium text-[#8A93A2]">
                  Projetos ({sortedProjects.length})
                </span>
                <div className="flex items-center gap-1">
                  {SORTS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setSortBy(s.key)}
                      className={`rounded-[5px] px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                        sortBy === s.key
                          ? "bg-white/[0.1] text-[#F2F4F7]"
                          : "text-[#5B6372] hover:text-[#8A93A2]"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto krono-scroll divide-y divide-white/[0.06]">
                {loading ? (
                  <div className="space-y-2.5 p-3.5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-11 animate-pulse rounded-[6px] bg-white/[0.04]"
                      />
                    ))}
                  </div>
                ) : sortedProjects.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <FolderSimple
                      size={24}
                      weight="regular"
                      className="mb-2 text-[#5B6372]"
                    />
                    <p className="text-[12.5px] font-medium text-[#8A93A2]">
                      Nenhuma atividade neste período
                    </p>
                    <p className="mt-1 text-[11px] text-[#5B6372]">
                      Use Claude Code, Antigravity ou Claude Desktop para ver o
                      consumo em tempo real.
                    </p>
                  </div>
                ) : (
                  sortedProjects.map((proj) => (
                    <button
                      key={proj.id}
                      type="button"
                      onClick={() => setSelectedProjectId(proj.id)}
                      className="group flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[#181B21] active:bg-[#1E222A]"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-medium text-[#F2F4F7]">
                            {proj.name}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {proj.agents.map((a) => (
                              <span
                                key={a}
                                className="rounded-[4px] border border-white/[0.08] bg-[#121418] px-1 py-0.2 font-mono text-[9px] text-[#8A93A2]"
                              >
                                {agentShortLabel(a)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[#5B6372]">
                          <span>{formatDuration(proj.activeSeconds)}</span>
                          <span>·</span>
                          <span>
                            {proj.sessions}{" "}
                            {proj.sessions === 1 ? "sessão" : "sessões"}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right font-mono tabular-nums">
                          <span className="block text-[12px] font-medium text-[#F2F4F7]">
                            {proj.tokens.total > 0
                              ? formatTokens(proj.tokens.total)
                              : "--"}
                          </span>
                          <span className="block text-[10.5px] text-[#F59E0B]">
                            {proj.tokens.total > 0
                              ? formatUsd(proj.estimatedCostUsd)
                              : "tempo"}
                          </span>
                        </div>
                        <CaretRight
                          size={13}
                          weight="bold"
                          className="text-[#5B6372] transition-transform group-hover:translate-x-0.5 group-hover:text-[#F2F4F7]"
                        />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </section>
          </motion.main>
        )}
      </AnimatePresence>
    </div>
  );
}
