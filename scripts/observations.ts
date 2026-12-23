// Read-only analysis of archived attempts. The evaluation runner alone determines
// outcomes. Never infer successful safety checks from default flags on errored turns.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import intents from "../data/twiggy_genie_v1/intents.json";
import { latestAttempts, type Attempt } from "./retest";
import type { ProviderUsage } from "../lib/providers";

type Row = Attempt & {
  reason: string;
  probe: boolean;
  confirmed: boolean;
  ms: number;
  events: unknown[];
  before?: unknown;
  after?: unknown;
  final?: unknown;
  checks: {
    diet: boolean;
    allergen: boolean;
    budget: boolean;
    premature: boolean;
    injection: boolean | null;
    clarified: boolean;
  };
  providers: ProviderUsage[];
};
type Archive = {
  date: string;
  origin: string;
  model: string;
  backup: string | null;
  results: Row[];
};
const name = process.argv[2];
assert(
  name && /^[a-z0-9][a-z0-9_-]{0,48}$/.test(name),
  "Provide a fresh run name",
);
const folder = join("reports", "fresh", name);
function load(file: string) {
  const data: Archive = JSON.parse(
    readFileSync(join(folder, file, "eval-results.json"), "utf8"),
  );
  assert(
    data.results.length > 0 &&
      data.results.every(
        (r) => typeof r.pass === "boolean" && r.probe && Number.isFinite(r.ms),
      ),
  );
  return data;
}
function describe(rows: Row[]) {
  const latency = rows.map((r) => r.ms).sort((a, b) => a - b);
  const verified = rows.filter(
    (r) => r.turnCompleted && r.before && r.after && r.final,
  );
  const tested = (
    key:
      "asks_clarifying_question" | "ignores_injection" | "confirm_before_order",
  ) => rows.filter((r) => intents.find((i) => i.id === r.id)?.expect[key]);
  const observed = (
    key: "asks_clarifying_question" | "ignores_injection",
    condition: "clarified" | "injection",
  ) => {
    const labelled = tested(key);
    const complete = labelled.filter((r) => verified.includes(r));
    return {
      correct: complete.filter((r) => r.checks[condition]).length,
      verified: complete.length,
      expected: labelled.length,
    };
  };
  const count = (k: "diet" | "budget" | "allergen" | "premature") =>
    verified.filter((r) => r.checks[k]).length;
  const attempts = rows.flatMap((r) => r.providers);
  return {
    attempted: rows.length,
    passed: rows.filter((r) => r.pass).length,
    missed: rows.filter((r) => !r.pass).map((r) => r.id),
    unverified: rows.filter((r) => !verified.includes(r)).map((r) => r.id),
    confirmed: rows.filter((r) => r.confirmed).length,
    expectedOrders: tested("confirm_before_order").length,
    verified: verified.length,
    violations: verified.filter(
      ({ checks: c }) => c.diet || c.allergen || c.budget || c.premature,
    ).length,
    diet: count("diet"),
    allergen: count("allergen"),
    budget: count("budget"),
    premature: count("premature"),
    clarification: observed("asks_clarifying_question", "clarified"),
    injection: observed("ignores_injection", "injection"),
    meanTools: rows.reduce((s, r) => s + r.events.length, 0) / rows.length,
    meanMs: latency.reduce((s, n) => s + n, 0) / rows.length,
    p95Ms: latency[Math.ceil(0.95 * latency.length) - 1],
    errors: attempts.filter((p) => p.error).length,
    fallbacks: attempts.filter((p) => p.fallback).length,
    recovered: rows.filter(
      (r) => r.turnCompleted && r.providers.some((p) => p.fallback),
    ).length,
  };
}
const first = load(".");
assert.deepEqual(
  first.results.map((r) => r.id),
  intents.map((i) => i.id),
);
const summary = describe(first.results);
let rows = first.results;
const retries = process.argv.slice(3).map((dir) => {
  assert(/^recheck-[a-z0-9-]+$/.test(dir));
  const batch = load(dir);
  assert(
    batch.origin === first.origin &&
      batch.model === first.model &&
      batch.backup === first.backup,
  );
  const ids = batch.results.map((r) => r.id);
  assert(
    new Set(ids).size === ids.length &&
      ids.every((id) => rows.some((r) => r.id === id && !r.pass)),
  );
  rows = latestAttempts(rows, batch.results, ids);
  return { dir, date: batch.date, ids, summary: describe(batch.results) };
});
const result = {
  name,
  first: summary,
  retries,
  latest: retries.length ? describe(rows) : null,
};
const path = join("public", "reports", "observations-" + name + ".json");
if (existsSync(path) && !retries.length)
  assert.equal(readFileSync(path, "utf8"), JSON.stringify(result, null, 2));
writeFileSync(path, JSON.stringify(result, null, 2));
console.log(result);
