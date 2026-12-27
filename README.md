<p align="center">
  <img src="assets/krono-logo.svg" alt="Krono Logo" width="88" height="88" />
</p>

<h1 align="center">Krono</h1>

<p align="center">
  <strong>HUD desktop compacto e 100% local para acompanhar tokens, custo estimado e tempo ativo nos seus agentes de IA.</strong>
</p>

<p align="center">
  <a href="https://github.com/ArthurSouzaDev/krono/releases/latest">Baixar .exe (Windows)</a> ·
  <a href="docs/ARCHITECTURE.md">Arquitetura</a> ·
  <a href="docs/PRICING.md">Tabela de Custos</a>
</p>

---

## Para que serve

O **Krono** é um painel flutuante leve para Windows (construído com **Tauri v2**, **Rust**, **React** e **Tailwind CSS v4**) feito para desenvolvedores que usam múltiplos agentes de IA ao longo do dia e querem visibilidade imediata sem abrir dashboards pesados no navegador.

Com ele você acompanha em tempo real:

- **Consumo por projeto e por sessão:** clique em qualquer projeto ou sessão para ver exatamente **quanto cada agente gastou** (tokens, custo estimado, participação `%`, composição `Input / Output / Cache` e modelos usados).
- **Múltiplas ferramentas de IA conectáveis (6 integrações):**
  - **Claude Code:** lê logs `.jsonl` em `~/.claude/projects/` (tokens exatos com deduplicação de streaming, custo e projeto).
  - **Antigravity:** lê transcrições em `~/.gemini/antigravity/brain/<id>/.system_generated/logs/transcript.jsonl`.
  - **Claude Desktop:** monitora o tempo em foco da janela `Claude.exe`.
  - **Codex CLI:** lê sessões `.jsonl` em `~/.codex/sessions/`.
  - **Gemini CLI:** lê históricos JSON em `~/.gemini/tmp/`.
  - **Cursor:** monitora o tempo em foco da janela `Cursor.exe`.
- **HUD feito para ficar na tela o dia todo:**
  - **Modo Mini Barra** (`348 × 52 px`) e **Modo Expandido** (`404 × 560 px`);
  - **Posição configurável:** modo **Flutuante** (arraste livre) ou **fixo** no **Centro Superior** ou em qualquer um dos **4 cantos** da tela;
  - **Multi-monitor:** detecção automática de telas com mapa visual proporcional, resolução, escala DPI e fallback seguro;
  - **Customização:** cantos arredondados ou quadrados, modo transparente com ajuste de opacidade (`35%`–`100%`), 5 cores de acento, moeda `USD ($)` / `BRL (R$)` e intervalo de atualização.

---

## O que o Krono NÃO é

Para deixar as expectativas claras desde o início:

- **Não é uma fatura oficial nem substitui o billing dos provedores:** os custos exibidos são **estimativas equivalentes a preços de API** calculadas localmente a partir dos tokens gravados nos logs (veja [`docs/PRICING.md`](docs/PRICING.md)). Se você usa planos por assinatura (Claude Pro/Max, planos do Antigravity etc.), o valor serve como referência de consumo, não como cobrança real.
- **Não consulta saldo/cota restante da nuvem:** ferramentas por assinatura não expõem API pública de créditos restantes, então o Krono mede apenas o que está registrado localmente na sua máquina.
- **Não lê tokens do Claude Desktop nem do Cursor:** esses aplicativos não gravam contagem de tokens em logs locais acessíveis — para eles, o Krono mede exclusivamente o **tempo ativo de janela em foco**.
- **Não envia nada para a internet:** zero telemetria, zero servidor externo, zero login ou chave de API obrigatória. O Krono **apenas lê** os logs locais do seu perfil de usuário e grava suas preferências em `%APPDATA%\krono\`.
- **Não interfere nos agentes:** ele nunca altera, intercepta ou consome tokens das suas sessões de IA.

---

## Como instalar (Windows 10/11)

Acesse a página de [**Releases no GitHub**](https://github.com/ArthurSouzaDev/krono/releases/latest) e escolha uma das duas opções:

### Opção 1 — Instalador recomendado (`Krono_0.1.0_x64-setup.exe`)
1. Baixe `Krono_0.1.0_x64-setup.exe` na aba **Releases**.
2. Execute o instalador para instalar o Krono e criar o atalho no Menu Iniciar.
3. Abra o **Krono** — ele detecta automaticamente os logs das ferramentas instaladas no seu usuário.

### Opção 2 — Executável portátil (`krono.exe`)
1. Baixe `krono.exe` na aba **Releases**.
2. Coloque em qualquer pasta do seu PC e dê duplo clique (não requer instalação).

> **Nota sobre o Windows SmartScreen:** como o executável é open-source e não possui certificado digital pago (*code signing*), o Windows Defender SmartScreen pode exibir um aviso na primeira execução. Clique em **Mais informações → Executar assim mesmo**.

---

## Compilar a partir do código-fonte

### Pré-requisitos
- **Windows 10/11** (com WebView2, já incluso no sistema)
- **Node.js** 20+ e **pnpm**
- **Rust** (`rustup` / `cargo`) e **Visual Studio Build Tools (C++)**

### Comandos

```powershell
# 1. Clonar o repositório
git clone https://github.com/ArthurSouzaDev/krono.git
cd krono

# 2. Instalar dependências
pnpm install

# 3. Rodar em modo desenvolvimento
pnpm tauri dev

# 4. Gerar o .exe portátil e o instalador NSIS
pnpm tauri build
```

Os binários gerados ficam em:
- Portátil: `src-tauri/target/release/krono.exe`
- Instalador: `src-tauri/target/release/bundle/nsis/Krono_0.1.0_x64-setup.exe`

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
