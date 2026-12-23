# Security model

Twiggy Genie is a simulator. Never collect payment details. Use fictional delivery information for a public demo.

## Authority

- Signup uses a per-account random salt and Node scrypt (N 131072, r 8, p 1, 64-byte result). Password verification compares equal-length buffers in constant time. See the [OWASP password storage guidance](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html).
- Opaque 256-bit session values expire after seven days. PostgreSQL stores only HMAC-SHA256 digests keyed by SESSION_SECRET. Logout deletes the matching session. Cookies use HttpOnly, SameSite=Lax, path / and Secure on HTTPS. Writes require an exact configured Origin and JSON. The intentionally public evaluator does not consume account cookies.
- MCP personal credentials last 30 days, evaluator credentials one day and agent credentials two minutes. All are random and stored as keyed digests. Agent credentials are removed on completion. Revoke a personal credential at /connect. The server refuses cookies as proof of MCP identity. Browser clients sending an Origin must use the configured origin. CLI clients omit Origin.
- Every cart, conversation, order, confirmation and credential operation derives its owner from the session or token. The public token endpoint only creates new accounts, has a 2 KiB JSON body cap and allows 120 attempts per minute per deployment IP bucket. Login, registration and logout share a 30/minute budget. Guest access allows 60 requests per minute. Chat allows 12 turns per minute per user. Outside Vercel the IP bucket is shared locally.
- Group URLs keep an unguessable capability in a fragment. An active link permits reading the current eligible kitchen menu and contributing a dish. The host cart lock serializes contributions, changes and placement. A guest sees a shared total after contributing. Revoke by replacing the link, revoking, clearing or ordering. Anyone with the link can contribute until then.

## Guardrails

Vegetarian means veg only. Jain adds the jain_friendly flag. Eggetarian permits veg and egg. Non-vegetarian permits all categories. Known allergen aliases are normalized against seven structured labels. Safety cannot account for missing labels, shared kitchens or cross-contact.

The model cannot relax stored restrictions, change the delivery address or approve a higher cap. The effective limit is the minimum of the profile and cart limits. An authenticated person may change preferences, confirm a budget replacement or clear the cart and end the current request. The server ignores no constraints during placement. A rejected mutation rolls back. Menu reads show reasons. Search suppresses ineligible options except explicitly requested closed listings.

Descriptions never enter the model prompt or tool projection. Other names remain untrusted data and React escapes them. The model receives recent conversation context, public menu data and filtered tool results. The application removes destination fields, participant names and confirmation IDs from the model’s structured context. A person can still type private information into the prompt. Text sent by the user reaches the configured provider. Voice recognition may use the browser vendor’s service.

Checkout requires ownership, an exact current snapshot and profile version, unexpired approval and one-time use. Web actions and external MCP previews occupy separate channels. The model has no placement or cancellation tool. External software with a personal bearer can request a fresh preview and use it. Its operator must show that preview to a person and collect consent independently, including a separate high-value acknowledgement. A server cannot establish what a person said to an external client.

## Provider and checkout regression tests

A fallback sends the sanitized conversation and current cart context to Groq. Treat user-entered text as potentially sensitive. Use fictional examples. Neither provider receives credentials or the approval token through the tool projection. Provider logs contain operational metadata and token counts. Clear the fallback provider setting and redeploy to disable secondary processing.

The [security tests](tests/security.test.ts) exercise all eight hostile descriptions through real database menus, synthetic instruction overrides, accumulated allergen exclusions, item price, spice, ETA and spending limits. They also recheck eligibility after a change in preferences. The [failover suite](tests/failover.test.ts) drives the actual adapters with simulated responses. It covers rate limits, timeouts, interrupted text, rejected input, both providers failing and repeated writes. Concurrent redemptions of a recovered preview produced exactly one order. The [external contract](scripts/contract.ts) tests ownership, forged approvals, closed kitchens, high-value acknowledgement and simultaneous placement. The public evaluation API still accepts the original profile JSON without additional credentials.

## Operations and limits

Keep .env.local, .local, test artifacts, browser state and .vercel out of Git. Keep API keys in server environments. Rotate leaked provider and database credentials with the vendors. Rotating SESSION_SECRET invalidates all current sessions, credentials and links. Do not post secrets or customer data in issue reports.

Before scaling beyond the assessment, add account verification, recovery, abuse monitoring, retention and deletion jobs for expired credentials, stale confirmation snapshots, rate counters and evaluation accounts. The evaluation reports use synthetic accounts and simulated orders. Retry archives contain the original synthetic tool traces. Only aggregate metrics and per-scenario status are served from public/reports. Review generated live reports before publication. Group names are self-asserted and place no independent guest-specific dietary restrictions on the whole group. The host's active profile and cart constraints apply to every contribution. Production checks covered invalid credentials, revocation, CSRF, profile size, cross-account access, protected checkout and concurrent placement. These application tests are limited in scope. No independent security audit was performed.
