# Assessment evidence matrix

The original request identifies 100 mandatory and 30 bonus points. Neither the supplied brief nor the dataset specifies individual point weights. This matrix maps the requested categories to evidence. It awards no points. Local checks do not establish hosted or live-model performance.

| Requirement | Implementation | Evidence and remaining gate |
|---|---|---|
| 1. Single Next stack and locked dependencies | [Manifest](package.json), [lockfile](package-lock.json), [Next config](next.config.ts) | Local production build and typecheck passed. [CI](.github/workflows/ci.yml) has not run on GitHub. |
| 2. Supplied IDs, referential integrity and repeatable seed | [Seed](scripts/data.ts), [types](lib/types.ts), [migration](drizzle/0000_initial.sql) | Two local runs verified 120 restaurants, 111 open and 3,000 dishes. [All menus](reports/catalogue-check.json) matched over MCP. Hosted verification pending. |
| 3. Landing, auth, chat, Explore, menu, cart, orders, settings | [Workspace](components/workspace.tsx), [store](components/store.tsx), [styles](app/style.css) | [Desktop and phone journey](tests/browser/journey.spec.ts), [screenshots](docs) |
| 4. Accounts, database and per-user tokens | [Auth](lib/auth.ts), [schema](lib/schema.ts), [API](app/api/%5B...path%5D/route.ts) | [Access tests](tests/browser/access.spec.ts), [token and isolation checks](scripts/contract.ts) |
| 5. REST, search, ETA, cart and durable simulator | [Commerce](lib/commerce.ts), [policy](lib/policy.ts), [SSE](app/api/stream/route.ts) | [Policy](tests/policy.test.ts), [database](tests/database.test.ts), [journey](tests/browser/journey.spec.ts). [Polling recovery](tests/browser/resilience.spec.ts) passed on both local layouts. |
| 6. Eight mandatory and five editing, history and profile tools | [Transport](app/mcp/route.ts), [schemas](lib/spec.ts), [client](lib/client.ts) | [Contract](scripts/contract.ts) and Inspector passed locally. Remote Inspector pending. |
| 7. Fresh preview, expiration, ownership, high value, concurrency | [Checkout](lib/commerce.ts), [approval UI](components/workspace.tsx) | [Concurrency](scripts/contract.ts), [expiry and stale profile](tests/database.test.ts), [two approvals](tests/browser/access.spec.ts) |
| 8. Diet, allergens, cost, availability, injection | [Rules](lib/policy.ts), [turn permissions](lib/intent.ts), [selection](lib/request.ts) | [Adversarial suite](tests/policy.test.ts), [contract](scripts/contract.ts). Live linguistic robustness unverified. |
| 9. Provider selection, tool calling, clarification and context | [Agent](lib/agent.ts), [chat route](app/api/chat/route.ts) | [Controlled upstream fixture](tests/agent.test.ts) passed. Genuine model turns pending. |
| 10. Streaming answers, redacted trace and confirmation controls | [Chat](components/chat.tsx), [review](components/workspace.tsx) | [Adapter test](tests/agent.test.ts) and [journey](tests/browser/journey.spec.ts). Full live chat rendering pending. |
| 11. Preference memory and controls | [Memory query](lib/commerce.ts), [settings](components/settings.tsx) | [Past order recall](tests/database.test.ts). [Disable, clear, enable and retained order history](tests/browser/access.spec.ts) passed. |
| 12. Voice, Hinglish and local meal suggestions | [Chat controls](components/chat.tsx), [intent rules](lib/intent.ts) | [Language patterns](tests/policy.test.ts). [Browser API simulations](tests/browser/resilience.spec.ts) passed. Live provider, physical microphone and TTS need device checks. |
| 12. Shared ordering | [Group route](app/api/group/route.ts), [host and guest](components/workspace.tsx) | [Invite, contribution, denial, stale preview and revocation](tests/browser/access.spec.ts) |
| 13. Evaluation, cost and dashboard | [Runner](scripts/eval.ts), [summary](reports/eval-summary.md), [dashboard](components/workspace.tsx) | 40 isolated preflights. Live measurements pending. |
| 14. Automated verification | [Tests](tests), [contract](scripts/contract.ts), [workflow](.github/workflows/ci.yml) | 34 local Vitest cases and eight Playwright project runs passed. Deployed smoke tests pending. |
| 15. Documentation and demonstration | [README](README.md), [walkthrough](WALKTHROUGH.md), [architecture](ARCHITECTURE.md), [security](SECURITY.md) | [Evaluation](EVALUATION.md) documents local test boundaries and evidence. |
| 16. Public repository and Vercel | [Deployment guide](DEPLOYMENT.md), [CI workflow](.github/workflows/ci.yml) | No public URLs verified. |
| 17. Checkpoints and handoff | [Project status](PROJECT_STATUS.md) | Local Git history and screenshots available. |
