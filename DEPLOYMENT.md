# Deployment runbook

## Provision and seed

Use a dedicated Neon project or branch. Select its pooled PostgreSQL connection string with TLS for DATABASE_URL. Keep the credential in .env.local and Vercel's encrypted project variables. Use an isolated branch for CI or destructive development experiments.

The migration script derives the direct endpoint from [Neon's standard pooled host](https://neon.com/docs/connect/connection-pooling). It removes the `-pooler` suffix on the endpoint ID only for migrations and preserves TLS parameters. The server and seed use the supplied URL unchanged.

```sh
npm ci
npm run migrate
npm run seed
npm run seed
npm run lint
npm run typecheck
npm test
npm run build
```

The 22 December 2026 release check verified the Neon pooler over TLS 1.3. A direct migration created 19 public tables. Two consecutive seed runs and an independent SQL count confirmed 120 kitchens, 111 open, 3,000 dishes and zero broken restaurant references. The production [function region](vercel.json) is [Singapore](https://vercel.com/docs/regions), matching the database region.

The second seed must again show 120 restaurants, 111 open and 3,000 dishes. Migrations are versioned under drizzle. For future schema changes run `npx drizzle-kit generate`, review the SQL and migrate separately. Do not run seed or schema changes in a public route or as part of every request.

## Publish

[The public repository](https://github.com/Dragoon1243/Twiggy-Genie) was published after the assessment unlocked. Use its existing origin for releases. Review `git status`, `git ls-files` and the reports for secrets or personal information before pushing. The GitHub Actions workflow uses its own PostgreSQL service and never needs provider credentials.

The existing Vercel project is `twiggy-genie` with the production domain `twiggy-genie-plum.vercel.app`. Use `vercel link --project twiggy-genie` from a clean checkout and verify the linked project before running `vercel deploy --prod`. It uses Next.js at the repository root with Node 24 and npm ci. Set DATABASE_URL, SESSION_SECRET, LLM_PROVIDER, LLM_MODEL, LLM_API_KEY and APP_URL in the production scope. APP_URL must be the final HTTPS origin, without a path. Use independent staging settings. Never prefix secrets with NEXT_PUBLIC_. The project uses Node functions for pg, MCP and the streaming agent. Chat and SSE have a 60-second function budget. Check the target account's [function limits](https://vercel.com/docs/functions/limitations).

Use a public production domain for automated evaluation. Ensure its deployment protection permits anonymous requests to /api/eval/token, /mcp and /api/health. Application authentication still protects tools and user data. The agent also needs to reach its own MCP endpoint without an interstitial. Do not send Vercel login cookies to an evaluator.

## Smoke test

Run with APP_URL set to the public origin. The contract creates synthetic profiles and orders. It needs no database access or consumer cookies.

```sh
curl -fsS "$APP_URL/api/health"
npm run smoke
npm run contract -- --inspector
npm run smoke -- --live
```

The live smoke check uses a synthetic account, one real chat turn and local Chrome or Playwright Chromium. It captures a screenshot under the ignored .local folder. Run it only with provider quota available.

Expect a JSON health response, an unauthorized response for an invalid bearer, 13 discovered tools and passing Inspector discovery and execution. Verify signup and a live streamed tool trace through the public UI. Validate the order from another request and after a redeploy. Run the evaluation harness with the same server credentials and a provider key. Publish only aggregate, reviewed results. Record the real URL, commit, test date and model in the README.

The local deployment uses a generated session secret. A different secret is recommended for the public environment. Keep the previous Vercel deployment available for rollback. A code rollback does not undo database migrations. Use backward-compatible migrations or restore to a separate Neon branch before switching production traffic.
