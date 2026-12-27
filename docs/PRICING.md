# Tabela de Estimativa de Custos

O Krono calcula o **custo equivalente em API (USD)** com base nos tokens registrados nos logs locais de cada agente. Caso você utilize planos por assinatura (como Claude Pro/Max ou planos do Antigravity), esse valor serve como referência do volume consumido em preço de tabela de API.

A tabela está centralizada em [`src-tauri/src/pricing.rs`](../src-tauri/src/pricing.rs) e pode ser ajustada facilmente conforme novos modelos ou preços forem publicados.

---

## Tarifas atuais (USD por 1 milhão de tokens)

| Família / Match de modelo | Input | Output | Cache Read | Cache Write |
| --- | ---: | ---: | ---: | ---: |
| Claude Opus (`*opus*`) | \$15.00 | \$75.00 | \$1.50 | \$18.75 |
| Claude Sonnet (`*sonnet*`) | \$3.00 | \$15.00 | \$0.30 | \$3.75 |
| Claude Haiku (`*haiku*`) | \$0.80 | \$4.00 | \$0.08 | \$1.00 |
| Gemini Flash Lite / Helium | \$0.10 | \$0.40 | \$0.025 | \$0.10 |
| Gemini Flash / Neon | \$0.30 | \$2.50 | \$0.075 | \$0.30 |
| Gemini Pro / Carbon / Hydrogen | \$1.25 | \$10.00 | \$0.3125 | \$1.25 |
| Fallback genérico | \$1.00 | \$5.00 | \$0.25 | \$1.25 |

---

## Fórmula

Para cada chamada de modelo registrada:

```text
custo_usd = (input / 1_000_000) * input_per_m
          + (output / 1_000_000) * output_per_m
          + (cache_read / 1_000_000) * cache_read_per_m
          + (cache_write / 1_000_000) * cache_write_per_m
```
