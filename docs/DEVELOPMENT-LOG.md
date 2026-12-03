# GuideScreen development log

Updated: December 3, 2026 (America/Vancouver)

This log summarizes the work recorded in the development conversation and repository. Earlier work is grouped by milestone because precise implementation dates were not recorded for every change. Implemented behavior, automated validation, and live walkthrough results are distinguished below.

## December 3, 2026 — visible reading speed and publication checkpoint

- Moved the existing Reading speed label and selector beside Pause reading and Stop reading in the persistent quick controls. It no longer requires expanding Setup and preferences or Connection and voice settings.
- Kept the same selector and settings handlers, preserving saved speed preferences and keyboard access.
- Verified visibility with Setup collapsed across all five task layouts: search, email, controls, fields, and page reading. Both existing shortcut browser tests passed after the move.
- This checkpoint publishes the reading-speed layout adjustment together with the focus recovery, delayed autocomplete, dialog handoff, and regression tests described below. Live Chrome popup-focus verification remains pending.
- Untracked UI/demo archives, demo-video drafts, credentials, and generated reports remain outside this commit.

## December 2, 2026 — sidebar focus recovery and page dialogs

- Added a browser-level Alt+Shift+F command that opens the sidebar and requests focus restoration in the matching Chrome window. Missing shortcut assignments appear in the existing conflict notice.
- Focus recovery remembers the sidebar control and text selection. It runs after GuideScreen fills and clicks, without a continuous focus-stealing timer. Explicit Return to webpage and manual field entry suppress automatic recovery.
- After a click, an observed page dialog brings its controls into the current sidebar task, resets old filters, focuses the first available choice, and announces the dialog. Further actions still require explicit confirmation.
- Fields advertising autocomplete now wait up to an additional 1.8 seconds for linked visible options, accommodating delayed address suggestions. Ordinary fields retain their existing short wait. Suggestions arriving later can still require Alt+L to refresh controls.
- Validation: 38 existing unit tests plus the new recovery-command unit test passed; 21 targeted browser tests passed. The panel test was extended to assert dialog handoff and passed again. Tests cover selection preservation, opting out for manual page entry, delayed suggestions without submission, existing native dropdowns, and dialog control selection.
- Limits: these are isolated browser fixtures and mocked extension APIs, not a live user-Chrome focus verification. Chrome can decline a window focus request; F6/Shift+F6 remains the fallback. Browser permission prompts, separate popup windows, and unsupported custom autocomplete structures are not mirrored. Reload the extension and refresh existing webpages to load the changes; the local service needs no restart.

## December 2, 2026 — development checkpoint

Prepared the Amazon product-selection correction and unread-email workflow for commit and publication, together with the previously committed Core 8 changes in `cf61abb`.

- Core 8 simplifies introductory shortcut guidance. Shopping filters and sort controls are separated from product items, with Alt+J switching views and expanded voice browsing commands.
- Amazon's persistent filter dialog no longer suppresses product selection; product-title links have snapshot priority while genuine modal dialogs retain their scope.
- Unread email supports eight-item lists, full expanded-message reading, repeat/next/back/refresh, and composing a separate reply message with explicit final sending. Reading does not call Gemini.
- Documentation describes read-status changes, loaded-list limits, unsupported collapsed thread content/attachments, and the distinction between a new reply message and a threaded Gmail reply.

Verification record: the full suite passed with **38 unit and 25 browser tests (63 total)**. After the final navigation/label changes, a parallel follow-up run encountered UI timeouts; a sequential rerun with a 60-second per-test allowance passed all **7 email and shortcut tests**. This rerun is functional evidence, not a performance measurement. No new live mailbox read/send or Amazon purchase was performed. Live compatibility remains pending.

Publication scope excludes the untracked UI/demo artifact ZIPs and folders, demo-video workflow/caption drafts, credentials, and generated test reports. No code changes were made during this checkpoint beyond the previously tested feature work.

## December 1, 2026 — unread email reading

Added unread inbox browsing through the Gmail arrival prompt (Alt+1) and Read unread emails (Alt+Shift+U). Loaded conversations are listed eight at a time with sender, subject and received time. Opening warns about Gmail marking mail read, verifies the selected subject, and speaks the last expanded message body in full. Read again, next unread, return to list, and refresh are available without AI. Stale rows and changed message navigation fail visibly.

Compose a new reply to sender creates a separate message addressed to the verified sender with a Re: subject, then uses the existing body editor/review/send flow. It is not a threaded reply and does not send automatically. Existing drafts block new reply creation. Collapsed thread messages, attachments and server-side mailbox pagination are unsupported.

Validation: 38 unit tests and 25 browser tests passed. Local fixtures cover list paging, full-body reading, next unread, new reply preparation without sending, changed rows/navigation, and existing draft/send safeguards. No live email was read or sent for these tests. Reload the extension and refresh Gmail for live verification.

## December 1, 2026 — Amazon product selection correction

Read-only inspection of the open Amazon hoodie results page found a persistent Filters region with `role=dialog` and a nonmodal cart pane. Neither should scope the main item list as an active overlay. The prior dialog heuristic could prioritize hundreds of filter controls and exclude product links from the limited snapshot and Controls on this page.

Updated task-dialog detection to exclude persistent filter regions and explicitly nonmodal panes, including when focus remains on a filter. Genuine modal dialogs retain priority. Product-heading links are now reserved early in the snapshot so product cards survive navigation/filter clutter and are available to both local selection and AI suggestions.

Validation: 38 unit tests and 24 browser tests passed; the Amazon-style fixture verifies title-link extraction, local selection, one explicitly confirmed click, filter-focus handling, and genuine modal priority. No live product click, cart change, or order was performed. Reloading the extension and refreshing Amazon are required for live retesting; AI selection quality itself remains unverified.

## December 1, 2026 (later) — full keybind coverage, Alt+C reliability, shortcut help redesign, page scrolling, and Alt+L item browsing

Commits covered: `57d837b`, `4b3d991`, `357079d`, `a93f887`. These changes were subsequently documented in `ff3f681`; earlier remote-branch observations are historical rather than current repository status.

### Implemented

- **Persistent Search/Question access and English consistency (`57d837b`):** Kept the *Search or ask a question* box visible across all tasks (`search`, `page`, `fields`, `controls`, `email`) instead of hiding it inside collapsed tools, improved spoken shortcut advice after analysis and step selection, and removed remaining Chinese punctuation/fallbacks from English UI speech.
- **Complete keybind coverage and spoken shortcut read-aloud (`4b3d991`):** Added dedicated `aria-keyshortcuts` and keyboard bindings for every function button in GuideScreen (including `Alt+W` Search the internet, `Alt+H` Read welcome, `Alt+G` Check page again, `Alt+I` Repeat status, `Alt+Shift+A` / `Alt+Shift+R` browsing access, `Alt+Shift+E` / `Alt+Shift+C` session log, `Alt+M` microphone setup, and `Alt+R` inside Help). Expanded spoken shortcuts (`Ctrl+` → `Control plus`, `Alt+` → `Alt plus`, `PageUp` → `Page Up`, `PageDown` → `Page Down`) so focus-speech announces every button's shortcut aloud.
- **Reliable step confirmation and shortcut conflict warnings (`357079d`):** Hardened background `Alt+C` (`confirm-guide-step`) command routing to target the active window without leaking across windows, added `Ctrl+Enter` inside GuideScreen as an always-available fallback to confirm the active step or fill a selected field (while still never sending email), and added a startup `chrome.commands.getAll()` check that warns in `#shortcut-status` if Chrome did not bind `Alt+C` or `Alt+A` due to another extension conflict.
- **Redesigned GuideScreen Help & Shortcuts (`a93f887`):** Grouped `#command-menu` controls into *Available in current step* first and *Unavailable in this step* second with a live ready/total count, added category filters (*All*, *Available now*, *Reading & Speech*, *Page & Search*, *Forms & Controls*, *Email*, *Setup & Help*), added a pinned 6-shortcut essentials cheat sheet, expanded synonym/troubleshooting search (including shortcut conflicts and focus recovery), added `ArrowDown`/`ArrowUp`/`/` keyboard navigation between search and list, and added a dynamic `Use: <action> (Enter)` button plus double-click execution.
- **Hardened sidebar focus trap & focus-recovery guidance (`a93f887`):** Updated `extension/focus.js` so `Tab`/`Shift+Tab` inside `#command-menu` wraps within the open dialog, `Tab`/`Shift+Tab` from `document.body` (e.g., if a focused sidebar control is hidden or removed) pulls focus back into `<main>` when *Keep keyboard focus in GuideScreen* is enabled, closing `#command-menu` restores focus to the triggering control, and added `Shift+F6` / `F6` browser-pane focus-recovery guidance in Help.
- **Page scroll controls & viewport-aware snapshots (`a93f887`):** Added **Scroll page up** (`Alt+PageUp`) and **Scroll page down** (`Alt+PageDown`) in the always-available quick-controls bar plus voice commands (`scroll down`, `page down`, `scroll up`, `page up`), scrolling ~80% of the viewport (supporting both window and large inner scroll containers) without leaving GuideScreen and announcing scroll percentage (`0%`–`100%`). When scrolled (`scroll.y > 40`), `content.js` prioritizes in-viewport → near-viewport → rest controls within the 250-target cap, prepends `[Current scrolled view — N% down the page]` with the visible text excerpt to `pageContent.text` and `text`, and instructs the AI provider prompt (`server/provider.mjs`) to focus on the visible scrolled section.
- **Upgraded `Alt+L` ("Controls on this page") item browsing & read-aloud (`a93f887`):** Added `inNav`, `inMain`, and `inHeading` metadata in `content.js` and `selectPageControls` in `extension/core.js`. Added a new default **Main content links & items (skip nav clutter)** view that skips header/sidebar navigation, deduplicates links sharing the same `href` in favor of the most descriptive/heading label (e.g., collapsing a YouTube thumbnail timestamp link and video title link into one item), and suppresses repeated generic row-menu buttons (e.g., repeated `"Action menu"` buttons). Added `controlsAdvice` in `extension/speech.js` to auto-read items 1–8 aloud on `Alt+L`, `Alt+N`, `Alt+U`, `Alt+R`, and view changes (focusing before speaking so focus-speech does not cut off the list), added `ArrowDown`/`ArrowUp`/`Home`/`End`/`Escape` keyboard navigation in `#page-controls`, and enabled voice `"choose one"`–`"choose eight"` selection in `controls` mode.

### Bugs diagnosed and fixed

- **Best Buy live screenshot (`Alt+C` did not fill field):** Diagnosed two causes: Chrome may leave `Alt+C` unbound when another extension claims it, and `Ctrl+Enter` previously triggered web search instead of confirming an active selected field. Added `Ctrl+Enter` confirmation for selected steps/fields, conflict detection via `chrome.commands.getAll()`, and active-window command routing.
- **Focus occasionally tabbing out of GuideScreen:** Diagnosed gaps where `Tab`/`Shift+Tab` could leave an open `#command-menu` dialog or escape when `document.activeElement` fell back to `document.body` after DOM updates. Hardened `installSidebarFocus` and dialog focus restoration.
- **YouTube search results skipping the 2nd video in AI suggestions:** Because the AI returns at most 6 suggestions and `Alt+L` previously defaulted to *Main buttons* (excluding `<a>` links) without reading items 1–8 aloud, users had no effortless way to traverse and hear every video link. Upgrading `Alt+L` to default to deduplicated *Main content links & items* with automatic 1–8 read-aloud and arrow-key traversal directly addresses this gap.
- **Focus-speech cancelling `Alt+L` list readout:** Discovered that calling `.focus()` in a `finally` block after `status()` let `focus-speech`'s 90 ms debounce timer cancel the spoken controls list. Reordered focus before speech so list readouts play uninterrupted.

### Validation and evidence limits

Latest full-suite verification on `a93f887`: **36 unit tests (`npm run test:unit`), 21 Playwright browser tests (`npm run test:e2e`), and 3 offline automation checks (`npm run test:automation`) — 60 checks passed, 0 failed.** New tests cover complete static/dynamic button `aria-keyshortcuts`, focus-speech shortcut readouts, `Alt+C` conflict warnings and `Ctrl+Enter` fallback, redesigned `#command-menu` grouping/synonyms/focus trap, `Tab` recovery from `document.body`, `scrollPage` injection and viewport-aware scrolled snapshot prioritization on 260+ control pages, `inNav`/`inMain`/`inHeading` tagging, `selectPageControls` deduplication, and `Alt+L`/`Alt+N`/`Alt+U`/`Alt+R` list read-aloud with arrow navigation.

As before, automated browser tests run against local fixtures and mocked extension APIs. Live verification in Chrome on YouTube, Best Buy, Gmail, and with a screen reader (JAWS/NVDA) still requires reloading the unpacked extension from local `main` (`a93f887`) and refreshing target tabs. No participant evaluation has been completed.

---

## December 1, 2026 — keyboard workflows and task-focused sidebar

### Implemented

- Added a Current task area for search, page reading, email, field entry, and page controls. Other tasks and help start collapsed; reading/stop controls and the shortcut menu remain accessible. Visual and keyboard order use the same DOM order.
- Added a visible/spoken welcome describing the purpose and starting shortcuts. Automatic welcome respects reading preferences and combines with the Gmail arrival prompt.
- Added spoken focus descriptions, including control type, state, shortcuts, and bounded text previews. Passwords and connection codes remain excluded. Rapid navigation replaces pending focus announcements.
- Added local searchable shortcut help, a visible Help / Shortcuts button, spoken answers, and recognized voice help phrases. Help uses actual control metadata rather than model-generated shortcuts. Voice recognition may still require connectivity.
- Alt+K toggles Help. Alt+E opens or pauses the email guide. Alt+A and Alt+C have Chrome-command routing to the visible sidebar in the same window. Physical shortcut conflicts remain possible.
- Completed the local Gmail draft workflow: Compose, recipient, subject, body, edit, review, keep draft, and separate final send confirmation. Review and send is discoverable from the completed draft menu. Read entire email refreshes the draft and speaks recipients, subject, and full body without AI.
- Removed the 60-second review countdown. Send still revalidates draft contents and unfinished recipients, requires a one-use confirmation, and blocks duplicate attempts. Pausing or closing the guide requires a new review.
- Added native single-choice dropdowns and guided progression through supported fields in the same HTML form. Disabled/changed options are rejected. Native validation errors remain on the current field; submission is separate.
- Added ARIA autocomplete options to extraction and local controls. Linked suggestions take priority after filling; nearby named Search/Find buttons can be offered for inputs outside a form.
- Renamed Search the web to Search the internet.

### Bugs diagnosed and fixed

- Email operation speech could be interrupted by programmatic focus restoration. Instructions now play after focus restoration.
- Email readback could use an outdated reviewed copy. It now refreshes the selected draft before speaking.
- Alt+Escape was intercepted by email handling. It now reaches Return to webpage.
- Task movement using the state-preserving DOM move API could leave the question form inaccessible after analysis. Ordinary DOM movement plus focus restoration passed the typed-goal/Alt+A regression.
- Post-fill handling could move focus away from the pending next action back to Find fields. Pending actions now retain their focus.
- Live read-only inspection confirmed that Uber Eats' address combobox and Search button sit outside an HTML form, explaining why form-only submit discovery missed Search. The address widget exposes an ARIA suggestion-list relationship. A local fixture verifies these structures without entering a real address or ordering food.

### Validation and evidence limits

Final pre-commit run: **31 unit tests and 18 Playwright browser tests passed (49 total)**. Tests cover typed-goal analysis, task layout, shortcut toggles, help without sending, focus speech, fresh draft reading, one-hour simulated review, changed/pending recipients, duplicate-send protection, dropdown validation, same-form progression, and outside-form address actions.

The browser tests use local fixtures/mocked extension services. No real email or food order was sent in this validation. Live Gmail end-to-end sending and the completed Uber Eats address-search flow remain unverified. Earlier walkthrough failures below remain evidence of incomplete flows, not successful participant studies.

The local backend was started and its demo endpoint returned HTTP 200. This does not establish continuous availability or a successful model response. Existing evaluation-document changes specify JAWS + Chrome as the current proposed baseline; historical NVDA discussion below is retained as development history. No participant evaluation has been completed.

### Remaining work

1. Reload the installed extension and refresh target pages; rerun Gmail and address search using GuideScreen only, stopping at the first failure.
2. Verify physical shortcuts, actual spoken output, focus transitions, and JAWS compatibility on the study computer.
3. Improve backend startup and recovery, and persistence of unapplied text across sidebar closure.
4. Extend custom dropdowns, uploads/attachments, checkbox/radio form guidance, and delayed autocomplete handling. Native focus or trusted-event requirements may still block websites.
5. Run the planned evaluation and prepare the final report/demo with clear distinctions between automated tests, simulated walkthroughs, and participant evidence.

This update is prepared for the development commit requested on December 1. Local .env files, connection codes, browser authentication, generated reports, recordings, and test artifacts are excluded from version control.

## Project objective

Enable low-vision users to complete common web tasks without locating or operating a mouse pointer. Keyboard navigation, spoken feedback, page summaries, text entry, and explicit confirmations should form a predictable task loop.

The initial scope shifted from uploading assignments toward common browsing tasks: searching, finding information, understanding pages, navigating links, entering text, and composing email. File pickers and advanced web applications remain additional work.

## 1. Prototype architecture and AI integration

- Built a Chrome extension with a sidebar, background worker, and webpage content reader.
- Connected the extension to a local Node service, normally at `http://127.0.0.1:4317`.
- Added Gemini integration and an OpenAI-compatible provider option; the project uses the user's Gemini configuration.
- Combined extracted page text, semantic content, and detected controls for summaries and suggested actions. Optional screenshots supplement text when permission and model support are available.
- Kept model credentials in the local server configuration rather than extension UI or source control.
- Persisted the local connection code and extension pairing so routine restarts do not require manual re-entry.
- Improved error messages for service availability, host permissions, stale page connections, and screenshot fallback.

The local backend remains necessary for AI analysis. Local field/control discovery and the Gmail workflow do not require a model request. Automatic service startup and hosted deployment have not been completed. The service was most recently started on request and its demo endpoint returned HTTP 200; this is not a guarantee of continued uptime or model availability.

## 2. Page understanding and actions

- Added Google organic-result extraction, including actual titles, destinations, and snippets.
- Added separate handling for Google AI Overview content and source links.
- Added visual highlighting of actual webpage targets without activating them.
- Bound actions to document identity, snapshot identity, URL, and target properties to reject stale selections.
- Separated choosing an action from confirming it. A dispatched click is not reported as successful task completion without further evidence.
- Added full extracted-page reading without AI summarization.

The reader primarily handles the main document. Embedded frames, custom widgets, and content outside extraction limits can still be missed. Extracted text is not a complete accessibility-tree replacement.

## 3. Keyboard and speech interaction

- Added sidebar focus management, option shortcuts, contextual confirmation, and a searchable command menu.
- Added shortcuts for analysis, web search, text-field discovery, local controls, reading, stopping, and starting the email guide.
- Added speech output and microphone setup/recovery support.
- Standardized the prototype interface and model-response expectations around English.
- Added configurable character echo for GuideScreen text inputs, excluding passwords and connection codes.
- Queued character speech to avoid cancelling earlier characters during fast typing.
- Made tab-change cancellation silent and cancelled speech, microphone activity, and pending work when the sidebar is hidden or unloaded.

The user reported Alt+C failing while the corresponding button worked. Alt+C was subsequently registered as a Chrome command routed to the visible sidebar in the originating window. Ctrl+Enter is also supported for email field application. Actual physical shortcut delivery, Chrome shortcut conflicts, and sidebar-close behavior still require live verification after reloading the extension.

## 4. Local text entry and control discovery

- Added a local text-field list and in-sidebar editor so users can enter text without repeatedly moving focus to the webpage.
- Displayed webpage placeholder hints and separated filling from submitting.
- Added explicit same-form submit suggestions after native input filling.
- Added rich-text `contenteditable` discovery and plain multiline text filling for message bodies such as Gmail's editor.
- Preserved literal text rather than interpreting HTML, respected read-only fields, and checked whether the webpage retained the text.
- Added a local page-controls list beneath the search/question area.

Two extraction/usability problems were investigated:

1. **Compose missing from a crowded inbox:** a local reproduction showed that prioritizing 250 main-region targets could exclude surrounding Compose and Search controls. Extraction now reserves space for surrounding controls and prioritizes the selected visible dialog.
2. **Too many controls:** the list now defaults to named, enabled buttons in the current dialog, shows eight items at a time, and provides separate button/link/all-control views. Name search can find controls outside the dialog.

Empty field results now produce accurate feedback instead of announcing that fields are ready. Live compatibility remains separate from fixture-based extraction tests.

## 5. Guided Gmail workflow

Implemented a local task controller and Gmail adapter:

`Open/select compose → Recipient → Subject → Message → Review → Edit / Keep draft / Send`

- Recognizes compose windows and asks the user to select one when several are open.
- Requires confirmation before opening Compose.
- Verifies recipient tokens and retained subject/message text before progressing.
- Shows existing subject/body text before replacement and retains unsubmitted sidebar edits after failures.
- Rejects conflicting edits, stale documents, and missing draft windows.
- Distinguishes same-document Gmail transitions from document replacement, addressing a live failure where opening Compose paused the guide.
- Reads the current recipients, subject, and body during review.
- Requires a separate final Send button or Alt+Shift+S. Alt+C and Ctrl+Enter do not send.
- Uses a short-lived, one-use review authorization and rejects changed drafts before sending.
- Prevents automatic send retries. Reports success only when the compose window disappears and a new Gmail Message sent notice is observed; uncertain outcomes require checking Sent.

Adding attachments is not implemented. Existing attachments are not fully verified, and applying a body replaces formatting/signatures with plain text. Gmail's server-side draft saving and actual recipient delivery are not proven by page-value or send-notice checks.

### Gmail arrival prompt

When the sidebar is visible and Gmail is detected, GuideScreen offers:

- **Alt+1 — Check email:** find the Inbox control locally.
- **Alt+2 — Compose an email:** start the guided workflow.
- **Alt+3 — Not now:** dismiss the offer.

These choices are announced aloud and take precedence over old page options while the prompt is visible. Detection uses the tab URL, does not automatically read the inbox, does not steal focus, and is suppressed during an active email task. A setting disables the offer. “Check email” currently assists in locating Inbox; it is not a complete message-reading/replying workflow.

## 6. Live walkthroughs and what they established

| Walkthrough | Observed outcome | Interpretation |
| --- | --- | --- |
| Amazon hoodie | GuideScreen searched, filled the query, submitted it, and opened a product. Direct browser assistance selected a size and added one item. Checkout showed an unrelated multi-item cart, so the walkthrough stopped. | Assisted development walkthrough; no order placed. Not independent GuideScreen completion or a participant study. |
| Initial Gmail email | Direct browser assistance and a Gmail connector were used after GuideScreen failed. The connector confirmed a real send before the user's stop message arrived. | Test-procedure failure. External sending must not be counted as GuideScreen success. |
| Gmail setup retest | Only a blank browser tab was exposed; the sidebar was unavailable. | Setup blocker; no task execution. |
| Gmail local controls | GuideScreen searched and opened Gmail, but field discovery was empty and no Compose action was available through the tested local path. | Stopped; prompted control-discovery and feedback work. |
| Gmail result selection | Tab focused the result, but an initial Browser Use Enter sequence did not select it. A later run separated focus verification and used a complete Enter event successfully. | Driver semantics or timing implicated; not a confirmed product defect. |
| Gmail Compose transition | GuideScreen opened Compose, but the email workflow disappeared before recipient entry. A read-only check confirmed one compose window. | Live task failure; navigation handling was subsequently revised and tested locally. |

The requested hello-world message was addressed to the supplied test recipient with subject “testing subject run some test” and body “hello world.” The recorded latest live run stopped after opening Compose. It did not enter those fields or send the message. No successful live end-to-end GuideScreen email send has yet been established.

Reusable scenario files preserve the Amazon baseline and Gmail failure evidence. They are test plans/reports, not cached successful task executions or substitutes for checking current page state.

## 7. Testing policy and current validation

The user established this live-test rule: perform task actions through GuideScreen, stop at the first failure, record expected versus actual behavior, and do not finish the task through direct website controls or a connector. Browser Use can drive sidebar keyboard input and collect diagnostic evidence. The user subsequently prohibited native Computer Use for these tests.

Automated tests use local fixtures and mocked browser APIs; Gmail URLs in those tests are fulfilled locally. No real mailbox is used to test sending.

- Most recent full-suite result: **31 unit tests + 15 browser tests passed (46 total)** before the latest prompt-shortcut change.
- Latest focused result: **all 4 email browser tests passed** after adding Alt+1/2/3 prompt choices and checking the spoken shortcut announcement.
- Test coverage includes stale targets, extraction limits, highlighting, field retention, form association, focus management, speech queues, hidden-sidebar silence, command routing, Gmail dialog handling, navigation transitions, explicit review/send, expired authorization, conflicting edits, and duplicate-send prevention.

These results validate the tested implementations and fixtures. They do not establish physical shortcut reliability, live Gmail compatibility, audible speech quality, or usability for people with low vision.

## 8. Evaluation and repository status

- NVDA was selected as the more relevant comparison baseline.
- Proposed comparison: NVDA plus Chrome versus the same setup plus GuideScreen, with equivalent task goals, practice, shortcuts, and normal assistive aids.
- Primary outcome: independent completion without mouse use. Additional measures: errors, focus loss, assistance, time, and perceived effort.
- No low-vision participant study has been conducted in this development record. Simulated walkthroughs must not be presented as participant evidence.
- Documentation was moved to English, and the project was initialized and pushed to GitHub earlier in development.
- Latest observed commit: `6fb4a88` — Add sidebar field editing and keyboard navigation with English documentation.
- Subsequent features and fixes described here are present in the working tree and have not been committed or pushed by this logging task. Existing unrelated working-tree changes were preserved.

## 9. Next work

1. Reload the extension and refresh Gmail so current scripts are installed.
2. Rerun the Google-search-to-email flow using only GuideScreen, stopping at the first failure.
3. Verify physical Alt+C delivery, prompt shortcuts, navigation continuity, recipient entry, review, and explicit sending with a clearly authorized test message.
4. Check speech silence after actual sidebar closure and ensure only the intended visible window speaks.
5. Develop attachment selection/upload verification and richer inbox-reading support.
6. Improve startup/service availability and decide whether to host the backend.
7. Run the planned accessibility evaluation before drawing user-benefit conclusions.

## Related records

### Sidebar focus announcements — November 30, 2026

Added a saved **Read focused controls aloud** preference alongside existing Tab navigation and direct shortcuts. Focus announcements describe the control name, type, state and available shortcut. Text fields provide a bounded preview, while passwords and connection codes remain private. Rapid focus changes replace pending announcements; hidden or suspended sidebars do not start focus speech. Users running NVDA can disable GuideScreen focus speech independently of summary reading.

Validation: `npm test` completed successfully, including all 16 Playwright browser tests. The new browser test checks keyboard focus, checkbox and list changes, private-field exclusion, bounded previews, rapid navigation and disabling/cancelling speech. Physical audio and installed-extension behavior still require live verification.

- [Email guide implementation and usage](EMAIL-DRAFT-GUIDE.md)
- [Hello-world Gmail test runs](scenarios/GMAIL-HELLO-WORLD-TEST.md)
- [Initial Gmail test failure](scenarios/GMAIL-COMPOSE-FAILURE-2026-11-29.md)
- [Draft-only Gmail retest](scenarios/GMAIL-DRAFT-RETEST-2026-11-29.md)
- [Reusable Amazon scenario](scenarios/AMAZON-HOODIE.md)
- [Baseline evaluation plan](BASELINE-EVALUATION.md)
