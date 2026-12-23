import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { check, Fault } from "./policy";

export type ProviderID = "gemini" | "groq" | "openrouter";
export type ProviderUsage = {
  provider: ProviderID;
  model: string;
  fallback: boolean;
  ms: number;
  error?: string;
  input?: number;
  output?: number;
};
type Target = { provider: ProviderID; model: string; apiKey: string };
export function primary(): Target | undefined {
  const provider = process.env.LLM_PRIMARY_PROVIDER || process.env.LLM_PROVIDER;
  const model = process.env.LLM_PRIMARY_MODEL || process.env.LLM_MODEL;
  const legacy = process.env.LLM_API_KEY;
  // A newly selected Groq model must never receive a Gemini key.
  const apiKey =
    provider === "groq"
      ? process.env.GROQ_API_KEY ||
        (process.env.LLM_PROVIDER === "groq" ? legacy : undefined)
      : legacy;
  if (
    !model ||
    !apiKey ||
    (provider !== "gemini" && provider !== "groq" && provider !== "openrouter")
  )
    return;
  return { provider, model, apiKey };
}
export function fallback(): Target | undefined {
  const model = process.env.LLM_FALLBACK_MODEL;
  const apiKey = process.env.GROQ_API_KEY;
  if (
    primary()?.provider === "gemini" &&
    process.env.LLM_FALLBACK_PROVIDER === "groq" &&
    model &&
    apiKey
  )
    return { provider: "groq", model, apiKey };
}
export function provider(target = primary()) {
  check(
    target,
    "SETUP",
    "Live Genie needs a server-side model and API key. Explore the menu to order directly.",
    503,
  );
  const { provider: name, model, apiKey } = target;
  switch (name) {
    case "groq":
      return createGroq({ apiKey })(model);
    case "gemini":
      return createGoogleGenerativeAI({ apiKey })(model);
    case "openrouter":
      return createOpenAICompatible({
        name: "openrouter",
        baseURL: "https://openrouter.ai/api/v1",
        apiKey,
      })(model);
  }
}
export const unavailable =
  "Genie is temporarily unavailable. Check your cart before retrying or use Explore to order manually.";
export function providerFailure(error: unknown): string {
  let cause = error;
  for (let depth = 0; depth < 5 && cause; depth++) {
    if (cause instanceof Fault) return cause.code;
    const item = cause as {
      statusCode?: number;
      lastError?: unknown;
      cause?: unknown;
      name?: string;
      code?: string;
      isRetryable?: boolean;
    };
    if (Number.isInteger(item.statusCode))
      return "MODEL_HTTP_" + item.statusCode;
    if (item.name === "TimeoutError" || item.name === "AbortError")
      return "MODEL_TIMEOUT";
    if (
      item.isRetryable ||
      /^(ECONNRESET|ETIMEDOUT|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|UND_ERR_SOCKET)$/.test(
        item.code ?? "",
      )
    )
      return "MODEL_NETWORK";
    cause = item.lastError ?? item.cause;
  }
  return "MODEL";
}
export const retryable = (code: string) =>
  /^MODEL_(TIMEOUT|NETWORK|HTTP_(408|429|5\d\d))$/.test(code);
