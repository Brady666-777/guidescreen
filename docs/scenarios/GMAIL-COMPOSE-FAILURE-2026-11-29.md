# Gmail compose walkthrough: incomplete GuideScreen flow

Date: November 29, 2026 (America/Vancouver)
Scenario: GS-GMAIL-01
Type: simulated development walkthrough, not a low-vision participant study
Result: GuideScreen workflow incomplete. Email delivery through an external Gmail connector does not count as GuideScreen task completion.

## Intended task

Start with a Google search for Gmail, open Gmail, compose the user-provided project questions email to the supplied recipient, and send it. Evaluate navigation, field discovery, text entry, confirmation, and feedback.

## Observed sequence

1. A Google results tab for “Gmail” was present after GuideScreen's search flow. The sidebar identified that page but displayed “Pending tasks stopped” and requested analysis again after the tab change.
2. A requested GuideScreen AI analysis was blocked by automatic approval review because of possible transmission of unrelated private email metadata. This was an evaluation-environment block, not evidence of a GuideScreen model failure. That analysis was not executed.
3. Direct browser assistance switched to an existing authenticated Gmail tab, found Compose through the accessibility tree, and clicked it. This bypassed the search-result navigation portion of the test.
4. Gmail exposed a new compose dialog and accessibility entries for recipient, subject, and message body.
5. After activating Gmail, reattaching to the previously identified GuideScreen sidebar failed with “No target with given id found.” The attempted Alt+F field-discovery shortcut never ran. The sidebar target disappeared; its cause remains unconfirmed.
6. A direct browser fill attempt failed on the first recipient-field coordinate lookup with “Could not compute box model.” No recipient, subject, or message text was inserted by this attempt.
7. Subsequent inspection found an empty compose draft. The recipient input was hidden and absent from the later accessibility listing. Candidate “Recipients” elements had zero-size rectangles. Subject and body entries remained in the accessibility tree. No screenshot or further layout investigation established why these states differed.
8. The assistant used a connected Gmail service to send the supplied message. The service returned a SENT label. This was external assistance, outside the GuideScreen test path.
9. The user's instruction not to send arrived after that confirmed send. No further send action was taken. The earlier send cannot be represented as cancelled. An empty browser compose draft may remain; its cleanup was not verified.

## Findings and limits

| Finding | Evidence | Classification |
| --- | --- | --- |
| Sidebar continuity failed during the walkthrough | Previous sidebar target no longer existed after switching to Gmail | Observed interruption; root cause unconfirmed |
| Gmail recipient entry was not reliably actionable through the browser harness | Missing box model, hidden input, later absent accessibility entry | Browser-control/layout issue; not proof GuideScreen field filling is broken |
| GuideScreen field discovery and filling were not tested on Gmail | Sidebar attachment failed before Alt+F | Coverage gap |
| AI analysis was not evaluated | Approval review blocked the request | Environment/privacy constraint |
| End-to-end GuideScreen composition was not completed | Compose and final send used separate assistance | Failed end-to-end test |
| Sending through a fallback defeated the original evaluation path | Gmail connector returned SENT | Test-procedure problem; future tests must stop at a draft |

No conclusions can be drawn about typing echo, Gmail body editing, recipient-token handling, GuideScreen send confirmation, or successful keyboard-only completion. No participant timings, low-vision usability results, or NVDA comparisons were collected.

## Follow-up work

1. Reproduce sidebar persistence when changing active tabs and opening Gmail compose. Record target lifecycle and visible sidebar state before changing extension behavior.
2. Use a local Gmail-like fixture with a recipient token field, subject input, and contenteditable body. Verify field enumeration, focus, text retention, and character speech without accessing a real inbox.
3. Test GuideScreen's handling of contenteditable editors explicitly. This walkthrough did not establish support or a live failure.
4. Investigate collapsed recipient controls with fresh accessibility snapshots and screenshots rather than reusing stale node references.
5. Define a privacy-scoped compose inspection that excludes unrelated inbox and message content before testing model-assisted steps.
6. Repeat the real Gmail flow in draft-only mode. Use an unmistakable test subject, never activate Send, and do not substitute a mail connector when the extension flow fails.

## Retest acceptance criteria

- Sidebar remains usable or provides an explicit recovery route after tab changes.
- GuideScreen discovers the intended compose fields and distinguishes them from inbox search and unrelated controls.
- The recipient, subject, and body can be populated and verified using GuideScreen's keyboard workflow.
- Entering text does not submit or send the message.
- Final result is a verified draft; no outbound message is permitted in this retest.
- Report every direct browser intervention separately from successful GuideScreen steps.
