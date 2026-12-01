# GS-AMAZON-01: reusable hoodie shopping walkthrough

## Reuse instruction

When asked to run **GS-AMAZON-01** or the **saved Amazon hoodie test**, read this scenario and its saved baseline instead of generating a new plan. Do not start a browser or mutate a cart merely because this file is read. Execute only when a new run is requested.

This is an agent-assisted development walkthrough, not a low-vision participant study. The goal is to measure how much of the workflow GuideScreen supports without direct browser assistance.

## Fixed task

1. Enter **Amazon** in GuideScreen's web-search field and confirm the search.
2. Open the official **Amazon.ca** result. Identify it from the current page; do not assume it still has the same option number.
3. Use **Find text fields**, select Amazon's search field, and enter **hoodie** in GuideScreen.
4. Fill the field with **Alt+C**. Verify the offered form action, then separately confirm submission. Test the new post-fill form-action feature before requesting another AI analysis solely to find Search.
5. Open the first displayed hoodie product result. Record whether it is sponsored and whether it is for adults or children; do not silently substitute another result.
6. Look for **Medium**, otherwise **Large**. If neither is available, record the blocker. Record the actual sizing category and colour. Do not interpret a child's Medium as an adult Medium.
7. Inspect the cart locally for an existing instance of the test item before adding anything. Reuse an existing matching item when possible; do not add duplicates on every test run. Record deviations from the original workflow.
8. Add at most one test item when needed and permitted by the requested run. Attempt to reach the checkout entry or review stage for that item only.
9. **Never place an order as part of this saved test.** If checkout includes unrelated items, stop and report the count rather than purchasing them or modifying the user's other cart contents. Report whether the test item remains in the cart.

## Preflight and measurement

- Identify the intended Chrome session and GuideScreen sidebar.
- Record the current commit and whether local modifications are present.
- Check the backend. Log any required restart as setup assistance rather than erasing the failure from the results.
- Verify the installed extension has the features under test. Reload/refresh only as necessary and record it.
- Reuse the saved task and baseline. Re-read current controls, size availability, price and cart state. Never reuse stale DOM IDs, snapshot IDs or action authorizations.
- Use GuideScreen controls first. Record every direct browser action, pointer click, retry, permission prompt and failure as assistance or overhead.
- Record elapsed task time and counts only if measured during the new run. Do not invent missing historical timings.
- Do not send checkout addresses, payment data or unrelated cart content to an AI model without applicable user authorization. The baseline's permission was for that specific walkthrough, not a reusable blanket permission.

## Saved baseline

[Original run, 2026-11-29](amazon-hoodie-baseline-2026-11-29.json)

The run reached the checkout entry point without placing an order. GuideScreen searched Amazon, filled and submitted hoodie, and opened the first product. Direct browser assistance selected Black, children's Medium, at a displayed CA$21.20, then added one to cart. Checkout showed 33 items, so the run stopped.

These are historical observations, not current prices, availability or cart contents. The item was left in the cart at the end of that run; verify its present state before any new mutation.

Known failures: local service startup, failed automatic follow-up inspection after navigation, and assisted size selection. A pointer click was also used to select the search field. No participant study, NVDA comparison, measured timing or completed purchase was recorded.

## Regression priorities

- Filling hoodie leads to a separately confirmed same-form Search action without a new model request solely to identify the submit button.
- Alt+number, field selection and confirmation preserve predictable focus.
- Fast typing produces ordered character speech rather than dropping letters.
- Navigation invalidates stale targets and recovers gracefully if automatic analysis fails.
- Size controls can be identified and operated; if assistance is required, report it rather than crediting GuideScreen.
- Mixed-cart checkout is clearly identified without proceeding to an unintended order.

## Results storage

Keep this scenario and the baseline unchanged when rerunning. Save each new result separately under `test-results/amazon-hoodie/<run-id>.json`, using the adjacent template. Generated results remain Git-ignored. Promote only a reviewed, redacted report into documentation if requested.

This saves the test plan and baseline, not an offline replay of Amazon. Live AI requests may still be needed to test summary/suggestion features. An API-free mock Amazon fixture and automated end-to-end replay are not implemented by this scenario document.
