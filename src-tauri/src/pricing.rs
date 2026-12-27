use crate::models::TokenBreakdown;

/// USD per 1,000,000 tokens.
#[derive(Debug, Clone, Copy)]
pub struct ModelRates {
    pub input_per_m: f64,
    pub output_per_m: f64,
    pub cache_read_per_m: f64,
    pub cache_write_per_m: f64,
}

/// Returns estimated API-equivalent rates for a model identifier.
/// Prices are based on public list rates and intended for cost estimation.
pub fn rates_for_model(model: &str) -> ModelRates {
    let m = model.to_lowercase();

    // Anthropic Claude family
    if m.contains("opus") {
        return ModelRates {
            input_per_m: 15.0,
            output_per_m: 75.0,
            cache_read_per_m: 1.50,
            cache_write_per_m: 18.75,
        };
    }
    if m.contains("sonnet") {
        return ModelRates {
            input_per_m: 3.0,
            output_per_m: 15.0,
            cache_read_per_m: 0.30,
            cache_write_per_m: 3.75,
        };
    }
    if m.contains("haiku") {
        return ModelRates {
            input_per_m: 0.80,
            output_per_m: 4.0,
            cache_read_per_m: 0.08,
            cache_write_per_m: 1.0,
        };
    }

    // OpenAI / Codex CLI family
    if m.contains("o4-mini") || m.contains("gpt-4.1-mini") || m.contains("gpt-5-mini") {
        return ModelRates {
            input_per_m: 1.10,
            output_per_m: 4.40,
            cache_read_per_m: 0.275,
            cache_write_per_m: 1.10,
        };
    }
    if m.contains("codex") || m.contains("gpt-5") || m.contains("gpt-4.1") || m.contains("o3") {
        return ModelRates {
            input_per_m: 2.0,
            output_per_m: 8.0,
            cache_read_per_m: 0.50,
            cache_write_per_m: 2.0,
        };
    }

    // Google Gemini / Antigravity family
    if m.contains("flash-lite") || m.contains("flash_lite") || m.contains("helium") {
        return ModelRates {
            input_per_m: 0.10,
            output_per_m: 0.40,
            cache_read_per_m: 0.025,
            cache_write_per_m: 0.10,
        };
    }
    if m.contains("flash") || m.contains("neon") {
        return ModelRates {
            input_per_m: 0.30,
            output_per_m: 2.50,
            cache_read_per_m: 0.075,
            cache_write_per_m: 0.30,
        };
    }
    if m.contains("pro") || m.contains("carbon") || m.contains("hydrogen") || m.contains("gemini") {
        return ModelRates {
            input_per_m: 1.25,
            output_per_m: 10.0,
            cache_read_per_m: 0.3125,
            cache_write_per_m: 1.25,
        };
    }

    // Conservative fallback
    ModelRates {
        input_per_m: 1.0,
        output_per_m: 5.0,
        cache_read_per_m: 0.25,
        cache_write_per_m: 1.25,
    }
}

pub fn estimate_cost_usd(model: &str, tokens: &TokenBreakdown) -> f64 {
    let r = rates_for_model(model);
    let m = 1_000_000.0;
    (tokens.input as f64 / m) * r.input_per_m
        + (tokens.output as f64 / m) * r.output_per_m
        + (tokens.cache_read as f64 / m) * r.cache_read_per_m
        + (tokens.cache_write as f64 / m) * r.cache_write_per_m
}
