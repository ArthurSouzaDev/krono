export type AgentKind =
  | "claude_code"
  | "antigravity"
  | "claude_desktop"
  | "codex_cli"
  | "gemini_cli"
  | "cursor";

export type PeriodKey = "today" | "7d" | "30d" | "all";

export type SortKey = "tokens" | "cost" | "time";

export type CurrencyCode = "USD" | "BRL";

export type WindowPosition =
  | "floating"
  | "top_left"
  | "top_center"
  | "top_right"
  | "bottom_left"
  | "bottom_right";

export type CornerStyle = "rounded" | "square";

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

export interface AgentSpend {
  agent: AgentKind;
  label: string;
  trackingMode: "logs" | "window";
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  activeSeconds: number;
  sessions: number;
  sharePct: number;
  models: ModelUsage[];
}

export interface SessionSummary {
  id: string;
  projectId: string;
  projectName: string;
  projectPath: string | null;
  startedAt: string | null;
  lastActive: string | null;
  activeSeconds: number;
  tokens: TokenBreakdown;
  estimatedCostUsd: number;
  agents: AgentSpend[];
}

export interface ProjectStats {
  id: string;
  name: string;
  path: string | null;
  agents: AgentKind[];
  agentBreakdown: AgentSpend[];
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
  enabled: boolean;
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
  sessions: SessionSummary[];
  activeWindowAgent: AgentKind | null;
}

export interface ToolConfig {
  agent: AgentKind;
  enabled: boolean;
  customPath: string | null;
}

export interface MonitorInfo {
  id: string;
  index: number;
  name: string;
  isPrimary: boolean;
  width: number;
  height: number;
  scalePct: number;
  x: number;
  y: number;
  positionLabel: string;
}

export interface AppSettings {
  accentColor: string;
  opacity: number;
  currency: CurrencyCode;
  brlRate: number;
  refreshIntervalSecs: number;
  windowPosition: WindowPosition;
  cornerStyle: CornerStyle;
  transparentMode: boolean;
  targetMonitor: string | null;
  tools: ToolConfig[];
}

export interface ToolConnectionStatus {
  agent: AgentKind;
  label: string;
  trackingMode: "logs" | "window";
  enabled: boolean;
  detected: boolean;
  resolvedPath: string;
  customPath: string | null;
  description: string;
}
