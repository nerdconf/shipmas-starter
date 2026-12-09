const DEFAULT_NEBIUS_BASE_URL = "https://api.tokenfactory.nebius.com/v1";
const DEFAULT_TIMEOUT_MS = 12000;

const DEFAULT_SYSTEM_PROMPT = [
  "You are a concise, helpful consumer AI agent running over iMessage.",
  "Finish the user's request directly in 1 to 3 crisp sentences.",
  "Never ask the user to download an app or create an account.",
].join(" ");

const PLACEHOLDER_VALUES = new Set([
  "your-nebius-api-key",
  "your-active-nebius-model-id",
  "your-openai-api-key",
]);

function cleanEnvValue(raw) {
  const val = (raw || "").trim();
  return PLACEHOLDER_VALUES.has(val) ? "" : val;
}

export function resolveLlmConfig(env = process.env) {
  const nebiusKey = cleanEnvValue(env.NEBIUS_API_KEY);
  const openaiKey = cleanEnvValue(env.OPENAI_API_KEY);
  const apiKey = nebiusKey || openaiKey;
  const usingNebius = Boolean(nebiusKey);

  const baseUrl = (
    usingNebius
      ? env.NEBIUS_BASE_URL || DEFAULT_NEBIUS_BASE_URL
      : env.OPENAI_BASE_URL || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");

  const model =
    cleanEnvValue(env.NEBIUS_MODEL_ID) ||
    cleanEnvValue(env.NEBIUS_MODEL) ||
    cleanEnvValue(env.OPENAI_MODEL) ||
    "";

  return {
    apiKey,
    baseUrl,
    model,
    provider: usingNebius ? "nebius-token-factory" : openaiKey ? "openai" : "local-stub",
  };
}

export async function completeWithLlm(userText, { systemPrompt = DEFAULT_SYSTEM_PROMPT, env = process.env, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const started = performance.now();
  const config = resolveLlmConfig(env);
  const cleanPrompt = String(userText || "").trim();

  if (!config.apiKey || !config.model) {
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    return {
      text: `Ready on iMessage. Received: "${cleanPrompt || "START"}". Set NEBIUS_API_KEY and NEBIUS_MODEL_ID in .env to enable live open-model replies.`,
      model: config.model || "unconfigured (set NEBIUS_MODEL_ID)",
      provider: "local-stub",
      latencyMs,
      tokensPerSec: null,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.3,
        max_tokens: 280,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: cleanPrompt || "START" },
        ],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "");
      throw new Error(`LLM HTTP ${response.status}: ${errorBody.slice(0, 160)}`);
    }

    const data = await response.json();
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    const text =
      data?.choices?.[0]?.message?.content?.trim() ||
      "Got your message. Ask me a specific question and I will handle it right away.";
    const completionTokens = Number(data?.usage?.completion_tokens || 0);
    const tokensPerSec =
      completionTokens > 0 ? Number(((completionTokens / latencyMs) * 1000).toFixed(1)) : null;

    return {
      text,
      model: data?.model || config.model,
      provider: config.provider,
      latencyMs,
      tokensPerSec,
    };
  } catch (err) {
    const latencyMs = Math.max(1, Math.round(performance.now() - started));
    const timedOut = err?.name === "AbortError";
    return {
      text: timedOut
        ? "That took too long on our end. Reply with a shorter request and I will run it right away."
        : "I hit a temporary backend error. Text again in a moment and I will finish your request.",
      model: config.model,
      provider: config.provider,
      latencyMs,
      tokensPerSec: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}
