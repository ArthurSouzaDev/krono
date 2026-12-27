import type { AgentKind } from "../types";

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

export function formatUsd(amount: number): string {
  if (amount <= 0) return "$0.00";
  if (amount < 0.01) return "<$0.01";
  if (amount >= 100) return `$${amount.toFixed(1)}`;
  return `$${amount.toFixed(2)}`;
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
  }
}
