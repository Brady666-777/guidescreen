# Gmail hello-world test

Requested draft:
- Recipient: bradywuu@gmail.com
- Subject: testing subject run some test
- Message: hello world

## Run 1 — setup blocked

The connected Chrome session exposed only chrome://extensions/ and chrome://newtab/. No GuideScreen sidebar or Gmail page was available.

Expected: GuideScreen open on Gmail, ready to start the email draft guide using Alt+E.

Actual: The test could not start. This is an environment/setup blocker, not evidence of a draft-controller defect.

No navigation, field entry, draft creation, or email sending occurred. No direct-browser task fallback or mail connector was used. The local service was not tested because the draft-only workflow is local and does not call it.

Resume with Gmail and GuideScreen open in the connected Chrome session. Use the supplied recipient, subject, and message. Stop on the first failure. The implemented draft guide cannot send, so a successful run can verify a draft only; do not bypass this limitation using a separate send tool.

## Run 2 — November 30, 2026: search-result selection blocked

Driver: Browser Use, keyboard events delivered to the GuideScreen sidebar. No native Computer Use actions were performed in this resumed run after the user prohibited them. A sidebar and fresh-tab setup already existed; the test restarted its query through GuideScreen rather than opening Gmail directly.

Passed steps:

1. Inspect the sidebar: visible, with the email draft guide available.
2. Alt+Q, Ctrl+A, enter Gmail, Ctrl+Enter: the confirmation displayed the correct Gmail query.
3. Shift+Tab to the automatic-analysis checkbox, Space to disable it, Ctrl+Enter: GuideScreen opened Google results.
4. Alt+L: local page-control discovery returned 27 main-page buttons with no AI request.
5. Enter Gmail in the filter: 21 matching controls; the first was the Gmail - Google result pointing to mail.google.com.

Failed step:

- Input: Tab, then Enter, using Browser Use's CDP keyboard events.
- Expected: Select the first Gmail result, reveal the Selected step confirmation, and focus its confirmation button. No navigation should occur yet.
- Actual: The Gmail result button was focused and enabled, but the proposal remained hidden and the selected target remained empty. The prior status remained unchanged.
- Follow-up: Read-only inspection confirmed the sidebar was visible, eight filtered control buttons were displayed, and the first Gmail link button held focus. No additional activation was attempted.

Classification: keyboard-selection failure in this test run. Root cause is unconfirmed. Browser Use key-event delivery and GuideScreen event/focus handling must be distinguished before attributing this to the product. Automated Playwright selection tests passing does not establish that this live Browser Use sequence works.

No Gmail navigation, recipient entry, subject/body entry, draft creation, AI request, or send occurred in this run. No direct website action or mail connector was used as a fallback.

Suggested next diagnostic: reproduce Tab then Enter on a local sidebar fixture using the exact Browser Use event sequence and compare with a physical Enter key. Investigate focus settling and event semantics before changing selection behavior. Restart the live test only after that issue is resolved or the test driver is corrected.

## Run 3 — November 30, 2026: Compose opened, workflow interrupted

Driver: Browser Use only; all task inputs were keyboard events delivered to GuideScreen. No native Computer Use or mail connector was used.

1. Prepared and confirmed a new Google search for Gmail with automatic AI analysis disabled.
2. Used Alt+L and the Gmail name filter to find the mail.google.com result.
3. Sent Tab separately and verified that the first result button held focus. Sent Enter with its carriage-return text and unmodifiedText fields. The Selected step confirmation appeared. This points to driver event semantics or timing in Run 2, not an established product selection defect; both variables changed in this rerun.
4. Confirmed the link with Alt+C. GuideScreen verified a changed page address and identified Gmail.
5. Started the draft guide with Alt+E. It reported no compose window and offered Open Compose.
6. Selected Open Compose with Alt+1 and confirmed with Alt+C.

Blocking result:

- Expected: Verify the compose window and offer the recipient-entry step.
- Actual: The email workflow became hidden. Email status remained Confirm opening a new compose window. Main status was Page navigation started. Analyze again after it loads. Focus moved to Stop.
- Read-only diagnostic inspection counted one visible Gmail compose dialog containing a subject field. No inbox/message contents were read for this diagnostic. Compose therefore opened, but the guide did not continue to recipient entry.
- Likely area: loading/navigation handling pauses the email task and clears its UI during Gmail's compose transition. This is an inference from the resulting UI and current event handlers; an event trace was not collected.

Stopped at this failure. No recipient, subject, or message was entered and no email was sent. An empty compose window remains open. The next fix should distinguish a same-document compose transition from a real document replacement, preserve the selected draft through the former, and continue cancelling on genuine navigation or tab changes. Do not blindly retry Compose and create duplicate drafts.

## Run 4 — November 30, 2026: Playwright setup blocked

The user requested Playwright and authorized trying to send the previously supplied test message. A reusable live runner was added at `scripts/test-gmail-live.mjs`. It operates only GuideScreen UI, verifies the exact test recipient/subject/body before Send, and stops at the first failure without direct Gmail or connector fallback.

Playwright connected over Chrome's existing CDP endpoint. An initial inventory exposed a GuideScreen page, but the actual run found zero visible GuideScreen sidebars. It stopped at that setup condition before any task input. No search, message entry, or Send was attempted.

Detailed local output: `test-results/gmail-live-playwright.json` (ignored by Git). Resume only after opening the sidebar in the intended Chrome window. The live runner defaults to draft verification; `--send` enables its final explicit UI confirmation and should only be used when the user has authorized sending the fixed test message. This run did not establish live email compatibility or successful sending.

## Follow-up setup attempt — November 30, 2026

Playwright opened a fresh Google tab and dispatched Alt+Shift+G. Chrome did not expose a GuideScreen sidebar afterward. An attempt to open the actual sidebar through the extension setup API could not proceed because Playwright did not expose the GuideScreen background worker. No Gmail task actions or send occurred. Native Computer Use remained prohibited and was not used. The opening-shortcut behavior is a test-driver/setup limitation, not evidence that the email flow failed. A fresh Google tab remains open.
