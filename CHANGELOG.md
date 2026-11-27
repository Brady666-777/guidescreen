# GuideScreen changelog

Earlier release notes are retained here in English. Historical test totals describe the recorded run at that stage; they are not the current suite size or proof of a completed user study. The manifest still reports 0.3.4; the subsequent work below has not received a new version number.

## Unreleased: keyboard navigation and text fields

- Added optional sidebar-wide Tab/Shift+Tab containment with recovery for removed or hidden controls and an explicit Return to webpage control.
- Added Alt+1-9 selection using physical number-row codes, with numpad support. Selection remains separate from execution. Windows can intercept Alt+Escape.
- Prevented passive hover, including hover caused by scrolling under a stationary pointer, from overriding the selected target's highlight.
- Added native text-field detection, read-only metadata, a dedicated field menu independent of AI/local service availability, and field options independent of model suggestions.
- Added a sidebar text editor and explicit Fill webpage field action. It uses native setters, sends input/change events, checks the resulting value, consumes stale authorization and sends no submit action. Passwords require manual entry. Drafts are not logged, saved or added to model requests.
- Added placeholder hints to the field menu and sidebar editor without treating them as entered text.
- Retained manual focus as an explicit fallback, closing the sidebar and refocusing from the background process on supported Chrome versions.
- Automated verification before the documentation update: 29 Node tests and 8 browser tests passed. Coursera's Search catalog and Search for a role fields were detected live. A previous active-element check did not prove OS keyboard transfer; the revised filling workflow still needs installed-extension verification on Coursera.
- Rewrote setup/design documentation in English and moved earlier history into this file.

## Persistent pairing, microphone recovery and evaluation documentation

- Reused the local connection code across service restarts via `.local/connection-code`, excluded from Git. Saved it in Chrome local storage with migration from session storage. Ephemeral test services retain temporary codes.
- Added a microphone setup tab and actionable recognition errors after reproducing a not-allowed failure in the installed sidebar. The setup check immediately stops its audio tracks.
- Initially added suggestion-only Tab wrapping, confirmation focus and cancellation return. Sidebar-wide wrapping above supersedes that behavior.
- Added the NVDA + Chrome versus NVDA + Chrome + GuideScreen evaluation plan and a header-only results template.
- Recorded validation at that stage: 28 Node tests and 6 browser tests passed. Real microphone recognition and participant evaluation remained pending.

## v0.3.4: quiet screenshot fallback

When Chrome denies screenshot permission, disable and save the screenshot preference. Continue text-only analysis without replacing or speaking over the successful summary status. Show a quiet Text-only analysis note. Users can explicitly re-enable screenshots. Regression checks verified that a subsequent analysis does not retry denied capture.

## v0.3.2: screenshot failures no longer block analysis

Reproduced captureVisibleTab permission failure in the installed extension despite ordinary HTTP/HTTPS access. Added before/after active-page checks, text fallback on capture failure and rejection if the active page changes. No all-URLs installation permission was added.

At this stage the fallback notice was displayed and spoken, and the screenshot preference remained enabled; v0.3.4 superseded those details. Live installed-extension analysis returned an English summary and four suggestions. Added tests for capture success, denial, navigation during capture and image omission in the panel/API flow. See [Chrome screenshot permissions](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab).

## v0.3.1: English-first testing

Switched interface messages, model responses, recognition and read-aloud to English. Migrated saved Chinese settings to en-US. Requested translation of meaning rather than pinyin. Selected an English synthesis voice where available, reporting an error when installed voices contain none. Preserved original webpage labels and source excerpts.

Commands included choose one, select three, confirm, read this page, repeat, pause reading, resume reading and cancel. Recorded validation: 24 Node tests, 5 browser tests and the offline flow passed. A real Gemini request using a Chinese question and a previously saved SFU snapshot returned English output; this was not a fresh verification of library hours. Physical voice quality remained unverified.

## v0.3.0: speech-first browsing

Added automatic summary reading and the first three numbered suggestions, repeat/pause/resume/stop controls, speed preferences, Ctrl+Space and Escape behavior. At this historical stage Chinese and English speech could be selected; v0.3.1 made testing English-first.

Introduced single-phrase microphone input: a goal prepares search, choose previews, confirm acts, cancel stops, repeat replays and read this page analyzes. Only recognized microphone text is interpreted as commands. Added optional automatic analysis after a confirmed action produces an observed page change, larger text/buttons and folded setup controls.

Recorded validation: 23 Node tests, 5 browser tests and the offline summary flow passed. Speech synthesis and recognition were mocked; microphone permissions, actual audio, recognition accuracy and NVDA interaction still required manual checks.

## Repeatable automation and Playwright setup

Initialized project-local Playwright dependencies and configuration using the official initializer. Added Node regression tests, browser tests, an offline extraction-to-panel flow and a real-site/model flow. A fixture with 300 unrelated menu controls checks main-content prioritization.

The live script uses an isolated service, temporary connection code and random available port. It calls the configured model and may incur costs. It fails on site or model problems, detects SFU BotStopper pages and saves evidence without bypassing them. Reports include report.json, regression.txt and panel.png in separate offline/live directories. Browser APIs in the panel are still simulated; this is not complete installed-extension end-to-end coverage.

## v0.2.5: main-content-first analysis

Added pageContent with up to 24,000 characters of main text preserving line breaks, tables, capture time and URL. Prioritized main content in semantic blocks and target extraction. Gemini answers the question before proposing labelled next steps; target IDs ground actions rather than dominate summaries.

A live SFU Library hours capture and Gemini request returned statuses/hours for library and service areas plus four follow-up suggestions. Dates or times missing from the page must not be inferred, and collapsed content is not assumed read. Recorded validation: 25 tests passed. Server prompt updates required a service restart, with extension reload and webpage refresh for extraction changes.

## v0.2.4: optional ongoing browsing access

Added an explicit grant/revoke flow for ordinary HTTP/HTTPS website access. Temporary activeTab access remains available through the toolbar action. Permission grants do not themselves call the model. Without ongoing access, Google search analysis requests the necessary Google origin separately.

## v0.2.3: organic search results

Extracted up to 20 visible Google organic results in page order, including title, URL and preview. Prioritized their real links over unrelated controls within the 250-target cap and displayed them independently of model recommendations. Selection highlights the title link; opening remains explicit. Previews are not destination-page evidence. Google layout changes can affect extraction.

Recorded validation: 24 tests passed and all nine supplied results/previews were extracted on the user's then-current SFU hours search page. Updating extraction required extension reload and webpage refresh, not a model-service restart.

## v0.2.2: Google AI Overview content

Added visible AI Overview regions and source links, with main-role support and prioritized extraction. The sidebar displays original overview text, highlights its region and exposes source links. A region can be focused but cannot be clicked wholesale. Source links require confirmation.

The model distinguishes overview claims from verified source facts. Delayed or collapsed content requires a fresh analysis once visible. Recorded validation: 23 tests passed, covering extraction, priority under target limits, changed-content rejection, plain-text rendering and source confirmation. Extraction also worked on a user's live Google page; mocked panel tests did not establish full installed-extension coverage.

## v0.2.1: actual-page highlighting

Added a gold outline and translucent overlay on the real target when hovering or focusing a suggestion. Offscreen targets scroll into view. Cancellation, new analysis, actions and target invalidation clear the overlay. Highlighting does not click, focus the webpage or modify the target's original styles. Later selection/hover fixes refine the behavior.

## v0.2: confirmed web search

Added a search proposal with exact query text, separate confirmation, navigation in the current tab and optional analysis after loading. Search does not require model rewriting. Cancellation, permission denial, stopping and tab changes prevent navigation that has not yet been sent. Search can start from a new/internal tab without first extracting its DOM.

Recorded validation: 21 tests passed, including query encoding, permission denial, cancellation, stopping while waiting, tab changes and redirect checks. Real Gemini simple responses and structured suggestions on a fabricated page snapshot had been tested. Installed permission dialogs and NVDA behavior remained separate manual checks.

## Initial prototype

Implemented a Manifest V3 sidebar, text goals, DOM text/headings/regions/tables/controls and focus extraction, native Gemini structured generation with optional image input, and an OpenAI-compatible alternative. Added stable element IDs, snapshot/document validation, single-click confirmation, status comparison, stop/cancel/repeat and in-memory study-event export.

The design drew on the annotated proposal's focus awareness and explicit authorization, and the literature review's summaries, semantic options, exploration and goal refinement. It corrected draft issues such as regenerating IDs on every extraction and using input values as labels. It did not implement arbitrary typing/submission, universal automatic navigation, goal-history management or a complete research study.

Initial recorded browser coverage included extraction, password-value exclusion, stable IDs, stale snapshots, clicks and heading focus. Early setup notes listed 20 Node tests and 5 browser tests; later entries above supersede these counts.
