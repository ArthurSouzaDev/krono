export type AgentKind = "claude_code" | "antigravity" | "claude_desktop";

export type PeriodKey = "today" | "7d" | "30d" | "all";

export type SortKey = "tokens" | "cost" | "time";

export interface TokenBreakdown {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  total: number;
}

export interface ModelUsage {
  model: string;
  agent: AgentKind;
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  calls: number;
}

export interface ProjectStats {
  id: string;
  name: string;
  path: string | null;
  agents: AgentKind[];
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  activeSeconds: number;
  sessions: number;
  lastActive: string | null;
  models: ModelUsage[];
}

export interface AgentSummary {
  agent: AgentKind;
  label: string;
  trackingMode: "logs" | "window";
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  activeSeconds: number;
  sessions: number;
  isLive: boolean;
}

export interface UsageTotals {
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  activeSeconds: number;
  sessions: number;
  projectCount: number;
}

export interface UsageSnapshot {
  period: PeriodKey;
  generatedAt: string;
  totals: UsageTotals;
  agents: AgentSummary[];
  projects: ProjectStats[];
  activeWindowAgent: AgentKind | null;
}
