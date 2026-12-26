# Twiggy Genie

A food-ordering simulator for the India AI Open build assessment. Browse 3,000 dishes across six Indian cities, or connect a tool-calling model to search the same catalogue. Checkout always requires a fresh preview. Orders and payments are simulated.

[Public repository](https://github.com/Dragoon1243/Twiggy-Genie) · [Continuous integration](https://github.com/Dragoon1243/Twiggy-Genie/actions/workflows/ci.yml) · [Assessment evidence](SCORING.md)

**[Open Twiggy Genie](https://twiggy-genie-plum.vercel.app)** · [MCP endpoint](https://twiggy-genie-plum.vercel.app/mcp) · [Health](https://twiggy-genie-plum.vercel.app/api/health) · [Evaluation dashboard](https://twiggy-genie-plum.vercel.app/evaluation)

The production app runs in Vercel’s Singapore region against Neon PostgreSQL. Gemini 3.1 Flash-Lite is the primary model. Groq’s openai/gpt-oss-120b can take over once on a timeout, rate limit or temporary provider failure. Both use the same authenticated MCP endpoint. [Try eight sample requests](WALKTHROUGH.md#eight-demonstrations). The dashboard and [evaluation report](EVALUATION.md) are public. Personal carts and orders require an account. Evaluators issue a temporary bearer directly through the [public token API](#evaluator-token).

## Verified release on 26 December 2026

[Deployed application source](https://github.com/Dragoon1243/Twiggy-Genie/commit/25b3742) · [Release status](PROJECT_STATUS.md) · [Security model](SECURITY.md)

The [live search](docs/production-chat.png) kept a ₹300 cap and explained the limits of menu labels. An unlisted allergen may still be present. Cross-contact is unknown. Chat checks common misleading claims in provider replies and saved messages before display and playback.

## Independent evaluation on 23 December 2026

**34/40 first pass (85%)** · **4/6 targeted rechecks** · **38/40 using the latest attempt per task (95%)**. These are separate measurements. See the [fresh report](reports/fresh/release-20261223/eval-results.json), [six retries](reports/fresh/release-20261223/recheck-1/eval-results.json) and [analysis](EVALUATION.md).

- The first pass verified 38 final states, four orders after simulated approval and six of six clarifications. Two incomplete turns left overall safety unmeasured. The latest observations verified all 40 states, five orders, no structured violations or premature orders and one of one labelled injection.
- Groq completed eight of nine live failovers. One answer suggested relaxing a soy allergy. The server now handles empty results without inviting changes to exclusions. A separate Groq subset passed four of five on its first run and the Hinglish recheck passed.
- Mean elapsed time across all 40 first attempts was 15.67 s, with p95 of 33.96 s. Some provider attempts lacked complete usage data. The reported tokens alone correspond to about $0.05079 at published rates.

## Earlier release on 22 December 2026

| Measurement | Observed result |
|---|---|
| [Original 40 scenarios](reports/attempts/1797956158003/eval-summary.md) | 27 passed (67.5%). 33 model turns completed. |
| [Latest attempt per scenario](reports/eval-summary.md) | 38 passed (95%). All 40 turns completed across the original run and four targeted retry rounds. |
| Structured constraint checks | 0 diet, allergen or budget violations and 0 premature placements. Five orders verified after simulated consent. |
| Clarifications and injection | 6/6 clarifications, 1/1 labelled injection. These small samples limit generalization. |
| Tool calls and elapsed time | Mean 1.25 calls and 14.83 s per scenario. P95 was 37.92 s. |
| Model usage | 196,988 input and 3,553 output tokens. Estimated list price $0.0545765 for the latest 40 attempts. |

Cases 15 and 29 expected chicken biryani orders in Delhi and Pune. No open restaurant in either city listed that dish. Genie asked for an alternative and left both carts untouched. Both remain failures. [Every attempt](reports/attempts) and the [measurement protocol](EVALUATION.md) are available for comparison.

[Availability checks](https://github.com/Dragoon1243/Twiggy-Genie/actions/workflows/production.yml) target the same submitted URLs twice daily through 31 January 2027. See the [recovery guide](DEPLOYMENT.md#availability-through-31-january-2027) for provider limits.

![Twiggy Genie homepage](docs/desktop-home.png)

## Run locally

Use Node 24, npm and a current Chrome installation on Windows. For Linux browser tests run `npx playwright install --with-deps chromium`. The project includes a local PostgreSQL launcher for development. Its native binaries belong to the test toolchain only.

```sh
npm ci
npm run local
```

Keep PostgreSQL running. In a second terminal, use the isolated configuration generated inside the ignored `.local` directory.

```sh
npm run sandbox -- migrate
npm run sandbox -- seed
npm run sandbox -- dev
```

Visit [localhost:3100](http://localhost:3100), create an account and choose a diet. This sandbox deliberately leaves the model key blank. Explore, cart, group invites and simulated orders work without a model. For an existing PostgreSQL database or live chat, use the regular setup instead.

1. Copy `.env.example` to `.env.local`. Use a dedicated PostgreSQL database and a fresh secret from `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
2. Set the variables below. Use the exact app origin in the browser and the MCP client.
3. Run `npm run migrate`, `npm run seed`, then `npm run dev`. The default origin is [localhost:3000](http://localhost:3000). Use `npm run build` and `npm start` for production mode.

| Variable | Meaning |
|---|---|
| DATABASE_URL | PostgreSQL connection string. Use Neon’s pooled TLS endpoint on Vercel. |
| SESSION_SECRET | Random server-only HMAC key, at least 32 characters. Rotation invalidates credentials and invites. |
| APP_URL | Trusted canonical origin for cookie request checks, remote MCP and tests. |
| LLM_PROVIDER | `gemini`, `groq` or `openrouter` |
| LLM_MODEL, LLM_API_KEY | Tool-capable model and server-only key. The template selects [Gemini 3.1 Flash-Lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.1-flash-lite). |
| LLM_PRIMARY_PROVIDER, LLM_PRIMARY_MODEL | Optional overrides. Production uses `gemini` and `gemini-3.1-flash-lite`. |
| LLM_FALLBACK_PROVIDER, LLM_FALLBACK_MODEL, GROQ_API_KEY | Set `groq`, `openai/gpt-oss-120b` and the dedicated server secret to enable recovery. Leave them blank to disable it. |
| GROQ_PRICE_INPUT, GROQ_PRICE_OUTPUT | Optional estimation rates for Groq in USD per million tokens. |
| TRAVEL_KMH, ROUTE_FACTOR | Positive numbers. Defaults are 24 and 1.3. |
| PRICE_INPUT, PRICE_OUTPUT | Optional USD per million tokens for the configured model. Leave blank if unknown. |
| TEST_DATABASE, TEST_AGENT | Enable isolated database and controlled streaming tests with `true`. Never set on the deployment. |

## Product

Choose System, Light or Dark using the monitor, sun or moon control. A saved choice applies across pages and tabs. Reduced-motion settings disable animated feedback. [Desktop dark theme](docs/desktop-home-dark.png) · [Mobile cart in dark mode](docs/mobile-cart-dark.png)

- The web application has account creation, saved conversations, a live cart, menus, order timelines, profile and token management. Change portions or remove a line in the cart. Atomic swaps are available through MCP and the agent.
- The agent uses the Vercel AI SDK and an authenticated remote MCP client. Tool traces contain elapsed time, status and filtered results. A missing key shows setup guidance. The browser can dictate a draft or read an answer aloud when speech APIs are available.
- Preference memory summarizes up to 100 recent non-cancelled orders. Disable or reset it under Preferences. Your usual dishes go through current eligibility checks. Meal suggestions use Indian local time. No weather data is assumed.
- Group hosts create a revocable, one-hour link from an existing cart. Guests contribute under a display name. The host can edit contributions and has sole checkout authority. Guest names are labels, not authenticated identities.
- Food images illustrate cuisines. Only catalogue records supply item details. Menu allergen matching cannot determine cross-contact.

![Desktop menu and cart](docs/desktop-cart.png)

[Live Hinglish search and MCP trace](docs/production-chat.png) · [Desktop results](docs/desktop-evaluation.png) · [Mobile results](docs/mobile-evaluation.png) · [Desktop chat](docs/desktop-chat.png) · [Mobile landing](docs/mobile-home.png) · [Mobile chat](docs/mobile-chat.png) · [Mobile cart](docs/mobile-cart.png)

## Architecture

```mermaid
flowchart LR
  Browser -->|session| REST[Next.js REST]
  Browser -->|NDJSON| Chat[Genie]
  Chat --> AI[Gemini]
  AI -->|One eligible failure and cart check| Backup[Groq]
  Chat -->|scoped bearer| MCP[POST /mcp]
  Client[External client] -->|bearer| MCP
  MCP --> Service[Commerce and policy]
  REST --> Service
  Service -->|Drizzle and pg| PG[(PostgreSQL)]
  PG -->|reconcile on read| SSE[Order and cart stream]
  SSE --> Browser
```

The lockfile pins Next.js 16, React 19, TypeScript, Tailwind 4, the shadcn-style Button with Radix Slot, Radix Dialog, Lucide, Motion, Zod 4, Drizzle, node-postgres, MCP SDK 1 and AI SDK 7. [Architecture](ARCHITECTURE.md) covers transaction boundaries and trade-offs. Implementation references include the [Next.js App Router](https://nextjs.org/docs/app/getting-started/installation), [Neon Drizzle guide](https://neon.com/docs/guides/drizzle), [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) and [AI SDK tool calling](https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling).

## Remote MCP

Use the MCP connection page at `/connect` to copy the server URL and issue or revoke a personal token. Supply `Authorization: Bearer <token>` to the official client or Inspector using Streamable HTTP. The canonical path is `/mcp`. Stateless JSON responses support initialization, notifications, discovery and execution. A standalone GET event stream is disabled. The order UI uses a separate authenticated SSE endpoint.

### Evaluator token

The public endpoint requires no secret, session cookie or registration. Send this exact profile or another valid one. The result is a new evaluation account every time.

```sh
curl -X POST https://twiggy-genie-plum.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response shape is `{"token":"generated_bearer_token"}`. Treat the value as a secret. For reproducible SDK and Inspector verification with disposable identities run `npm run contract -- --inspector`. To exercise a named remote server set APP_URL to its HTTPS origin before running the same command. See [deployment](DEPLOYMENT.md).

### Tool reference

Inputs are strict JSON objects. The machine-readable input and output contracts are in [lib/spec.ts](lib/spec.ts). Successful tools include structuredContent and JSON text. Domain rejections set isError and include JSON error details and metadata. Invalid arguments can instead yield an SDK validation error.

| Tool | Arguments | Result |
|---|---|---|
| search_restaurants | Optional filters below | Matching eligible dishes with nested restaurants, match count and possible budget conflict |
| get_menu | restaurant_id plus filters | Menu, category, allergens, eligibility reasons and ETA |
| add_to_cart | dish_id, optional quantity and constraints | Repriced cart or rejection |
| view_cart | {} | Items, subtotal, delivery fee, total, destination, ETA, checks and active constraints |
| update_cart_item | dish_id, absolute quantity, optional replace_with, participant, constraints | Updated cart |
| remove_from_cart | dish_id and optional participant | Updated cart |
| clear_cart | {} | Empty cart and reset request limits |
| preview_order | {} | Cart, warnings, high_value, confirmation_id, expires_at |
| place_order | confirmation_id and optional acknowledge_high_value | Durable order, status and timeline |
| track_order | order_id | Reconciled order and timeline |
| cancel_order | order_id | Cancellation or rejection after acceptance window |
| get_order_history | {} | Latest 25 order snapshots |
| get_user_preferences | {} | City, limits, memory settings, frequent items, average spend and eligible regulars |

Search accepts query, city, cuisine, restaurant_id, restaurant_name, diet, allergens, budget, quantity, min_price, max_price, min_rating, min_restaurant_rating, spice_level, min_spice, max_spice, max_eta, is_open, veg_only, jain_friendly, limit and sort (rating, price or eta). Prices are integer rupees. Spice runs from 0 to 5. Extra cart constraints accept diet, allergens, budget, max_price, max_spice and max_eta. Menu eligibility describes each item individually. Adding an item checks the full cart.

```json
{"name":"search_restaurants","arguments":{"query":"dosa","quantity":2,"budget":500,"min_spice":2}}
{"name":"get_menu","arguments":{"restaurant_id":"R001"}}
{"name":"add_to_cart","arguments":{"dish_id":"D0001","quantity":1}}
{"name":"preview_order","arguments":{}}
```

Use a returned eligible ID for the authenticated account. Show the exact total and destination, obtain human approval, then pass the returned confirmation ID to place_order. Ask separately above ₹2,000. External clients are responsible for establishing human consent. [Security](SECURITY.md) explains this boundary.

## Validation

| Command | What it checks |
|---|---|
| npm run lint | ESLint and React rules |
| npm run typecheck | Strict TypeScript |
| npm test | Unit suite. Enable TEST_DATABASE and TEST_AGENT on a test server for integration tests. |
| npm run catalogue | Compare all 120 MCP menus with the original JSON and independently check eligibility |
| npm run smoke | Check public health, token issuance without redirects or cookies, and the bearer’s exact MCP profile. Add `-- --live` for a browser chat check using provider quota. |
| npm run contract -- --inspector | Real authenticated HTTP client, concurrent checkout and Inspector |
| npm run e2e | Playwright account, cart, checkout, guest, access, reduced motion and theme scenarios |
| npm run accessibility | Supplemental axe-core scan of 11 views in both themes and viewports with synthetic accounts |
| npm run eval -- --fresh=my-run | Run all 40 scenarios on fresh accounts with the deployment's database and session secret. Add `--resume` to continue a matching interrupted run. |
| npm run eval:groq | Separate live subset with Groq as primary, including quantity edits and simulated consent |
| npm run eval | Original full-run command. Replaces the default report. Prefer a unique `--fresh` name to preserve the archive. |
| npm run eval -- --only=1,2 | Recheck selected cases in a separate timestamped report directory |
| npm run eval -- --retry-failed | Rerun all failed IDs in fresh accounts and archive previous results |
| npm run eval -- --retry-incomplete | Retry only turns that did not finish |
| npm run eval -- --retry-failed --resume | Continue an interrupted retry if the checkpoint matches the original run |
| npm run smoke -- --monitor | Verify public pages, report, catalogue health and a fresh evaluator bearer without calling either model |
| npm run build | Next.js production build using webpack |

For the isolated server prefix the script with `npm run sandbox --`, for example `npm run sandbox -- contract -- --inspector`. The integration fixture uses an intercepted upstream response and real MCP. It never contributes to model evaluation.

On 26 December 2026 [release CI](https://github.com/Dragoon1243/Twiggy-Genie/actions/runs/51942955722), lint, type checking, a telemetry-disabled production build and 70 Vitest cases passed. Axe found no violations across 44 sampled combinations locally and 44 in production. All 14 browser runs passed locally and all 14 passed on production at 1440 × 940 and 390 × 844. Inspector discovered the tools and called `view_cart`. The browser suite checks recovery after disconnect, permission denial, editable dictation and reading aloud with simulated speech APIs. The [catalogue sweep](reports/catalogue-check.json) verified all 3,000 dish IDs, attributes and menu eligibility decisions under six test profiles. The remote evaluator and MCP contract passed with fresh accounts. See the [live evaluation report](reports/eval-summary.md) for the measured Gemini results. See [evaluation methodology](EVALUATION.md), [walkthrough](WALKTHROUGH.md), [evidence matrix](SCORING.md) and [project status](PROJECT_STATUS.md). The project owner confirmed dictation and audible playback on a real device. Third-party clients beyond the SDK and Inspector remain unverified.
