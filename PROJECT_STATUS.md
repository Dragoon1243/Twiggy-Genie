# Twiggy Genie delivery plan
1. In progress — inspect v1, validate identifiers, migrate PostgreSQL and seed idempotently.
2. Implement authenticated REST routes and atomic cart and checkout rules.
3. Expose the official MCP transport and run the contract against an isolated database.
4. Connect streaming provider, conversation history and responsive storefront.
5. After the contract passes, add voice, shared carts, time and language support.
6. Run security, browser and agent tests, publish measured reports, docs and deployment evidence.

One Next application, one cart per account, one kitchen per cart, rupees, no fees. Use local PostgreSQL for tests and a Neon pooled URL on Vercel. No real transactions. Keep secrets out of source control.
Resume with the first unchecked step. Do not publish before assessment unlock or claim model/deployment results without credentials.

Phases 1–3 implemented. Local migration, repeat seeding, TypeScript and 13-tool contract passed on port 3100 including official Inspector list/call. First run failed because a rejection object was checked against the successful cart output schema. MCP errors now carry JSON content and metadata separately. Next implement chat, UI and remaining QA. Use .local/utf8.env for loopback tests only.
