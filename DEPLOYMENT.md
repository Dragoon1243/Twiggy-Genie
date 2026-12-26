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

The December 22 cold-start check opened a new TLS 1.3 connection with PostgreSQL uptime of zero seconds. It took about 1.95 seconds. The next connection took about 0.60 seconds. These observations are individual samples. No forced database restart was necessary.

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

Expect a JSON health response, an unauthorized response for an invalid bearer, 13 discovered tools and passing Inspector discovery and execution. Verify signup and a live streamed tool trace through the public UI. Validate the order from another request and after a redeploy. Run the evaluation harness with the same server credentials and a provider key. Serve only the reviewed summary and scenario statuses on the public dashboard. Record the real URL, commit, test date and model in the README.

The local deployment uses a generated session secret. A different secret is recommended for the public environment. Keep the previous Vercel deployment available for rollback. A code rollback does not undo database migrations. Use backward-compatible migrations or restore to a separate Neon branch before switching production traffic.

## Availability through 31 January 2027

Keep the existing [repository](https://github.com/Dragoon1243/Twiggy-Genie), [production application](https://twiggy-genie-plum.vercel.app) and [MCP endpoint](https://twiggy-genie-plum.vercel.app/mcp) unchanged. The 26 December production deployment `dpl_5eRjwjqQnEDi6CSgkxhSgap3RioQ` used a clean Git archive of [25b3742](https://github.com/Dragoon1243/Twiggy-Genie/commit/25b3742) on the existing project. Its predecessor was `dpl_GCkbcPfJG1wvWvAfRH6JwtZ21281` from commit `54f7a10`. Confirm that the deployment is still retained before planning a rollback. If necessary, redeploy the verified Git revision to this same project. The repository and the application use separate release processes. Pushing documentation alone does not update the Vercel alias.

The [Production availability workflow](https://github.com/Dragoon1243/Twiggy-Genie/actions/workflows/production.yml) runs at 03:17 and 14:17 UTC (08:47 and 19:47 IST) in December and January. Its date check stops scheduled probes after 31 January 2027. Manual dispatch remains available. The schedule uses a standard public Linux runner with read-only repository access and no deployment or provider secrets. See [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and [scheduling limitations](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).

Each probe checks repository visibility and the README link, then the homepage, public dashboard, catalogue readiness and report. It obtains a fresh test bearer without cookies, verifies an anonymous MCP request is rejected, discovers 13 tools and inspects the new cart and profile. It makes up to three attempts with short waits to tolerate a cold start. It never generates chat replies, changes a cart or places an order. It creates a disposable evaluator identity per successful token request. No billing upgrade is required by the workflow.

### Provider settings and rotation

In the existing project's Production environment, use `LLM_PRIMARY_PROVIDER=gemini`, `LLM_PRIMARY_MODEL=gemini-3.1-flash-lite`, `LLM_FALLBACK_PROVIDER=groq` and `LLM_FALLBACK_MODEL=openai/gpt-oss-120b`. Keep the original Gemini settings for rollback. Store `LLM_API_KEY` and `GROQ_API_KEY` separately as secrets. The secondary provider can be disabled by unsetting `LLM_FALLBACK_PROVIDER` and redeploying to the same alias.

For an expired key, generate a replacement for the same free project, update the matching local and Vercel secret, then redeploy the verified commit. Test a single live request, check the sanitized provider event and revoke the superseded key. Revoke exposed keys immediately. A malformed key or HTTP 401 needs operator intervention. If both providers run out of quota, use Explore and wait for a reset. Keep billing off. Check each service's dashboard before any large repeat evaluation. Free capacity and rate limits vary. Do not print keys or pass secrets on a command line.

The pre-enhancement release is tagged `verified-production-20261222` in Git. Its Vercel deployment is `dpl_BFKWcQuZereJ8RC2hqbLaFpUQJW3`. For a regression, restore the last verified deployment on this project and rerun the anonymous checks. Preserve the same database, session secret, domain and repository.

### When a check fails

1. Open the failed Actions step and rerun the workflow. A failed run is visible in Actions. Notification delivery depends on the repository owner's settings. Scheduled runs can be delayed or skipped, and GitHub cannot independently report its own complete outage.
2. For a source failure, check public visibility, the main branch and the exact production link in README. Keep the same owner and project name.
3. For a site failure, inspect Vercel's production alias and protection settings. Test the submitted alias in a new browser context. Keep user sessions private and allow anonymous access to the token route. A bare request to /mcp should return 401. If a regression followed a release, roll the existing project's production alias back to the last verified deployment and repeat the smoke test.
4. For a health failure, check Neon availability, free quotas, TLS and the pooled DATABASE_URL. Retry after a cold start. Check the dataset counts before any seed repair. Never drop the production database, reset accounts or rerun migrations to address an ordinary connection timeout.
5. For a model failure, check free quota, API key validity and configured model availability in the provider console. Keep manual ordering and MCP available. Never activate paid billing or send traffic to a different provider without approval. A live check consumes quota, so use it separately from the scheduled probe.
6. After recovery, run `npm run smoke -- --monitor` with production APP_URL. Run the contract after a backend change. Keep credentials and tokens out of logs, issues and screenshots.

Uptime depends on Vercel, Neon, GitHub, Gemini and Groq service availability and quotas. The checks detect regressions. They cannot ensure uninterrupted service or automatically recover suspended provider accounts.
