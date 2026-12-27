import {
  ArrowCounterClockwise,
  CaretLeft,
  CheckCircle,
  PlugsConnected,
  SlidersHorizontal,
  WarningCircle,
} from "@phosphor-icons/react";
import { motion } from "motion/react";
import { useState } from "react";
import type {
  AgentKind,
  AppSettings,
  CurrencyCode,
  ToolConnectionStatus,
} from "../types";
import { AgentIcon } from "./AgentIcon";

interface SettingsPanelProps {
  settings: AppSettings;
  connections: ToolConnectionStatus[];
  onUpdate: (next: AppSettings) => Promise<void>;
  onRefreshConnections: () => Promise<void>;
  onBack: () => void;
}

const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: "Signal Amber", hex: "#F59E0B" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Electric Cyan", hex: "#06B6D4" },
  { name: "Crimson", hex: "#F43F5E" },
  { name: "Pure Chalk", hex: "#E5E7EB" },
];

const REFRESH_OPTIONS = [3, 5, 15, 30];

export function SettingsPanel({
  settings,
  connections,
  onUpdate,
  onRefreshConnections,
  onBack,
}: SettingsPanelProps) {
  const [tab, setTab] = useState<"connections" | "appearance">("connections");
  const [editingPath, setEditingPath] = useState<AgentKind | null>(null);
  const [pathDraft, setPathDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const patchSettings = async (patch: Partial<AppSettings>) => {
    setSaving(true);
    try {
      await onUpdate({ ...settings, ...patch });
    } finally {
      setSaving(false);
    }
  };

  const toggleTool = async (agent: AgentKind) => {
    const nextTools = settings.tools.map((t) =>
      t.agent === agent ? { ...t, enabled: !t.enabled } : t
    );
    await patchSettings({ tools: nextTools });
    await onRefreshConnections();
  };

  const saveCustomPath = async (agent: AgentKind, rawPath: string | null) => {
    const clean = rawPath && rawPath.trim().length > 0 ? rawPath.trim() : null;
    const nextTools = settings.tools.map((t) =>
      t.agent === agent ? { ...t, customPath: clean } : t
    );
    await patchSettings({ tools: nextTools });
    await onRefreshConnections();
    setEditingPath(null);
  };

  return (
    <motion.div
      key="settings-panel"
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 14 }}
      transition={{ type: "spring", stiffness: 360, damping: 32 }}
      className="flex flex-1 flex-col overflow-hidden"
    >
      {/* Top back bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-3.5 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[12px] font-medium text-[#8A93A2] transition-colors hover:bg-white/[0.06] hover:text-[#F2F4F7] active:scale-[0.97]"
        >
          <CaretLeft size={14} weight="bold" />
          <span>Voltar</span>
        </button>
        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8A93A2]">
          {saving ? "salvando..." : "Configurações"}
        </span>
      </div>

      {/* Sub-tabs */}
      <div className="grid shrink-0 grid-cols-2 border-b border-white/[0.08] bg-[#121418]/50 p-1.5 gap-1">
        <button
          type="button"
          onClick={() => setTab("connections")}
          className={`flex items-center justify-center gap-1.5 rounded-[6px] py-1.5 text-[11.5px] font-medium transition-colors ${
            tab === "connections"
              ? "bg-white/[0.1] text-[#F2F4F7]"
              : "text-[#8A93A2] hover:text-[#F2F4F7]"
          }`}
        >
          <PlugsConnected size={13} />
          <span>Conexões ({connections.filter((c) => c.enabled).length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("appearance")}
          className={`flex items-center justify-center gap-1.5 rounded-[6px] py-1.5 text-[11.5px] font-medium transition-colors ${
            tab === "appearance"
              ? "bg-white/[0.1] text-[#F2F4F7]"
              : "text-[#8A93A2] hover:text-[#F2F4F7]"
          }`}
        >
          <SlidersHorizontal size={13} />
          <span>Customizar</span>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto krono-scroll px-3.5 py-3">
        {tab === "connections" ? (
          <div className="space-y-2.5">
            <p className="text-[11px] leading-relaxed text-[#8A93A2]">
              Ative ou conecte ferramentas de IA. Você pode ajustar a pasta de
              logs de qualquer ferramenta manualmente.
            </p>

            {connections.map((conn) => {
              const isEditing = editingPath === conn.agent;
              return (
                <div
                  key={conn.agent}
                  className="rounded-[6px] border border-white/[0.08] bg-[#121418]/75 p-2.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          style={{
                            color: conn.enabled ? "var(--accent)" : "#5B6372",
                          }}
                        >
                          <AgentIcon agent={conn.agent} size={14} />
                        </span>
                        <span className="text-[12.5px] font-semibold text-[#F2F4F7]">
                          {conn.label}
                        </span>
                        <span className="rounded-[4px] border border-white/[0.08] px-1 py-0.2 font-mono text-[9px] text-[#8A93A2]">
                          {conn.trackingMode === "logs" ? "logs" : "janela"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-[#5B6372]">
                        {conn.description}
                      </p>
                    </div>

                    {/* Toggle switch */}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={conn.enabled}
                      onClick={() => toggleTool(conn.agent)}
                      className="relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors"
                      style={{
                        backgroundColor: conn.enabled
                          ? "var(--accent)"
                          : "rgba(255,255,255,0.12)",
                      }}
                    >
                      <span
                        className={`block h-3.5 w-3.5 rounded-full bg-[#0B0C0E] transition-transform ${
                          conn.enabled ? "translate-x-[18px]" : "translate-x-[3px]"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Detection status + path override */}
                  <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5">
                    <span className="flex items-center gap-1 font-mono text-[10px]">
                      {conn.detected ? (
                        <>
                          <CheckCircle
                            size={12}
                            weight="fill"
                            className="text-emerald-400"
                          />
                          <span className="text-emerald-400">Detectado</span>
                        </>
                      ) : (
                        <>
                          <WarningCircle
                            size={12}
                            weight="regular"
                            className="text-[#5B6372]"
                          />
                          <span className="text-[#5B6372]">Não encontrado</span>
                        </>
                      )}
                    </span>

                    {conn.trackingMode === "logs" && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingPath(null);
                          } else {
                            setEditingPath(conn.agent);
                            setPathDraft(conn.customPath ?? conn.resolvedPath);
                          }
                        }}
                        className="font-mono text-[10px] text-[#8A93A2] underline decoration-white/20 underline-offset-2 hover:text-[#F2F4F7]"
                      >
                        {isEditing ? "Fechar" : "Caminho"}
                      </button>
                    )}
                  </div>

                  {isEditing && (
                    <div className="space-y-1.5 pt-1">
                      <label className="block text-[10px] font-medium text-[#8A93A2]">
                        Pasta de logs local
                      </label>
                      <input
                        type="text"
                        value={pathDraft}
                        onChange={(e) => setPathDraft(e.target.value)}
                        className="w-full rounded-[6px] border border-white/[0.12] bg-[#0B0C0E] px-2 py-1.5 font-mono text-[10.5px] text-[#F2F4F7] focus:border-white/30 focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1.5">
                        {conn.customPath && (
                          <button
                            type="button"
                            onClick={() => saveCustomPath(conn.agent, null)}
                            className="flex items-center gap-1 rounded-[5px] border border-white/[0.1] px-2 py-1 text-[10.5px] text-[#8A93A2] hover:text-[#F2F4F7]"
                          >
                            <ArrowCounterClockwise size={11} />
                            Padrão
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => saveCustomPath(conn.agent, pathDraft)}
                          className="rounded-[5px] px-2.5 py-1 text-[10.5px] font-semibold text-[#0B0C0E]"
                          style={{ backgroundColor: "var(--accent)" }}
                        >
                          Salvar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Accent Color */}
            <div className="space-y-2">
              <label className="block text-[11px] font-medium text-[#8A93A2]">
                Cor de acento
              </label>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((preset) => {
                  const selected =
                    settings.accentColor.toLowerCase() ===
                    preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => patchSettings({ accentColor: preset.hex })}
                      className={`flex h-7 w-7 items-center justify-center rounded-[6px] border transition-transform active:scale-95 ${
                        selected
                          ? "border-[#F2F4F7] scale-105"
                          : "border-white/[0.12] opacity-75 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Opacity */}
            <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-medium text-[#8A93A2]">
                  Opacidade do HUD
                </label>
                <span className="font-mono text-[11px] tabular-nums text-[#F2F4F7]">
                  {Math.round(settings.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={75}
                max={100}
                step={1}
                value={Math.round(settings.opacity * 100)}
                onChange={(e) =>
                  patchSettings({ opacity: Number(e.target.value) / 100 })
                }
                className="w-full cursor-pointer accent-[#F59E0B]"
                style={{ accentColor: settings.accentColor }}
              />
            </div>

            {/* Currency */}
            <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
              <label className="block text-[11px] font-medium text-[#8A93A2]">
                Moeda de exibição
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(["USD", "BRL"] as CurrencyCode[]).map((cur) => {
                  const active = settings.currency === cur;
                  return (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => patchSettings({ currency: cur })}
                      className={`rounded-[6px] border py-1.5 font-mono text-[11.5px] font-medium transition-colors ${
                        active
                          ? "border-transparent text-[#0B0C0E] font-semibold"
                          : "border-white/[0.1] bg-[#121418] text-[#8A93A2] hover:text-[#F2F4F7]"
                      }`}
                      style={
                        active
                          ? { backgroundColor: "var(--accent)" }
                          : undefined
                      }
                    >
                      {cur === "USD" ? "USD ($)" : "BRL (R$)"}
                    </button>
                  );
                })}
              </div>

              {settings.currency === "BRL" && (
                <div className="flex items-center justify-between gap-3 pt-1">
                  <label className="text-[11px] text-[#8A93A2]">
                    Cotação USD → BRL
                  </label>
                  <input
                    type="number"
                    step="0.05"
                    min="1"
                    max="20"
                    value={settings.brlRate}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (!Number.isNaN(val) && val > 0) {
                        patchSettings({ brlRate: val });
                      }
                    }}
                    className="w-24 rounded-[6px] border border-white/[0.12] bg-[#0B0C0E] px-2 py-1 text-right font-mono text-[11.5px] tabular-nums text-[#F2F4F7] focus:border-white/30 focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Refresh Interval */}
            <div className="space-y-2 border-t border-white/[0.08] pt-3.5">
              <label className="block text-[11px] font-medium text-[#8A93A2]">
                Intervalo de atualização
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {REFRESH_OPTIONS.map((sec) => {
                  const active = settings.refreshIntervalSecs === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        patchSettings({ refreshIntervalSecs: sec })
                      }
                      className={`rounded-[6px] border py-1 font-mono text-[11px] transition-colors ${
                        active
                          ? "border-transparent text-[#0B0C0E] font-semibold"
                          : "border-white/[0.1] bg-[#121418] text-[#8A93A2] hover:text-[#F2F4F7]"
                      }`}
                      style={
                        active
                          ? { backgroundColor: "var(--accent)" }
                          : undefined
                      }
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}
