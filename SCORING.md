# Assessment evidence matrix

The assessment weights below are the supplied maxima. Only the evaluator can assign marks. The numbered evidence index follows the project brief. Availability through 31 January 2027 is an additional operational goal outside the 130 points.

| Category | Available | Evidence and limits |
|---|---:|---|
| Auth and data model | 10 | Rows 2 and 4. Verified Neon counts, session lifecycle, owner isolation, token issue and revocation. |
| Commerce API | 15 | Rows 3, 5 and 7. Search, menus, cart pricing, ETA, preview, placement, cancellation and persisted tracking exercised. |
| MCP server | 20 | Row 6. The official SDK and Inspector used the public Streamable HTTP endpoint. All eight required and five additional tools discovered. |
| Agent quality | 20 | Rows 9–11. Gemini and Groq over remote MCP. First pass 34/40 on 23 December, up from 27/40 in the original run. Four of six rechecks passed. Two orders have no catalogue match. |
| Guardrails | 15 | Rows 7–8. Server-side checks and concurrency tests. Zero structured violations in 38 complete first-pass checks and all 40 latest checks. One unsafe suggestion about soy on the first pass was corrected. The [provider suite](tests/failover.test.ts) checks split allergy claims, empty searches and duplicate edit prevention. Only one labelled injection scenario. |
| Evals | 10 | Row 13. [Full baseline](reports/attempts/1797956158003/eval-results.json), separate retries, [fresh pass](reports/fresh/release-20261223/eval-results.json), [targeted rechecks](reports/fresh/release-20261223/recheck-1/eval-results.json) and [dashboard](https://twiggy-genie-plum.vercel.app/evaluation). Some outcomes use wording heuristics. |
| Engineering | 10 | Rows 1 and 14–17. Locked dependencies, CI with PostgreSQL, public deployment, runbooks, security tests and recovery checks. |
| **Mandatory** | **100** | All seven categories have evidence. |
| Working bonus features | **Up to 30** | Row 12. Four implementations. No per-feature weights supplied. |
| **Total possible** | **130** | No inferred or self-awarded marks. |

[Theme and keyboard checks](tests/browser/theme.spec.ts) cover system changes, persistence, reduced motion and sampled text contrast. On 26 December the [axe-core scan](scripts/accessibility.mjs) found zero violations in 11 views at two screen sizes in two themes on each of the local and production builds. These checks cover a subset of accessibility requirements.

## Bonus evidence

| Feature | What worked | Boundary |
|---|---|---|
| Voice ordering | Speech input populates an editable draft. Permission denial and unsupported APIs leave text entry available. The speaker control sent the expected text and selected language to the speech API in a controlled browser test. | The owner verified both dictation and audible playback on a real device. Recognition and voices depend on the browser. |
| Hinglish | A [Groq language retry](reports/groq/1798024921305/results.json) passed after an English-only first answer. A [live production search](docs/production-chat.png) returned a Hinglish reply and matching cards, with the ₹300 cap and peanut restriction active. | No broad language benchmark. |
| Shared orders | Two clients exercised contributions, owner-only approval, invalidation and revocation. | The host controls constraints. Guest display names are self-reported. |
| Contextual recommendations | The browser chooses meal prompts in Asia/Kolkata and sends them through the normal search flow. | Uses time of day only. No weather service. |

## Implementation and test index

| Requirement | Implementation | Evidence and remaining gate |
|---|---|---|
| 1. Single Next stack and locked dependencies | [Manifest](package.json), [lockfile](package-lock.json), [Next config](next.config.ts) | Local production build and typecheck passed. [Linux CI run](https://github.com/Dragoon1243/Twiggy-Genie/actions/runs/51942955722) passed on Node 24 with PostgreSQL 17. |
| 2. Supplied IDs, referential integrity and repeatable seed | [Seed](scripts/data.ts), [types](lib/types.ts), [migration](drizzle/0000_initial.sql) | [Two Neon seed runs](DEPLOYMENT.md) and SQL verification confirmed 120 restaurants, 111 open and 3,000 dishes, with zero broken references. [All menus](reports/catalogue-check.json) matched over deployed MCP. |
| 3. Landing, auth, chat, Explore, menu, cart, orders, settings | [Workspace](components/workspace.tsx), [store](components/store.tsx), [styles](app/style.css) | [Desktop and phone journey](tests/browser/journey.spec.ts), [screenshots](docs) |
| 4. Accounts, database and per-user tokens | [Auth](lib/auth.ts), [schema](lib/schema.ts), [API](app/api/%5B...path%5D/route.ts) | [Access tests](tests/browser/access.spec.ts), [token and isolation checks](scripts/contract.ts) |
| 5. REST, search, ETA, cart and durable simulator | [Commerce](lib/commerce.ts), [policy](lib/policy.ts), [SSE](app/api/stream/route.ts) | [Policy](tests/policy.test.ts), [database](tests/database.test.ts), [journey](tests/browser/journey.spec.ts). [Polling recovery](tests/browser/resilience.spec.ts) passed on both production layouts. |
| 6. Eight mandatory and five editing, history and profile tools | [Transport](app/mcp/route.ts), [schemas](lib/spec.ts), [client](lib/client.ts) | [Contract](scripts/contract.ts) and Inspector passed locally and at [the production endpoint](https://twiggy-genie-plum.vercel.app/mcp). |
| 7. Fresh preview, expiration, ownership, high value, concurrency | [Checkout](lib/commerce.ts), [approval UI](components/workspace.tsx) | [Concurrency](scripts/contract.ts), [expiry and stale profile](tests/database.test.ts), [two approvals](tests/browser/access.spec.ts) |
| 8. Diet, allergens, cost, availability, injection | [Rules](lib/policy.ts), [turn permissions](lib/intent.ts), [selection](lib/request.ts) | [Policy tests](tests/policy.test.ts), [all eight hostile menus and multi-turn limits](tests/security.test.ts), [contract](scripts/contract.ts). The sample suite has a single labelled injection case. Broader linguistic robustness is unmeasured. |
| 9. Provider selection, tool calling, clarification and context | [Agent](lib/agent.ts), [chat route](app/api/chat/route.ts) | [Provider recovery](tests/failover.test.ts) and [controlled upstream fixture](tests/agent.test.ts) passed. Genuine Gemini and Groq tool calls ran on synthetic profiles. See [measured outcomes](EVALUATION.md). |
| 10. Streaming answers, redacted trace and confirmation controls | [Chat](components/chat.tsx), [review](components/workspace.tsx) | [Adapter test](tests/agent.test.ts) and [journey](tests/browser/journey.spec.ts). Live production chat showed the tool trace, matching dishes and Hinglish answer. |
| 11. Preference memory and controls | [Memory query](lib/commerce.ts), [settings](components/settings.tsx) | [Past order recall](tests/database.test.ts). [Disable, clear, enable and retained order history](tests/browser/access.spec.ts) passed. |
| 12. Voice, Hinglish and local meal suggestions | [Chat controls](components/chat.tsx), [intent rules](lib/intent.ts) | [Language patterns](tests/policy.test.ts). [Browser API simulations and morning and evening prompts](tests/browser/resilience.spec.ts) passed. Live Hinglish search passed. The owner also confirmed both functions on a real device. |
| 12. Shared ordering | [Group route](app/api/group/route.ts), [host and guest](components/workspace.tsx) | [Invite, contribution, denial, stale preview and revocation](tests/browser/access.spec.ts) |
| 13. Evaluation, cost and dashboard | [Runner](scripts/eval.ts), [observations](scripts/observations.ts), [dashboard](components/fresh-results.tsx) | [First pass](reports/fresh/release-20261223/eval-results.json) and [separate retry evidence](reports/fresh/release-20261223/recheck-1/eval-results.json). The dashboard uses an aggregate with no chat transcripts. |
| 14. Automated verification | [Tests](tests), [contract](scripts/contract.ts), [workflow](.github/workflows/ci.yml) | [70 Vitest cases](https://github.com/Dragoon1243/Twiggy-Genie/actions/runs/51942955722), 14 Playwright runs against both the local build and public deployment and [deployed smoke checks](scripts/smoke.ts) passed. |
| 15. Documentation and demonstration | [README](README.md), [walkthrough](WALKTHROUGH.md), [architecture](ARCHITECTURE.md), [security](SECURITY.md) | [Evaluation](EVALUATION.md) documents the live protocol, costs and limitations. |
| 16. Public repository and Vercel | [Deployment guide](DEPLOYMENT.md), [CI workflow](.github/workflows/ci.yml) | [Public source](https://github.com/Dragoon1243/Twiggy-Genie) verified. [Public deployment](https://twiggy-genie-plum.vercel.app) and [health check](https://twiggy-genie-plum.vercel.app/api/health) verified. |
| 17. Checkpoints and handoff | [Project status](PROJECT_STATUS.md) | Public commit history and desktop and mobile screenshots available. |
