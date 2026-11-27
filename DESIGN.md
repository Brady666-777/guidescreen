# GuideScreen interaction design

## Goal

Help low-vision users search, understand pages and navigate with fewer operations. The AI should answer the information need first. Extracted controls bind suggestions to real webpage targets; they are not a substitute for understanding page content.

## Main browsing loop

1. Enter a goal and prepare a search, or analyze the current page without a question.
2. Confirm a search before navigation. Current-page analysis does not require text input.
3. Hear an English summary and the first three numbered suggestions. Additional results remain available in the sidebar.
4. Select a suggestion, inspect its target and explanation, then confirm the action.
5. After a confirmed click changes the page, optionally analyze and read the new content. Without evidence of change, report uncertainty instead of success.

Follow-up analysis is currently a fresh request, not a retained conversation. The search and page-question entry share a textarea; Ctrl+Enter searches the web. A clearer separation and conversation history remain future work.

## Keyboard focus

The sidebar is a separate extension document. Highlighting must not move webpage focus. Selection moves sidebar focus to confirmation; cancellation returns to the chosen suggestion. Alt+1-9 uses physical number-row key codes to tolerate layouts where Alt changes the generated character.

Optional focus containment wraps Tab across visible, enabled sidebar controls, skipping hidden, disabled, inert and collapsed content. A mutation observer repairs focus lost when UI controls are removed. It does not intentionally pull focus back from browser chrome or another window. An explicit Return to webpage control provides an exit. Operating-system shortcuts and permission prompts can still take focus.

Browser keyboard focus and NVDA's browse cursor are distinct. A webpage's active element alone does not prove that physical keyboard input reaches it. Live testing is required; mocked browser tests cannot settle this boundary.

## Text-field workflow

A dedicated Text fields on this page menu reads visible standard text inputs directly from the current DOM snapshot without calling the model. It is independent of AI suggestions. The menu identifies field labels, types, placeholders and unavailable states; the existing target cap still applies.

For supported non-password fields, choosing a field opens a labelled sidebar editor. The placeholder is shown as a persistent hint and as the editor placeholder, never as entered content. The user explicitly chooses Fill webpage field to replace the website value. Native input/textarea setters and input/change events notify the page, followed by a short value check. Failure is reported if the field disappears or the value differs. No submit action is sent, but website event handlers may react automatically.

The draft remains in sidebar memory only and is cleared after successful filling, cancellation or another selection. It is not appended to model requests, stored settings or research logs. Existing webpage values are not copied into the sidebar. Passwords, custom editors, embedded frames and unsupported fields require manual handling.

Manual entry remains a fallback: validate the target, close the sidebar from the background process, then refocus the field. Chrome 141+ provides the close API; unsupported versions receive fallback instructions. The user can reopen GuideScreen with Alt+Shift+G. This handoff does not preserve transient sidebar summaries or research event history.

## Speech and user control

Automatic read-aloud defaults on and can be disabled. With it off, live status text can be read by a screen reader. Reading speed, pause/resume, stop and replay remain available. Avoid simultaneous GuideScreen and NVDA speech in controlled study sessions.

The microphone listens for one phrase after an explicit button press. Browser recognition may use an online service. Only recognized microphone input is interpreted as a command; webpage text and model responses cannot trigger voice commands. A separate microphone setup page requests access and immediately releases its test stream. Field-editor dictation is not yet implemented.

Escape cancels a selected step, exits the suggestion list, or stops pending work depending on context. Cancellation cannot undo actions already dispatched. File selection, browser permission prompts and unsupported interactions remain user-controlled.

## Architecture choices and limits

The original drafts informed semantic extraction and the summary/options loop. The implementation uses stable element IDs, locatable content regions, and labels that do not expose input values. It uses native buttons rather than pretending action choices are listbox selection, and avoids an incorrectly modal webpage overlay.

Targets are validated against the originating document and snapshot and checked again for changed labels, state, links and field properties. Click and fill authorization is consumed before mutation. Filling does not chain into automatic AI analysis. Google AI Overview content remains distinct from verified source facts.

The prototype does not implement universal TYPE_AND_SUBMIT, model-generated goal refinement, full conversation history, complete experiment management or universally reliable browser focus transfer. Optional auto-analysis is limited to the implemented search and confirmed-navigation flows.

## Evaluation

Automated tests cover request validation, extraction, target identity, stale actions, explicit confirmation, keyboard navigation, speech state, microphone recovery, field filling and persistent pairing. Speech and extension APIs are simulated in several tests. Real speakers, recognition, installed-extension permissions, Windows focus and NVDA coexistence need manual verification.

Use low-vision participant tasks to evaluate completion accuracy, time, navigation effort, replays, recovery, unintended actions and perceived effort. Do not equate dispatched clicks with success or automated test passes with accessibility validation. Real pages may require login, consent, CAPTCHA handling or waits for dynamic content.

See [the evaluation plan](docs/BASELINE-EVALUATION.md) for the proposed NVDA comparison and [the changelog](CHANGELOG.md) for earlier design stages.
