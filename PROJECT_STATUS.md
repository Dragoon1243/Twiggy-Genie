# Twiggy Genie status

Updated 22 December 2026. Local application and source ready for review. Public submission is pending.

## Verified work

| Phase | Result |
|---|---|
| 1. Data and PostgreSQL | Local and Neon PostgreSQL verified. The pooled Neon connection used authenticated TLS 1.3. A direct migration created 19 tables. Two seeds and a database check showed 120 restaurants, 111 open, 3,000 dishes and no broken references. [All menus](reports/catalogue-check.json) matched the supplied catalogue through authenticated MCP. |
| 2. Auth and commerce | Cookie and token isolation, active constraints, confirmation snapshot, cancellation and order reconciliation exercised. |
| 3. MCP | Official SDK and Inspector CLI discovery and execution passed against development and production builds on localhost. All 13 tools registered. |
| 4. Agent and storefront | Scoped remote tool calls, streaming, persisted messages and trace implementation. A controlled OpenRouter-format stream passed through the real SDK and MCP server. Genuine provider quality is unknown. |
| 5. Bonus | Shared link isolation, contribution, stale preview and revocation verified. Hinglish patterns tested. Browser voice and local time suggestions implemented. Live voice and model language behavior still need testing. |
| 6. Evaluation and publishing | Build, TypeScript, lint, 34 Vitest cases and 8 Playwright runs passed. Production dependency audit returned zero known vulnerabilities at test time. The 40-profile preflight passed, with zero completed Gemini turns. Separate reruns preserve the full report. [GitHub](https://github.com/Dragoon1243/Twiggy-Genie) is public. The [initial GitHub Actions run](https://github.com/Dragoon1243/Twiggy-Genie/actions/runs/51060004725) passed in 2m 18s on a8001a8. Public application deployment is pending. |

## Decisions

Use a single Next app, one kitchen per cart, server prices in rupees, zero fees, parallel preparation, a five-minute confirmation and a second action above ₹2,000. Limit the browser agent to recommendation, cart and preview tools. Require a real button click to check out. Keep the dataset’s exact identifiers and omit catalogue descriptions from model input. See [architecture](ARCHITECTURE.md), [security](SECURITY.md) and [coverage](SCORING.md).

## Resume

1. The local main branch tracks origin/main at [Dragoon1243/Twiggy-Genie](https://github.com/Dragoon1243/Twiggy-Genie). Use the existing repository. The repository author uses a generic project identity. The user confirmed that the assessment is unlocked and public publication is authorized. Never commit .env.local, .local, .bootstrap or Vercel credentials.
2. For the current machine, the isolated PostgreSQL listener uses 127.0.0.1 port 55439. If stopped, run npm run local in one terminal. From another run npm run sandbox -- migrate and npm run sandbox -- seed. Use npm run sandbox -- dev at http://localhost:3100. If npm is absent from PATH on this machine, replace npm with node .bootstrap/node_modules/npm/bin/npm-cli.js. The packaged source uses normal npm ci with Node 24.
3. The ignored .env.local contains the verified pooled Neon DATABASE_URL. Direct database access works independently of the connector’s invalid project scope. A random local SESSION_SECRET was generated. Gemini 3.1 Flash-Lite and standard text list prices are configured locally. Set LLM_API_KEY in that file.
4. The database is migrated and seeded. Set APP_URL for the runner to the public production origin. Ensure it is the same database and secret the eval runner uses. Run npm run eval and inspect all three reports, including the no-confirmation checks. Diagnose actual failures and rerun. Document any real model failure and repair. Never label the local fixture or preflight as a live result.
5. Run npm run lint, npm run typecheck, npm test, npm run build, npm run contract -- --inspector, npm run catalogue and npm run e2e. Run the DB and controlled upstream tests only on an isolated test deployment with TEST_DATABASE and TEST_AGENT enabled. Check microphone permissions and fallback in a supported browser.
6. The Vercel CLI is signed in and linked to the existing twiggy-genie project on Node 24. Its assigned production hostname is twiggy-genie-plum.vercel.app. APP_URL, SESSION_SECRET, DATABASE_URL, LLM_PROVIDER and LLM_MODEL are configured for production. Add LLM_API_KEY as a production secret via stdin. Use the linked project for deployment. Follow [deployment](DEPLOYMENT.md) using authenticated GitHub access. Verify the public origin with the SDK and Inspector and update documentation with actual URLs, model, GitHub Actions results and measured performance. Keep the public dashboard free of private conversations.

The [walkthrough](WALKTHROUGH.md) covers the observed SDK error and resolution. A separate four-slide assessment presentation is saved in the user's Spaces.
