# Krono

**Krono** é um HUD desktop compacto e flutuante para Windows (construído com **Tauri v2**, **React**, **TypeScript** e **Tailwind CSS v4**) que acompanha, 100% localmente, seu consumo de **tokens**, **custo estimado** e **tempo ativo por projeto** nos agentes **Claude Code**, **Antigravity** e **Claude Desktop**.

---

## Recursos principais

- **Janela flutuante arrastável:** sem barra de título pesada do sistema; clique e arraste livremente pela tela.
- **Modo Mini Barra & Modo Expandido:** alterne com um clique entre uma pílula ultra-compacta (`340 × 52 px`) com telemetria ao vivo e o HUD completo (`392 × 540 px`).
- **Fixar sempre no topo (*Always-on-top*):** mantenha o HUD visível sobre seu editor ou terminal, ou minimize para a bandeja do Windows (*System Tray*).
- **Monitoramento multi-agente 100% local:**
  - **Claude Code:** lê os logs `.jsonl` locais em `~/.claude/projects/` com deduplicação de eventos de streaming, capturando tokens exatos (*input*, *output*, *cache read*, *cache write*), modelo, custo estimado, tempo ativo e projeto (`cwd`).
  - **Antigravity:** lê as transcrições locais em `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl`, extraindo tokens exatos, modelos, custo estimado, tempo ativo e projeto inferido.
  - **Claude Desktop:** monitora em segundo plano o tempo com a janela `Claude.exe` em foco no Windows, persistindo o histórico diário em `%APPDATA%\krono\desktop_activity.json`.
- **Visão por projeto:** ordene projetos por **Tokens**, **Custo** ou **Tempo** e clique em qualquer projeto para inspecionar a composição de tokens e modelos utilizados.
- **Filtros de período:** `Hoje`, `7d`, `30d` e `Tudo`.

---

## Pré-requisitos

- **Windows 10/11** (com WebView2, já incluso no sistema)
- **Node.js** 20+ e **pnpm**
- **Rust** (`rustup` / `cargo`) e **Visual Studio Build Tools (C++)**

---

## Como executar em desenvolvimento

```powershell
# 1. Instalar dependências do frontend
pnpm install

# 2. Gerar ícones (opcional — já incluídos em src-tauri/icons)
node scripts/generate-icons.mjs

# 3. Rodar o app desktop em modo desenvolvimento
pnpm tauri dev
```

## Como gerar o executável (.exe / instalador NSIS)

```powershell
pnpm tauri build
```

O executável será gerado em `src-tauri/target/release/krono.exe` e o instalador em `src-tauri/target/release/bundle/nsis/`.

---

## Estrutura do projeto

```text
krono/
├── docs/
│   ├── ARCHITECTURE.md      # Arquitetura, parsers e cálculo de tempo ativo
│   └── PRICING.md           # Tabela de preços estimados por modelo
├── scripts/
│   └── generate-icons.mjs   # Gerador dos ícones .png e .ico do Krono
├── src/                     # Frontend React + TypeScript + Tailwind v4
│   ├── components/
│   │   ├── MiniPill.tsx     # Modo barra compacta flutuante
│   │   └── ProjectDetail.tsx# Detalhamento de tokens e modelos por projeto
│   ├── lib/
│   │   ├── format.ts        # Formatadores de tokens, USD e duração
│   │   └── tauri.ts         # Ponte tipada com comandos IPC do Tauri
│   ├── App.tsx              # HUD principal
│   ├── index.css            # Tokens visuais (Obsidian Instrument)
│   └── types.ts             # Contratos TypeScript
└── src-tauri/               # Backend nativo em Rust (Tauri v2)
    ├── capabilities/        # Permissões de janela do Tauri
    ├── icons/               # Ícones do aplicativo e da bandeja
    └── src/
        ├── lib.rs           # Comandos Tauri e System Tray
        ├── models.rs        # Estruturas de telemetria
        ├── pricing.rs       # Estimativa de custo por modelo
        └── parsers/
            ├── mod.rs           # Agregação por agente e projeto
            ├── claude_code.rs   # Parser de logs do Claude Code
            ├── antigravity.rs   # Parser de transcrições do Antigravity
            └── claude_desktop.rs# Rastreador de janela ativa (Windows API)
```

---

## Documentação adicional

- [Arquitetura e funcionamento interno](docs/ARCHITECTURE.md)
- [Tabela de estimativa de custos](docs/PRICING.md)

---

## Padrão de commits

Este repositório adota [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` novas funcionalidades
- `fix:` correções de bugs
- `docs:` documentação
- `chore:` manutenção, build e dependências
- `refactor:` refatoração sem mudança de comportamento
