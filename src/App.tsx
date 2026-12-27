import {
  ArrowClockwise,
  ArrowsInSimple,
  CaretRight,
  Clock,
  FolderSimple,
  GearSix,
  Minus,
  PushPin,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AgentIcon } from "./components/AgentIcon";
import { MiniPill } from "./components/MiniPill";
import { ProjectDetail } from "./components/ProjectDetail";
import { SessionDetail } from "./components/SessionDetail";
import { SettingsPanel } from "./components/SettingsPanel";
import {
  agentFullLabel,
  agentShortLabel,
  formatCost,
  formatDuration,
  formatSessionTimestamp,
  formatTokens,
} from "./lib/format";
import {
  DEFAULT_SETTINGS,
  fetchMonitors,
  fetchSettings,
  fetchToolConnections,
  fetchUsageSnapshot,
  hideToTray,
  persistSettings,
  setAlwaysOnTop,
  setCompactMode,
} from "./lib/tauri";
import type {
  AppSettings,
  MonitorInfo,
  PeriodKey,
  ProjectStats,
  SessionSummary,
  SortKey,
  ToolConnectionStatus,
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

type ListTab = "projects" | "sessions";

export default function App() {
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [listTab, setListTab] = useState<ListTab>("projects");
  const [sortBy, setSortBy] = useState<SortKey>("tokens");
  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [connections, setConnections] = useState<ToolConnectionStatus[]>([]);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pinned, setPinned] = useState(true);
  const [compact, setCompact] = useState(false);

  // Navigation state
  const [showSettings, setShowSettings] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    null
  );

  // Apply dynamic accent CSS variable whenever settings change
  useEffect(() => {
    document.documentElement.style.setProperty(
      "--accent",
      settings.accentColor
    );
  }, [settings.accentColor]);

  const loadConnections = useCallback(async () => {
    try {
      const list = await fetchToolConnections();
      setConnections(list);
    } catch (err) {
      console.error("Failed to load tool connections:", err);
    }
  }, []);

  const loadMonitors = useCallback(async () => {
    try {
      const list = await fetchMonitors();
      setMonitors(list);
    } catch (err) {
      console.error("Failed to list monitors:", err);
    }
  }, []);

  useEffect(() => {
    fetchSettings()
      .then(setSettings)
      .catch(() => {});
    loadConnections();
    loadMonitors();
  }, [loadConnections, loadMonitors]);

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
    const intervalMs = Math.max(2, settings.refreshIntervalSecs) * 1000;
    const id = window.setInterval(() => {
      loadSnapshot(true);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [loadSnapshot, settings.refreshIntervalSecs]);

  const handleUpdateSettings = async (next: AppSettings) => {
    setSettings(next);
    const saved = await persistSettings(next);
    setSettings(saved);
    await loadSnapshot(true);
  };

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
      if (sortBy === "cost") return b.estimatedCostUsd - a.estimatedCostUsd;
      if (sortBy === "time") return b.activeSeconds - a.activeSeconds;
      return b.tokens.total - a.tokens.total;
    });
    return list;
  }, [snapshot, sortBy]);

  const visibleAgents = useMemo(() => {
    if (!snapshot) return [];
    const enabled = snapshot.agents.filter((a) => a.enabled);
    // Prioritize agents with activity or currently live; show at least top 3 enabled
    const active = enabled.filter(
      (a) => a.tokens.total > 0 || a.activeSeconds > 0 || a.isLive
    );
    return active.length > 0 ? active : enabled.slice(0, 3);
  }, [snapshot]);

  const selectedProject: ProjectStats | null = useMemo(() => {
    if (!selectedProjectId || !snapshot) return null;
    return snapshot.projects.find((p) => p.id === selectedProjectId) ?? null;
  }, [selectedProjectId, snapshot]);

  const selectedSession: SessionSummary | null = useMemo(() => {
    if (!selectedSessionId || !snapshot) return null;
    return snapshot.sessions.find((s) => s.id === selectedSessionId) ?? null;
  }, [selectedSessionId, snapshot]);

  const projectSessions = useMemo(() => {
    if (!selectedProject || !snapshot) return [];
    return snapshot.sessions.filter((s) => s.projectId === selectedProject.id);
  }, [selectedProject, snapshot]);

  if (compact) {
    return (
      <MiniPill
        snapshot={snapshot}
        settings={settings}
        pinned={pinned}
        onTogglePin={handleTogglePin}
        onExpand={handleToggleCompact}
      />
    );
  }

  const totalTokens = snapshot?.totals.tokens.total ?? 0;
  const maxAgentTokens = Math.max(
    1,
    ...visibleAgents.map((a) => a.tokens.total)
  );
  const liveAgent = snapshot?.activeWindowAgent ?? null;
  const isFloating = settings.windowPosition === "floating";
  const dragAttr = isFloating ? { "data-tauri-drag-region": "" } : {};
  const shellRadius = settings.cornerStyle === "square" ? "rounded-none" : "rounded-[12px]";
  const glassClass = settings.transparentMode ? "backdrop-blur-md" : "";

  return (
    <div
      style={{
        backgroundColor: `rgba(11, 12, 14, ${settings.opacity})`,
      }}
      className={`flex h-full w-full flex-col overflow-hidden ${shellRadius} ${glassClass} border border-white/[0.11] text-[#F2F4F7] shadow-[inset_0_1px_0_rgba(255,255,255,0.07)]`}
    >
      {/* Draggable Titlebar (locked when docked to a corner) */}
      <header
        {...dragAttr}
        className="flex h-11 shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5"
      >
        <div {...dragAttr} className="flex items-center gap-2.5">
          <span className="relative flex h-2 w-2 items-center justify-center">
            {liveAgent && (
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-75"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
            <span
              className="relative inline-flex h-2 w-2 rounded-full"
              style={{
                backgroundColor: liveAgent ? "var(--accent)" : "#5B6372",
              }}
            />
          </span>
          <span
            {...dragAttr}
            className="font-mono text-[12px] font-semibold tracking-[0.14em] text-[#F2F4F7]"
          >
            KRONO
          </span>
          {liveAgent && (
            <span
              {...dragAttr}
              className="rounded-[4px] px-1.5 py-0.5 font-mono text-[9.5px] font-medium"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--accent) 14%, transparent)",
                color: "var(--accent)",
              }}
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
              className={refreshing ? "animate-spin" : ""}
              style={refreshing ? { color: "var(--accent)" } : undefined}
            />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !showSettings;
              setShowSettings(next);
              if (next) {
                loadConnections();
                loadMonitors();
              }
            }}
            title="Configurações e conexões de IA"
            className="flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors hover:bg-white/[0.06] active:scale-[0.95]"
            style={
              showSettings
                ? {
                    backgroundColor:
                      "color-mix(in srgb, var(--accent) 16%, transparent)",
                    color: "var(--accent)",
                  }
                : { color: "#8A93A2" }
            }
          >
            <GearSix size={14} weight={showSettings ? "fill" : "regular"} />
          </button>
          <button
            type="button"
            onClick={handleTogglePin}
            title={pinned ? "Desafixar do topo" : "Fixar sempre no topo"}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors hover:bg-white/[0.06] active:scale-[0.95]"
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

      {/* Period Filter Strip (hidden while in Settings) */}
      {!showSettings && (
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
                    setSelectedSessionId(null);
                  }}
                  className={`rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors active:scale-[0.97] ${
                    active
                      ? "font-semibold text-[#0B0C0E]"
                      : "text-[#8A93A2] hover:bg-white/[0.06] hover:text-[#F2F4F7]"
                  }`}
                  style={
                    active ? { backgroundColor: "var(--accent)" } : undefined
                  }
                >
                  {p.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[10px] tabular-nums text-[#5B6372]">
            {snapshot
              ? `${snapshot.sessions.length} sessões`
              : "lendo logs..."}
          </span>
        </div>
      )}

      {/* Main Content Area */}
      <AnimatePresence mode="wait">
        {showSettings ? (
          <SettingsPanel
            settings={settings}
            connections={connections}
            monitors={monitors}
            onUpdate={handleUpdateSettings}
            onRefreshConnections={loadConnections}
            onRefreshMonitors={loadMonitors}
            onBack={() => setShowSettings(false)}
          />
        ) : selectedSession ? (
          <SessionDetail
            session={selectedSession}
            currency={settings.currency}
            brlRate={settings.brlRate}
            backLabel={selectedProject ? selectedProject.name : "Sessões"}
            onBack={() => setSelectedSessionId(null)}
          />
        ) : selectedProject ? (
          <ProjectDetail
            project={selectedProject}
            projectSessions={projectSessions}
            currency={settings.currency}
            brlRate={settings.brlRate}
            onSelectSession={(sid) => setSelectedSessionId(sid)}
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
              <div className="px-3.5 py-3">
                <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Tokens
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-16 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span className="mt-0.5 block font-mono text-[17.5px] font-semibold tracking-tight tabular-nums text-[#F2F4F7]">
                    {formatTokens(totalTokens)}
                  </span>
                )}
              </div>

              <div className="px-3.5 py-3">
                <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Custo Est.
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-14 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span
                    className="mt-0.5 block font-mono text-[17.5px] font-semibold tracking-tight tabular-nums"
                    style={{ color: "var(--accent)" }}
                  >
                    {formatCost(
                      snapshot?.totals.estimatedCostUsd ?? 0,
                      settings.currency,
                      settings.brlRate
                    )}
                  </span>
                )}
              </div>

              <div className="px-3.5 py-3">
                <span className="block text-[9.5px] font-medium uppercase tracking-[0.12em] text-[#5B6372]">
                  Tempo Ativo
                </span>
                {loading ? (
                  <div className="mt-1.5 h-5 w-14 animate-pulse rounded-[4px] bg-white/[0.07]" />
                ) : (
                  <span className="mt-0.5 block font-mono text-[17.5px] font-semibold tracking-tight tabular-nums text-[#F2F4F7]">
                    {formatDuration(snapshot?.totals.activeSeconds ?? 0)}
                  </span>
                )}
              </div>
            </section>

            {/* Connected Agents Strip */}
            <section className="shrink-0 border-b border-white/[0.08] px-3.5 py-2.5">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#8A93A2]">
                  Agentes conectados
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setShowSettings(true);
                    loadConnections();
                  }}
                  className="font-mono text-[10px] text-[#8A93A2] hover:text-[#F2F4F7]"
                >
                  {settings.tools.filter((t) => t.enabled).length}/6 ativos ·
                  gerenciar
                </button>
              </div>

              <div className="space-y-1.5">
                {visibleAgents.map((item) => {
                  const pct =
                    item.trackingMode === "logs" && totalTokens > 0
                      ? Math.max(
                          item.tokens.total > 0 ? 4 : 0,
                          Math.round((item.tokens.total / maxAgentTokens) * 100)
                        )
                      : 0;

                  return (
                    <div key={item.agent} className="space-y-1">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <div className="flex items-center gap-2">
                          <span
                            style={{
                              color: item.isLive ? "var(--accent)" : "#8A93A2",
                            }}
                          >
                            <AgentIcon agent={item.agent} size={13} />
                          </span>
                          <span className="font-medium text-[#F2F4F7]">
                            {item.label}
                          </span>
                          {item.isLive && (
                            <span
                              className="font-mono text-[9px] uppercase tracking-wider"
                              style={{ color: "var(--accent)" }}
                            >
                              ao vivo
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
                          {item.trackingMode === "logs" ? (
                            <>
                              <span className="text-[#F2F4F7]">
                                {formatTokens(item.tokens.total)}
                              </span>
                              <span style={{ color: "var(--accent)" }}>
                                {formatCost(
                                  item.estimatedCostUsd,
                                  settings.currency,
                                  settings.brlRate
                                )}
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
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: "var(--accent)",
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Bottom Tabs: Projects | Sessions */}
            <section className="flex flex-1 flex-col overflow-hidden">
              <div className="flex shrink-0 items-center justify-between border-b border-white/[0.06] px-3.5 py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setListTab("projects")}
                    className={`rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      listTab === "projects"
                        ? "bg-white/[0.1] text-[#F2F4F7]"
                        : "text-[#5B6372] hover:text-[#8A93A2]"
                    }`}
                  >
                    Projetos ({sortedProjects.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setListTab("sessions")}
                    className={`rounded-[5px] px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      listTab === "sessions"
                        ? "bg-white/[0.1] text-[#F2F4F7]"
                        : "text-[#5B6372] hover:text-[#8A93A2]"
                    }`}
                  >
                    Sessões ({snapshot?.sessions.length ?? 0})
                  </button>
                </div>

                {listTab === "projects" && (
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
                )}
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
                ) : listTab === "projects" ? (
                  sortedProjects.length === 0 ? (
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
                        Conecte suas ferramentas em Configurações ou altere o
                        período acima.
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
                                  className="rounded-[4px] border border-white/[0.08] bg-[#121418] px-1 font-mono text-[9px] text-[#8A93A2]"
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
                            <span
                              className="block text-[10.5px]"
                              style={{ color: "var(--accent)" }}
                            >
                              {proj.tokens.total > 0
                                ? formatCost(
                                    proj.estimatedCostUsd,
                                    settings.currency,
                                    settings.brlRate
                                  )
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
                  )
                ) : (snapshot?.sessions.length ?? 0) === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                    <Clock
                      size={24}
                      weight="regular"
                      className="mb-2 text-[#5B6372]"
                    />
                    <p className="text-[12.5px] font-medium text-[#8A93A2]">
                      Nenhuma sessão registrada
                    </p>
                  </div>
                ) : (
                  (snapshot?.sessions ?? []).map((sess) => (
                    <button
                      key={sess.id}
                      type="button"
                      onClick={() => setSelectedSessionId(sess.id)}
                      className="group flex w-full items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-[#181B21] active:bg-[#1E222A]"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[12.5px] font-medium text-[#F2F4F7]">
                            {sess.projectName}
                          </span>
                          <div className="flex shrink-0 items-center gap-1">
                            {sess.agents.map((a) => (
                              <span
                                key={a.agent}
                                className="rounded-[4px] border border-white/[0.08] bg-[#121418] px-1 font-mono text-[9px] text-[#8A93A2]"
                              >
                                {agentShortLabel(a.agent)}
                              </span>
                            ))}
                          </div>
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 font-mono text-[10.5px] tabular-nums text-[#5B6372]">
                          <span>
                            {formatSessionTimestamp(
                              sess.lastActive ?? sess.startedAt
                            )}
                          </span>
                          <span>·</span>
                          <span>{formatDuration(sess.activeSeconds)}</span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right font-mono tabular-nums">
                          <span className="block text-[12px] font-medium text-[#F2F4F7]">
                            {sess.tokens.total > 0
                              ? formatTokens(sess.tokens.total)
                              : "--"}
                          </span>
                          <span
                            className="block text-[10.5px]"
                            style={{ color: "var(--accent)" }}
                          >
                            {sess.tokens.total > 0
                              ? formatCost(
                                  sess.estimatedCostUsd,
                                  settings.currency,
                                  settings.brlRate
                                )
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
