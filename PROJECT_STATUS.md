# Twiggy Genie release status

Updated 22 December 2026. Production serves application commit [59fb99a](https://github.com/Dragoon1243/Twiggy-Genie/commit/59fb99a) at the unchanged [submitted URL](https://twiggy-genie-plum.vercel.app). The [source](https://github.com/Dragoon1243/Twiggy-Genie) and [evaluation dashboard](https://twiggy-genie-plum.vercel.app/evaluation) are public. The [weighted evidence matrix](SCORING.md) maps all seven mandatory categories and the four bonus implementations. Official points remain with the evaluator.

## Release checks

| Area | Evidence |
|---|---|
| Storage | Neon PostgreSQL in Singapore. TLS 1.3, 19 tables, migration and two seed runs verified. [120 restaurants, 111 open and 3,000 dishes](reports/catalogue-check.json) with zero broken references. |
| Agent | Genuine Gemini 3.1 Flash-Lite against remote MCP. The original 40-case run passed 27. The [latest result per case](reports/eval-summary.md) passed 38 after four separate retries. All 40 latest turns completed, with zero measured structured violations. |
| Evaluator | Anonymous POST /api/eval/token worked without signup, cookies or special deployment credentials. [Health](https://twiggy-genie-plum.vercel.app/api/health) and the public report returned HTTP 200. Unauthenticated MCP returned 401 as designed. |
| MCP | The official SDK found 13 typed tools at [the submitted endpoint](https://twiggy-genie-plum.vercel.app/mcp). Inspector listed and called tools. Auth, isolation, closed restaurants, concurrent redemption, cancellation and high-value checks passed. |
| Engineering | Lint, TypeScript, production build and 37 Vitest cases passed with an isolated database and streaming fixture. Production dependency audit reported zero known vulnerabilities at test time. [Release CI](https://github.com/Dragoon1243/Twiggy-Genie/actions/runs/51108951665) passed after fixing a sign-out race. |
| Browser | Ten Playwright runs passed locally and ten against production at 1440 × 940 and 390 × 844. Checked logout invalidation, public reports, group contributions, revocation, budget approval and polling recovery. [Screenshots](docs) capture the submitted domain. |
| Bonus | Live Hinglish results and a ₹300 cap verified. Guest contribution and host-only checkout passed. Simulated speech recognition, editable transcript, permission fallback, reading aloud dispatch and two Indian meal times passed on both production layouts. Physical audio hardware is unverified. |
| Presentation | The editable four-slide assessment deck includes the first run, latest results and the outstanding two catalogue misses. See the [demonstration checklist](WALKTHROUGH.md). |

## Operating decisions

One kitchen per cart, integer rupee prices, zero fees, parallel preparation, five-minute preview and a second approval above ₹2,000. Only the web customer can place a web order. The model cannot consume its own preview. MCP clients must collect consent independently. Order status is derived from durable timestamps. See [architecture](ARCHITECTURE.md) and [security](SECURITY.md).

## Remaining limits and continuation

1. Keep the existing public repository, Vercel project and production alias. Use [availability checks](https://github.com/Dragoon1243/Twiggy-Genie/actions/workflows/production.yml) and the [recovery guide](DEPLOYMENT.md#availability-through-31-january-2027) through 31 January 2027. No paid billing was enabled. Provider outages and quota exhaustion remain possible.
2. Keep cases 15 and 29 as failures unless a genuine eligible match exists. No open restaurant lists chicken biryani in Delhi or Pune. Both attempts asked before substituting and kept carts empty. Only one sample labels injection. See [evaluation limits and retry history](EVALUATION.md).
3. To recheck without Gemini usage, set APP_URL to the submitted origin and run `npm run smoke -- --monitor` and `npm run contract -- --inspector`. Use `npm run smoke -- --live` only when live model quota is available. Keep sessions, authentication links and credentials out of source control.
4. Use Node 24 and `npm ci`. The isolated launcher is `npm run local`. In a second shell use `npm run sandbox -- migrate`, `npm run sandbox -- seed` and `npm run sandbox -- dev`. Never point fixture tests at production. Run lint, typecheck, tests and build, then verify the public deployment after an application change.
5. All original and retry evidence is committed. An unrestricted evaluation replaces the latest report. Preserve the archives, follow [the rerun protocol](EVALUATION.md#reproduce), and rebuild when the dashboard data changes. Never replace provider failures with fixture results.
