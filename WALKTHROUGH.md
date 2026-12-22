# Assessment walkthrough

## Two-minute explanation

I built a simulated food store where a person can order manually or use an AI assistant. Both paths use one catalogue and one commerce service. The same MCP endpoint also serves third-party clients. The browser agent has narrower permissions than a personal bearer.

I treat menu descriptions as untrusted text. I store them separately and exclude them from the model's catalogue data. I use the structured diet, allergen and availability fields every time a dish enters the cart and again during checkout. The price comes from PostgreSQL.

A confirmation ID matters because a user can change the cart while the assistant is talking. I save the exact amount and destination with a five-minute preview. A changed quantity, changed profile, expired ticket or different account invalidates approval. The service locks the cart and writes the order in the same transaction that consumes the confirmation. Two simultaneous requests produced one order in the contract test.

The assistant looks for enough context to act. If a new conversation starts with “make it two” and there is no item, it asks which dish. After an item is selected it can update the quantity. It must keep the current budget and allergy restrictions. The model can request a preview. A separate button action is required to place the order. Above ₹2,000 the interface asks again.

A third-party client can use the same backend safely within the scope of its bearer. It cannot claim another identity, change server prices or redeem someone else's confirmation. It is responsible for asking a real person before calling place_order. The server cannot observe a private conversation in that client.

## A failure I can reproduce and explain

During the first local MCP evaluation, tool discovery succeeded. The SDK then reported that a rejection was missing the required cart fields such as version and items. I had put the error object into structuredContent, where the client checked it against the advertised successful result schema.

I moved the structured error into MCP metadata and included its JSON text with isError. Success still returns the typed object. I reran the contract. All 13 tools were discoverable, closed restaurants and prohibited dishes produced meaningful errors, the concurrent checkout test created exactly one order and Inspector could list and call tools. This was a real client integration failure. It does not establish live LLM accuracy.

A second failure came from a broad intent rule. “Change address” enabled cart edits. The policy now recognizes quantity changes specifically and excludes address instructions. The adversarial test passes. The model has no profile mutation tool.

## A request with no order verb

A customer might simply say “masala dosa for two.” The quantity parser already understood two, but the permission rule only allowed cart changes when the sentence included an action verb. A request with a dish and portion count can now reach preview. Selecting a different dish fails before mutation. Questions and browsing prompts remain read-only. The [policy regression tests](tests/policy.test.ts) cover all three cases. This finding came from reviewing the dataset against the code.

For the local demonstration I also interrupted the order stream. Both desktop and mobile browsers made another cart request using the polling fallback. The voice tests simulated an unavailable browser API, a permission error and a successful transcript. The text remained editable and no chat request was sent automatically.

## Live demonstration checklist

- [ ] Open the home page, create a test account and set vegetarian plus peanut avoidance.
- [ ] Open Explore and compare menu prices, allergen flags and unavailable controls.
- [ ] If a live provider is configured, ask for something spicy under ₹300. Expand the trace and read the actual tool name, timing and result.
- [ ] If chat shows setup guidance, demonstrate the manual path and state that the live model remains unverified.
- [ ] Increase a quantity. Show that a budget conflict leaves the existing cart unchanged.
- [ ] Open a group link in a private browser. Contribute an eligible item and revoke the link as host.
- [ ] Review the full cart total and estimated arrival. Confirm, show the persisted timeline and cancel before preparation.
- [ ] Open /connect and generate a short demonstration credential. Keep the token off screen. Revoke it afterward.
- [ ] Run the contract and explain the duplicate-placement assertion. Open /evaluation and distinguish measured results from unavailable fields.
- [ ] Before claiming deployment, repeat discovery and checkout at the public HTTPS origin.
