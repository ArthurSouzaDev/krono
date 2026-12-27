# Tabela de Estimativa de Custos

O Krono calcula o **custo equivalente em API (USD)** — com conversão opcional para **BRL (R$)** configurável no painel *Configurações* — com base nos tokens registrados nos logs locais de cada agente.

A tabela está centralizada em [`src-tauri/src/pricing.rs`](../src-tauri/src/pricing.rs).

---

## Tarifas atuais (USD por 1 milhão de tokens)

| Família / Match de modelo | Input | Output | Cache Read | Cache Write |
| --- | ---: | ---: | ---: | ---: |
| Claude Opus (`*opus*`) | \$15.00 | \$75.00 | \$1.50 | \$18.75 |
| Claude Sonnet (`*sonnet*`) | \$3.00 | \$15.00 | \$0.30 | \$3.75 |
| Claude Haiku (`*haiku*`) | \$0.80 | \$4.00 | \$0.08 | \$1.00 |
| OpenAI / Codex (`codex`, `gpt-5`, `gpt-4.1`, `o3`) | \$2.00 | \$8.00 | \$0.50 | \$2.00 |
| OpenAI Mini (`o4-mini`, `gpt-4.1-mini`, `gpt-5-mini`) | \$1.10 | \$4.40 | \$0.275 | \$1.10 |
| Gemini Flash Lite / Helium | \$0.10 | \$0.40 | \$0.025 | \$0.10 |
| Gemini Flash / Neon | \$0.30 | \$2.50 | \$0.075 | \$0.30 |
| Gemini Pro / Carbon / Hydrogen | \$1.25 | \$10.00 | \$0.3125 | \$1.25 |
| Fallback genérico | \$1.00 | \$5.00 | \$0.25 | \$1.25 |
