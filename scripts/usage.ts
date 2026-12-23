import type { ProviderUsage } from "../lib/providers";
export function breakdown(attempts: ProviderUsage[]) {
  const keys = [...new Set(attempts.map((a) => a.provider + "/" + a.model))];
  return keys.map((key) => {
    const rows = attempts.filter((a) => a.provider + "/" + a.model === key);
    const groq = rows[0].provider === "groq";
    const pi = groq ? process.env.GROQ_PRICE_INPUT : process.env.PRICE_INPUT;
    const po = groq ? process.env.GROQ_PRICE_OUTPUT : process.env.PRICE_OUTPUT;
    const costKnown =
      !!pi &&
      !!po &&
      [pi, po].every((v) => Number.isFinite(Number(v)) && Number(v) >= 0);
    const sum = (field: "input" | "output") =>
      rows.reduce((v, r) => v + (r[field] ?? 0), 0);
    const input = sum("input"),
      output = sum("output");
    const missing = rows.filter(
      (r) => r.error || r.input === undefined || r.output === undefined,
    ).length;
    const priced =
      costKnown &&
      rows.some((r) => r.input !== undefined || r.output !== undefined)
        ? (input * Number(pi) + output * Number(po)) / 1e6
        : null;
    return {
      key,
      attempts: rows.length,
      failures: rows.filter((r) => r.error).length,
      fallbacks: rows.filter((r) => r.fallback).length,
      incompleteUsage: missing,
      reportedInputTokens: input,
      reportedOutputTokens: output,
      ratesPerMillion: costKnown
        ? { input: Number(pi), output: Number(po) }
        : null,
      reportedEstimateUSD: priced,
      estimatedUSD: missing ? null : priced,
    };
  });
}
