import type { AgentKind, CurrencyCode } from "../types";

export function formatTokens(count: number): string {
  if (count >= 1_000_000_000) {
    return `${(count / 1_000_000_000).toFixed(2)}B`;
  }
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(2)}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(count >= 100_000 ? 0 : 1)}k`;
  }
  return count.toLocaleString("pt-BR");
}

export function formatCost(
  amountUsd: number,
  currency: CurrencyCode = "USD",
  brlRate = 5.8
): string {
  const value = currency === "BRL" ? amountUsd * brlRate : amountUsd;
  const symbol = currency === "BRL" ? "R$" : "$";
  if (value <= 0) return `${symbol}0.00`;
  if (value < 0.01) return `<${symbol}0.01`;
  if (value >= 1000) return `${symbol}${value.toFixed(0)}`;
  if (value >= 100) return `${symbol}${value.toFixed(1)}`;
  return `${symbol}${value.toFixed(2)}`;
}

export function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0m";
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  if (minutes > 0) {
    return `${minutes}m`;
  }
  return `${seconds}s`;
}

export function formatSessionTimestamp(iso: string | null): string {
  if (!iso) return "Sem data";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sem data";

  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();

  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");

  if (sameDay) {
    return `Hoje, ${hh}:${mm}`;
  }
  const dd = String(d.getDate()).padStart(2, "0");
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mo} ${hh}:${mm}`;
}

export function shortModelName(model: string): string {
  return model
    .replace(/^claude-/, "")
    .replace(/^gemini-/, "g-")
    .replace(/-\d{8}$/, "");
}

export function agentShortLabel(agent: AgentKind): string {
  switch (agent) {
    case "claude_code":
      return "CC";
    case "antigravity":
      return "AG";
    case "claude_desktop":
      return "CD";
    case "codex_cli":
      return "CX";
    case "gemini_cli":
      return "GM";
    case "cursor":
      return "CR";
  }
}

export function agentFullLabel(agent: AgentKind): string {
  switch (agent) {
    case "claude_code":
      return "Claude Code";
    case "antigravity":
      return "Antigravity";
    case "claude_desktop":
      return "Claude Desktop";
    case "codex_cli":
      return "Codex CLI";
    case "gemini_cli":
      return "Gemini CLI";
    case "cursor":
      return "Cursor";
  }
}
