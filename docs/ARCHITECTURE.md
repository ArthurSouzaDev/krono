# Arquitetura do Krono

O Krono foi projetado para rodar **100% localmente**, sem banco externo, sem telemetria na nuvem e com impacto mínimo de CPU/memória para permanecer aberto durante o dia inteiro.

---

## Visão geral das camadas

```text
┌──────────────────────────────────────────────────────────┐
│                 Frontend (React + Vite)                  │
│  Obsidian Instrument HUD · MiniPill · ProjectDetail      │
└──────────────────────────┬───────────────────────────────┘
                           │ Tauri IPC (invoke)
┌──────────────────────────▼───────────────────────────────┐
│                 Backend Rust (Tauri v2)                  │
│  • get_usage_snapshot(period)                            │
│  • set_always_on_top(bool)                               │
│  • set_compact_mode(bool)                                │
│  • hide_to_tray()                                        │
└──────┬───────────────────┬───────────────────┬───────────┘
       │                   │                   │
       ▼                   ▼                   ▼
  Claude Code         Antigravity        Claude Desktop
  ~/.claude/          ~/.gemini/         Win32 Foreground
  projects/**/*.jsonl antigravity/brain  Window Watcher
```

---

## Coleta de dados por agente

### 1. Claude Code (`src-tauri/src/parsers/claude_code.rs`)
- Percorre `~/.claude/projects/**/*.jsonl` filtrando rapidamente arquivos cuja data de modificação seja anterior ao período selecionado.
- **Deduplicação de streaming:** o Claude Code pode gravar múltiplas linhas `assistant` com o mesmo `message.id` durante o streaming de uma resposta. O parser agrupa por `message.id` (ou `requestId`) mantendo a contagem máxima de tokens para evitar contagem duplicada.
- Extrai `cwd` (caminho do projeto), `sessionId`, `model` e `usage` (`input_tokens`, `output_tokens`, `cache_read_input_tokens`, `cache_creation_input_tokens`).

### 2. Antigravity (`src-tauri/src/parsers/antigravity.rs`)
- Percorre `~/.gemini/antigravity/brain/<conversation-id>/.system_generated/logs/transcript.jsonl`.
- Lê cada entrada com métricas de modelo (`model`, `input_tokens`, `cache_read_tokens`, `output_tokens`, `created_at`).
- Infere o projeto associado a partir de caminhos de workspace referenciados na transcrição (`Documents\GitHub\<projeto>`, `antigravity\scratch\<projeto>`, `orca\workspaces\<projeto>`), utilizando `Antigravity (Geral)` quando não há workspace explícito.

### 3. Claude Desktop (`src-tauri/src/parsers/claude_desktop.rs`)
- Como o Claude Desktop não expõe contagem local de tokens, o Krono executa uma *thread* leve em segundo plano consultando a janela em foco a cada 2 segundos via Win32 API (`GetForegroundWindow`, `GetWindowThreadProcessId`, `QueryFullProcessImageNameW`).
- Quando `Claude.exe` está em foco, incrementa o contador diário e persiste periodicamente em `%APPDATA%\krono\desktop_activity.json`.
- A mesma detecção também alimenta o indicador **"ao vivo"** no cabeçalho do HUD para Claude Desktop, Antigravity e Claude Code.

---

## Cálculo de tempo ativo

Para evitar que uma sessão deixada aberta durante horas de pausa distorça o tempo real de trabalho, o cálculo de `active_seconds` em `src-tauri/src/parsers/mod.rs` funciona assim:

1. Ordena todos os timestamps de eventos dentro da sessão no período filtrado.
2. Soma o intervalo entre eventos consecutivos, aplicando um teto (`MAX_ACTIVE_GAP_SECS = 300`, ou seja, **5 minutos**) por intervalo.
3. Sessões com evento único recebem um piso mínimo de 20 segundos.

---

## Janela flutuante e System Tray

- Definida em `src-tauri/tauri.conf.json` com `decorations: false`, `transparent: true` e `alwaysOnTop: true`.
- O arraste livre é habilitado com o atributo `data-tauri-drag-region` na barra superior e no modo `MiniPill`.
- O ícone na bandeja do Windows (*System Tray*) permite mostrar/ocultar a janela com um clique ou encerrar completamente o processo.
