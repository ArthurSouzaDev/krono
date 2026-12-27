# Krono

**Krono** é um HUD desktop compacto e flutuante para Windows (construído com **Tauri v2**, **React**, **TypeScript** e **Tailwind CSS v4**) que acompanha, 100% localmente, seu consumo de **tokens**, **custo estimado** e **tempo ativo por projeto e por sessão** em múltiplas ferramentas de IA.

---

## Recursos principais

- **Janela flutuante arrastável:** sem barra de título pesada do sistema; clique e arraste livremente pela tela.
- **Modo Mini Barra & Modo Expandido:** alterne com um clique entre uma pílula ultra-compacta (`348 × 52 px`) e o HUD completo (`404 × 560 px`).
- **Fixar sempre no topo (*Always-on-top*) e System Tray:** mantenha o HUD visível sobre seu editor/terminal ou minimize para a bandeja do Windows.
- **6 ferramentas de IA conectáveis (com detecção automática e caminho customizável):**
  - **Claude Code:** logs `.jsonl` em `~/.claude/projects/` (tokens exatos, cache, custo e projeto).
  - **Antigravity:** transcrições em `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl`.
  - **Claude Desktop:** rastreamento em tempo real da janela `Claude.exe` no Windows.
  - **Codex CLI:** sessões `.jsonl` em `~/.codex/sessions/`.
  - **Gemini CLI:** históricos JSON em `~/.gemini/tmp/`.
  - **Cursor:** rastreamento em tempo real da janela `Cursor.exe` no Windows.
- **Inspeção por sessão e por projeto:** clique em qualquer **sessão** (ou projeto) para ver exatamente **quanto cada agente gastou** (tokens, custo, participação percentual, composição de cache e modelos utilizados).
- **Customização completa (salva em `%APPDATA%\krono\settings.json`):**
  - **Multi-monitor:** detecção automática de monitores com mapa espacial proporcional, resolução, escala DPI (`%`), posição relativa (`Principal`, `Esquerda`, `Direita`, `Acima`, `Abaixo`) e fallback seguro caso um monitor seja desconectado;
  - **Posição na tela:** modo **Flutuante** (arraste livre) ou **fixo** no **Centro Superior** ou em qualquer um dos **4 cantos** (respeitando a barra de tarefas do Windows, inclusive ao alternar para a Mini Barra);
  - **Formato dos cantos:** **Arredondado** ou **Quadrado**;
  - **Modo transparente:** toggle de transparência + slider de opacidade (`35%` a `100%`);
  - **Cor de acento:** Signal Amber, Emerald, Electric Cyan, Crimson, Pure Chalk;
  - **Moeda de exibição:** `USD $` ou `BRL R$` com cotação editável;
  - **Intervalo de atualização:** `3s`, `5s`, `15s`, `30s`;
  - Ativar/desativar cada ferramenta e sobrescrever a pasta de logs local.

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

# 2. Rodar o app desktop em modo desenvolvimento
pnpm tauri dev
```

## Como gerar o executável (.exe / instalador NSIS)

```powershell
pnpm tauri build
```

O executável será gerado em `src-tauri/target/release/krono.exe` e o instalador em `src-tauri/target/release/bundle/nsis/`.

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
