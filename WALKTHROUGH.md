# Assessment walkthrough

## Eight demonstrations

Open [Twiggy Genie](https://twiggy-genie-plum.vercel.app), choose a theme and create a synthetic account in Bengaluru. Use fictional details. Clear the cart and reset request limits between unrelated examples. A new chat alone does not clear restrictions.

| Goal | Try this | What to check |
|---|---|---|
| Spicy vegetarian meal | “Show spicy vegetarian meals under ₹300.” | Expand a search trace. Check prices, spice, ETA and the active cap. |
| Allergen rejection | Set a peanut exclusion. Ask “Show groundnut dishes.” | Check menu labels and a blocked peanut item. The app cannot assess cross-contact. |
| Jain selection and voice | Tap Dictate and say “Show Jain options.” | Edit the draft before sending. Read the reply aloud. Check both vegetarian and Jain flags. |
| Cart edits | Start with one eligible item. Ask “Make it two”, then “Make it cheaper” or “Reduce the spice”. | Watch quantity, total and the selected kitchen. A replacement needs a matching option. |
| Checkout | Choose Review order, then change a quantity and request another review. | Confirm the current preview. Open Orders to see the timeline. A total above ₹2,000 needs an additional approval. |
| Hinglish | “Bhai, 300 ke andar kuch spicy dikhao. Peanuts nahi hona chahiye.” | Check the ₹300 cap, peanut exclusion and response language. |
| Group | Create a group link and open it in a private window. | Add a dish as a guest. Review the updated total as host, revoke the invite and verify the guest cannot check out. |
| Memory | After a non-cancelled order, ask “Show my usual.” | Tighten the profile or spending limit and check eligibility again. Disable or reset memory in Preferences. |

The project owner confirmed dictation and audible playback on a real device. Chrome automation independently checked transcript review, permission errors and playback dispatch. The opening meal suggestion follows Indian local time. If an AI service fails, inspect the cart before retrying and continue through Explore.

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

## Fresh evaluation on December 23

Start with the [dashboard](https://twiggy-genie-plum.vercel.app/evaluation). The fresh pass was 34/40. Two agent turns lacked final checks. Open the six separate rechecks and show how four passed, bringing the latest result per case to 38/40. Compare the unchanged original run below it. In case 31, an unsafe verbal suggestion about soy was enough to warrant a fix even though no item was added. Empty searches now retain the exclusions and ask about another dish. In case 2, the agent no longer needs a model response solely to request a preview. The recheck produced one confirmed ₹270 order.

## What changed after the original live run

I kept the [original 27/40 result](reports/attempts/1797956158003/eval-summary.md). In case 1 the model completed search, add and preview, then the turn timed out after 52.446 seconds. The secure preview already had the final price. I stopped the Gemini loop at that point and rendered the server's actual item, price and ETA. On [retry](reports/attempts/1797956158003/rerun/eval-results.csv), case 1 took 10.918 seconds. The test clicked through simulated consent, found exactly one matching order and verified the empty cart.

In case 2, “get me a light jain lunch” originally produced choices without a checkout. I made direct purchase language select one eligible item and request a preview. The rerun confirmed a ₹270 Millet Khichdi order in 18.203 seconds. The model still cannot approve payment or placement.

On the [public dashboard](https://twiggy-genie-plum.vercel.app/evaluation), I show the first run and expand the retry history. The 22 December results include 38 passes across the latest attempt for each case. The two failures illustrate why an assistant should ask before substituting an unavailable dish. There was no matching chicken biryani in Delhi or Pune. Neither cart changed. I leave both cases in the denominator.

## A request with no order verb

A customer might simply say “masala dosa for two.” The quantity parser already understood two, but the permission rule only allowed cart changes when the sentence included an action verb. A request with a dish and portion count can now reach preview. Selecting a different dish fails before mutation. Questions and browsing prompts remain read-only. The [policy regression tests](tests/policy.test.ts) cover all three cases. This finding came from reviewing the dataset against the code.

For the local demonstration I also interrupted the order stream. Both desktop and mobile browsers made another cart request using the polling fallback. The voice tests simulated an unavailable browser API, a permission error and a successful transcript. The text remained editable and no chat request was sent automatically.

## Live demonstration checklist

- [ ] Open [the production site](https://twiggy-genie-plum.vercel.app), create a test account and set vegetarian plus peanut avoidance.
- [ ] Open Explore and compare menu prices, allergen flags and unavailable controls.
- [ ] Ask for something spicy under ₹300. Expand the trace and read the actual tool name, timing and result.
- [ ] Ask “Bhai, 300 ke andar kuch spicy dikhao. Peanuts nahi hona chahiye.” Show the server’s ₹300 cap, the menu labels and the editable cart.
- [ ] Use Read aloud on the response. Explain that an omitted menu label cannot establish absence and that cross-contact is unknown. Dictate a second request, inspect the draft and clear it without sending.
- [ ] Increase a quantity. Show that a budget conflict leaves the existing cart unchanged.
- [ ] Open a group link in a private browser. Contribute an eligible item and revoke the link as host.
- [ ] Review the full cart total and estimated arrival. Confirm, show the persisted timeline and cancel before preparation.
- [ ] Open /connect and generate a short demonstration credential. Keep the token off screen. Revoke it afterward.
- [ ] Run the contract and explain the duplicate-placement assertion. Open /evaluation and distinguish measured results from unavailable fields.
- [ ] Run `npm run smoke` and `npm run contract -- --inspector` with APP_URL set to `https://twiggy-genie-plum.vercel.app`. Both checks passed at this origin.
