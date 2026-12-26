# Request lifecycle and design decisions

## Application boundary

Next App Router serves web views, a JSON API, the chat stream, the order stream and the stateless MCP endpoint from one project. Each process uses a small pg pool through Drizzle. The pool can disappear between invocations. Every durable decision lives in PostgreSQL. A pooled Neon URL lets functions use interactive transactions and row locks. [Migration URL selection](lib/database-url.ts) removes the pooler suffix only for the known Neon endpoint format. Migration uses a single direct connection and closes it. The seed and app continue using the original pooled URL. The release database uses Neon's Singapore region. [Vercel functions](vercel.json) target the same region because each request can include several database round trips. The production setup check verified the client certificate and TLS 1.3 before migration and again after seeding.

The [schema](lib/schema.ts) separates users from profiles, sessions and bearer credentials. One user owns a versioned cart, its restrictions, line items, confirmations and orders. Each dish references one restaurant. Each order has an immutable cart snapshot, normalized order lines and a status history unique by order and state. Conversation messages reference their conversation. Tool events reference the assistant message. Memory records the opt-in state and history cutoff. A host has at most one active group invitation. The migration creates 19 tables including rate counters.

## Catalogue and filtering

The seed validates lengths, every sequential ID, enum values, foreign keys and 25 dishes per kitchen. Inserts and conflict updates run together and leave accounts and purchases alone. Descriptions occupy a separate column. The search projection only selects structured catalogue data.

Search loads at most one city's catalogue, or one named menu, and applies deterministic filters in TypeScript. A one-edit tolerance applies to long keywords. Numbered words must match, and restaurant_name uses normalized full equality. Browsing another city's menu marks those dishes ineligible. At much larger scale, indexed text search and a spatial index would avoid scanning every local dish.

| City | Approximate default latitude | Longitude |
|---|---:|---:|
| Bengaluru | 12.9716 | 77.5946 |
| Mumbai | 19.0760 | 72.8777 |
| Delhi | 28.6139 | 77.2090 |
| Hyderabad | 17.3850 | 78.4867 |
| Chennai | 13.0827 | 80.2707 |
| Pune | 18.5204 | 73.8567 |

These coordinates are simulation defaults. Free text addresses do not geocode. Users may supply a latitude and longitude pair. Haversine distance uses a 6,371 km sphere. Estimated minutes equal preparation minutes plus ceil(distance in km × ROUTE_FACTOR × 60 / TRAVEL_KMH). The default detour factor is 1.3 and speed is 24 km/h. One kitchen prepares all portions concurrently, so the longest item ETA sets the cart estimate. No delivery charge, tax or hidden fee applies. All amounts are integer rupees.

## Request paths

1. Cookie routes check the origin on writes and resolve the session. MCP checks the bearer hash and expiry on every request. The public evaluation route validates a bounded profile and creates a user and token atomically. See [security](SECURITY.md).
2. The typed registry validates the action. Restaurant and menu requests use POST /api/restaurants and /api/menu. Cart reads use GET /api/cart and edits use POST /api/cart/{add,update,remove,clear}. Order history uses GET /api/orders. Preview, place, track and cancel use POST /api/orders/{preview,place,track,cancel}. JSON bodies use the corresponding MCP argument shapes.
3. Commerce locks the owner's cart, profile and restrictions. Catalogue rows used for mutations receive share locks. Policy combines restrictions by intersecting diets, unioning exclusions and taking the smaller budget and ETA cap. A one-kitchen rule rejects mixed carts. Removing an item and clearing the cart remain possible after a profile change.
4. A preview supersedes the earlier preview for that account and channel. The valid window is five minutes. On placement the service compares a fresh snapshot with the stored one, including prices, account-specific limits, destination, versions and restaurant availability. A consumed or expired ID fails. The second web approval is a separate request. A unique confirmation foreign key and transaction protect against concurrent duplicate purchases. The same transaction writes all lines, records PLACED, consumes the ID, revokes any group link and empties the cart.
5. The status reconciler derives outstanding transitions from persisted creation time. It records ACCEPTED at 15 seconds, PREPARING at 45, OUT_FOR_DELIVERY at 120 and DELIVERED at 240. This accelerated demo clock is independent of the travel estimate. Cancellation is allowed before preparation. The timeline survives process restarts. GET /api/stream polls persisted state for a bounded 45-second response. EventSource reconnects and the UI also polls after transport errors. No process must remain alive for an order to progress.

## Agent and MCP

At [the production origin](https://twiggy-genie-plum.vercel.app), the landing page and health probe are public. POST /api/eval/token returns an isolated bearer without setting a cookie. An unauthenticated request to /mcp returns HTTP 401. Both SDK and Inspector discovered and called tools over HTTPS. The full menu comparison checked 120 restaurants and 3,000 dish records with no descriptions in the results.

The official SDK creates a new server and Web Standard Streamable HTTP transport for each POST. There is no affinity, session ID map or long-running MCP worker. A short-lived scoped agent token connects through the same origin and transport as an external client. Registered tools depend on its scope. An external bearer can never redeem a web preview.

For a chat turn the service loads the account's recent messages and trace context. It preserves newly recognized dietary, allergen, amount and ETA constraints before calling the provider. A missing referent switches the model to a clarification turn with no tools available. A dish requested with a serving count can reach preview. The adapter checks the normalized dish name and quantity before allowing that edit, so an unavailable named dish requires a follow-up before substitution. Otherwise the AI SDK streams tool calls in a loop bounded by seven steps per model, twelve shared calls, one edit and a 49-second deadline for the turn. The adapter asks MCP for tool schemas and supplies sanitized results. A cart edit must reference a known candidate. The adapter preserves explicit quantity language and numbered restaurant names where recognized. The output stream carries text fragments, redacted trace events, usage and a separate preview packet. The server persists the message and events together. For Gemini and Groq, an explicit checkout request followed by a successful cart edit invokes the same scoped preview directly. The agent never needs a third generation solely to request that preview. The first lookup for a numbered kitchen uses search before a menu ID can be selected. An empty search with no eligible results ends with a server-composed message preserving active restrictions. A successful Gemini or Groq preview ends the provider loop. Its summary uses the exact confirmed cart fields returned by MCP, avoiding another provider request while a valid ticket is already waiting. Model inputs omit duplicate kitchen records. The complete filtered trace remains visible to the customer. User approval uses a cookie action outside the model's scope. Text alone cannot place an order.

On the local production build, the contract exercised 13 tools, including concurrent redemption of one preview. Exactly one placement succeeded. Chrome tests at 1440 × 940 and 390 × 844 also interrupted the stream and observed the next cart read through the polling fallback. The [evaluation runner](scripts/eval.ts) captures its origin, provider completion and state verification separately. A failed provider cannot supply a measured safety rate.

The time-of-day suggestions use Asia/Kolkata. Voice recognition fills an editable text draft. Hinglish uses a combination of explicit patterns and model instructions. Natural language coverage is incomplete. A dedicated authorization model for guest identities and a formal semantic evaluation would be appropriate before a real commerce rollout.

## Menu labels and speech

The [agent](lib/agent.ts) buffers responses for active allergen exclusions and catalogue lookups. For other replies it checks text at sentence boundaries. A flagged claim yields a qualified list drawn from eligible results or a notice explaining that omissions in the menu cannot establish absence. The same [wording rules](lib/allergy-language.ts) run on historical assistant messages before the [chat](components/chat.tsx) displays them or sends their text to speech synthesis. These checks cover common phrasing and cannot determine what happened in a kitchen.

## Provider recovery

The [provider adapter](lib/providers.ts) prefers Gemini 3.1 Flash-Lite. The backup requires a dedicated Groq key and two explicit fallback settings. Both adapters use the same account, conversation and scoped MCP connection. The SDK does no internal retries. With a backup configured, Gemini has up to 26 seconds. A network interruption, timeout, HTTP 408, 429 or 5xx permits one switch using the remaining time. Invalid credentials, malformed calls, policy rejections and user cancellation cannot trigger a second provider.

Before switching, [the agent](lib/agent.ts) rereads the cart through MCP, checks its version against the last known state and refreshes preferences. A write with uncertain status or a concurrent edit ends recovery. After a successful edit the backup receives the result and loses mutation tools. A preview request blocks further switching. Neither adapter has authority to redeem a preview. An interrupted answer triggers a stream reset while completed tool traces stay visible. A failed turn directs the user to inspect the cart and use Explore. The Vercel log contains the model, elapsed time, fallback flag, reported token counts and error classification.

Price per item, total spend, maximum spice and ETA are separate upper bounds. The cart combines each with the strictest applicable value. Allergen exclusions accumulate, and a stricter diet takes precedence. A cheaper or milder substitution must improve the requested property and preserve the portion count. Recommendations from memory pass through the same eligibility check.

## Browser preferences

Light and dark palettes use CSS color schemes. System mode responds to the operating system. A small script reads only the stored theme before first paint. The choice synchronizes across tabs and falls back to the current tab when storage is unavailable. The food illustration is preloaded. Motion preferences suppress transitions, skeleton pulses and animations on chat, cart, review and delivery updates.

## Measuring the production agent

The trusted runner calls runAgent locally with synthetic identities created by the deployed evaluator API. It verifies the starting cart and history via remote MCP, checks structured tool results, then simulates a separate web confirmation only for an eligible preview. It compares the resulting order against the cart and rechecks history. The live browser smoke test independently exercises Vercel's chat stream. A client never receives the operator's database credentials or either provider key.

The [23 December run](reports/fresh/release-20261223/eval-results.json) passed 34/40 on its first attempt. Groq completed eight of nine fallback turns. After six separate rechecks the last attempt per task passed 38/40. The original 22 December run recorded 27 passes and 33 completed turns in 40 scenarios. After four targeted retry rounds, all 40 latest attempts completed and 38 passed. Cases 15 and 29 had no eligible catalogue match in their cities. A read-only conversation now stops browsing after two successful menu or search calls and asks before expanding a request. A missing named item can return to the user immediately. The [evidence](EVALUATION.md) keeps the original baseline, every subsequent batch and the latest result per ID separate.

The public [dashboard](components/evaluation.tsx) renders the sanitized report server-side. Its status records contain only ID, pass and failure reason. The page needs no profile, cart, SSE connection or session cookie. It displays the original success rate and the retry history explicitly. The archived synthetic traces stay in Git and outside the web deployment.

## Availability and recovery

The health handler checks 120 restaurants, 111 open, 3,000 dishes and no orphaned restaurant references. It also reports whether the configured provider is supported and the key and model settings are present. The check uses no model quota. A key's current validity requires an actual provider call. Idle database disconnections are handled by the pool. Open transactions are never silently replayed.

The [availability workflow](.github/workflows/production.yml) checks the public repository, web origins, report, a new evaluator token and authenticated MCP through 31 January 2027. It skips model generation and order placement. Users can browse, review and order manually during a model outage. The agent asks them to check the cart before retrying after a timeout. [Recovery steps](DEPLOYMENT.md#availability-through-31-january-2027) cover outages and quota limits.
