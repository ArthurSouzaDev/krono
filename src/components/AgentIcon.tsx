import {
  Code,
  Cpu,
  Cursor as CursorIcon,
  Desktop,
  Sparkle,
  TerminalWindow,
} from "@phosphor-icons/react";
import type { AgentKind } from "../types";

export function AgentIcon({
  agent,
  size = 14,
}: {
  agent: AgentKind;
  size?: number;
}) {
  switch (agent) {
    case "claude_code":
      return <TerminalWindow size={size} weight="regular" />;
    case "antigravity":
      return <Sparkle size={size} weight="regular" />;
    case "claude_desktop":
      return <Desktop size={size} weight="regular" />;
    case "codex_cli":
      return <Code size={size} weight="regular" />;
    case "gemini_cli":
      return <Cpu size={size} weight="regular" />;
    case "cursor":
      return <CursorIcon size={size} weight="regular" />;
  }
}
