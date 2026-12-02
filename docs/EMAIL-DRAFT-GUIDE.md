# Gmail email guide

The guide supports opening a compose window, entering recipient/subject/message, reviewing, editing, keeping a draft, and explicitly sending. It operates locally without sending compose or inbox content to AI. Adding attachments is not implemented; any existing attachments must be checked in Gmail.

## Keyboard workflow

### Read unread email

On Gmail's arrival prompt, **Alt+1** now opens unread inbox conversations; **Alt+2** still starts Compose. The always-available **Read unread emails (Alt+Shift+U)** button starts reading later. This navigates Gmail to `in:inbox is:unread`; opening a conversation may mark it as read.

The sidebar lists sender, subject, and received time for eight loaded conversations at a time. **Alt+1–8** opens the corresponding conversation; **Alt+9** advances the local list page (or returns to its first page). **Alt+D** refreshes the loaded unread list. This is not server-side pagination across the entire mailbox.

Opening reads the sender, subject, and full body of the last expanded message in that conversation. Collapsed messages and attachments are not read. **Alt+1** reads again, **Alt+2** opens the next unread conversation, **Alt+3** returns to the unread list, and **Alt+4** composes a new message to the sender with a Re: subject. This last action is explicitly a new message, not a threaded Gmail reply; the existing body editor and separate final send review apply. Existing compose drafts must be handled before creating it.

Content is extracted locally and spoken without Gemini. No links or attachments are opened automatically. Changed rows, unexpected opened subjects, and changed message navigation reject readback. Unsupported Gmail markup fails explicitly. English Gmail fixture tests cover these paths; live mailbox compatibility remains unverified.

### Compose and send

1. Open Gmail through GuideScreen, then press **Alt+E** to start the Email guide below the search/question form.
2. If no compose window is open, choose **Open Compose** with **Alt+1** and confirm with **Alt+C**. The guide verifies that the window appeared.
3. When multiple drafts are open, select the intended one. Alt+1–4 selects the first four; Tab and Enter reach every item.
4. Select a suggested field and type inside GuideScreen. **Alt+C** or **Ctrl+Enter** applies that field only. Existing subject/message text is shown before replacement; recipient entry adds one address.
5. After all fields are present, **Alt+4 — Review and send** opens the final review directly, without sending. Alternatively, select **Review draft** to read the current recipients, subject, and body and choose editing, keeping the draft, or sending. After **Keep as draft**, **Alt+3 — Review and send** remains available.
6. Choose **Send email** to open the separate final confirmation. Review the message and recipient list, then press **Alt+Shift+S** or activate **Send this email now**. Alt+C, Ctrl+Enter, and the general voice confirm command do not send.
7. GuideScreen reports success only after the selected compose window disappears and a new Gmail Message sent notice appears. If this is not verified, it reports an uncertain outcome and does not retry. Check Sent before any further attempt.

Escape cancels an armed send confirmation, or pauses the guide otherwise. Unsubmitted text stays in this sidebar's memory until it closes. Pausing cannot undo a send already dispatched. The current final confirmation defaults focus to Cancel sending.

On the draft review screen, **Alt+4 — Read entire email** refreshes the selected draft from Gmail and speaks all recipients, the subject, and the full message without AI summarization. It also remains available after keeping the draft. Explicit reading works even when automatic reading is off, and does not edit or send the email. If the draft cannot be refreshed, the guide reports the error instead of reading an outdated copy.

Email operation announcements play after focus is restored, so focused-control speech does not replace the review or instructions. Alt+Escape remains available to return to the webpage; plain Escape cancels final send confirmation or pauses the email guide.

## Navigation and recovery

Gmail may report loading when opening Compose without replacing its document. The guide checks the injected reader's document identity rather than cancelling solely on loading. Same-document transitions preserve the workflow; a different page address, replaced document, or changed active tab pauses it. The general page reader does not clear an active email task on Gmail's loading event.

Every action is bound to the active tab, document, and selected compose window. Subject/body edits compare the current field with its previously observed value before replacement. A conflict retains the sidebar text and asks for review. Recipients must become recognized Gmail recipient tokens; pending or unsupported recipient controls cause an explicit error. No failed step is automatically retried.

Use **Check open drafts again** to refresh after an error, then select and review the intended draft. Do not open another Compose window blindly. Existing rich-text formatting and signatures are replaced with plain text when applying a body edit.

## Sending checks

- The recipient, subject, and body must be present, with no unfinished recipient entry.
- One enabled Send button must be identified within the selected compose window.
- Preparing Send creates a one-use review token bound to that draft's current contents, with no time limit while the review remains active. Users can listen or pause at their own pace.
- Explicit sending rechecks the draft contents, unfinished recipient entries, and enabled Send control. Changed contents, an invalidated token, or a prior send attempt for that draft in the same document session block sending. Closing or pausing the guide still requires a new review.
- The token and attempt are consumed before dispatch. Duplicate inputs cannot send twice, even if success verification fails.
- An already-visible Message sent notice is not accepted as new success evidence. Closing the compose window alone is insufficient.
- These checks do not prove delivery to the recipient. They verify Gmail's visible send acknowledgement.

## Implementation and validation

- `extension/email-task.js`: task state, field editor, choices, keyboard routing, review, send confirmation, navigation identity checks, and retained edits.
- `extension/gmail-draft.js`: compose-scoped discovery and operations, field verification, identity checks, send authorization, and success detection.
- `extension/panel.js`: integration with speech, general navigation, cancellation, and ordinary page workflows.
- `e2e/email.spec.js`: locally fulfilled Gmail fixtures and a keyboard-only integration test. No real account is used.

Latest focused validation: all 4 email browser tests passed, including a simulated one-hour review, changed drafts, unfinished recipients at send time, uncertain outcomes, and duplicate-send prevention. These tests use local fixtures and do not send real emails.

Live Gmail retesting remains pending. Gmail may change its editor, recipient tokens, or notification markup; unsupported states must fail visibly. Reload the extension and refresh Gmail before retesting. Stop and report the first failure without direct website or connector assistance. Live sending requires the user's explicit instruction for the intended message.

## Confirmation shortcut

Alt+C is registered as a Chrome extension command and routed only to the visible GuideScreen sidebar in the originating Chrome window. This allows confirmation while focus is on Gmail. The local sidebar shortcut uses the same action. Ctrl+Enter is an alternative for applying a field or confirming Compose while the email guide is active; outside it, Ctrl+Enter retains web search behavior. Neither shortcut activates final Send. If Chrome leaves Alt+C unassigned due to a conflict, assign Confirm the current GuideScreen step at chrome://extensions/shortcuts after reloading the extension. Physical shortcut delivery still requires live verification.

## Gmail arrival prompt

With the sidebar visible, entering Gmail or opening GuideScreen on Gmail offers Read unread emails, Compose an email, and Not now. Detection reads only the active tab URL and does not inspect the mailbox or call AI. Read unread emails lists loaded unread inbox conversations locally; selecting a conversation opens and reads it. Compose enters the guided workflow. The prompt does not move keyboard focus and appears at most once per tab visit to Gmail in the current sidebar session. It is suppressed while the sidebar is hidden or an email task is active. Disable it with Offer the email guide when I enter Gmail in Setup and preferences. Other email websites are not detected by this version.

When the Gmail arrival prompt is visible, Alt+1 lists unread emails, Alt+2 starts composing, and Alt+3 dismisses it. These choices are announced aloud. Prompt shortcuts take precedence over older page suggestions, ignore held-key repeats, and support the main number row and numpad. Escape also dismisses the prompt. After dismissal, normal page shortcuts resume.
