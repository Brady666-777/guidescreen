# GuideScreen

GuideScreen is a Chrome extension research prototype for low-vision browsing. It combines English page summaries, optional spoken output, grounded next-step suggestions, highlighting, and user-confirmed actions. It is not a validated accessibility product or a replacement for a screen reader.

## Setup

Requires Node.js 22+ and Chrome 116+ for the sidebar. The optional manual-entry handoff that closes the sidebar requires Chrome 141+. Runtime code uses Node built-ins; development tests require npm dependencies.

1. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `extension/`.
2. Copy the extension ID. Copy `.env.example` to `.env` and configure:
   - `GUIDESCREEN_PROVIDER=gemini` for the default native Gemini API.
   - `GEMINI_API_KEY`: obtain a key from [Google AI Studio](https://aistudio.google.com/apikey). Keep it in the local file, not the sidebar or repository.
   - `GEMINI_MODEL`: use an available model ID supporting structured output; image input is also required if screenshots are enabled.
   - `GUIDESCREEN_EXTENSION_ID`: the installed extension ID.
   - `GUIDESCREEN_VISION=true` only when image input is supported. Screenshots also require an explicit sidebar setting.
3. Run `npm start` from this directory. Keep the service running while using AI analysis.
4. Enter the printed local connection code in **Setup and preferences > Connection and voice settings** once. It is not your API key.
5. Open GuideScreen with its toolbar icon or **Alt+Shift+G**.
6. Grant page access using the toolbar action, or choose **Allow ordinary websites** for continued HTTP/HTTPS access across sites.

The service uses `http://127.0.0.1:4317`. The demo page is at `/demo`. `GUIDESCREEN_PORT` can override the port for development, but the installed sidebar expects 4317. Test services use an ephemeral port independently.

The connection code persists in Chrome local storage and the Git-ignored `.local/connection-code` file. Browser and service restarts do not require re-entry. This does not start the service automatically on Windows login. To rotate the code, stop the service, remove that file, restart, and enter the newly printed code once.

For an OpenAI-compatible provider, use `GUIDESCREEN_PROVIDER=openai` with `OPENAI_API_KEY`, `OPENAI_MODEL`, and `OPENAI_BASE_URL`. Native Gemini does not require a base URL. **Local demo** mode uses keyword matching rather than a model; it cannot answer factual questions reliably.

## Everyday use

### Read or ask about the current page

Choose **Analyze this page** with an empty question for a summary. For a follow-up, enter a self-contained question and choose Analyze again. Requests do not retain a conversation history. Ctrl+Enter starts a web search instead of asking about the current page.

GuideScreen reads main content, headings, tables and controls. Gemini returns a summary plus suggestions tied to actual extracted targets. Google organic results and detected text fields are also listed independently of the model's choices. Search-result previews are not evidence that the destination page has been read.

### Search and navigate

Enter search terms, press **Ctrl+Enter**, review the query, and press it again to confirm. Search uses the original query and navigates the active tab to Google. Results can be analyzed automatically. Select a suggestion, review its target, then explicitly confirm a click. Selection and highlighting do not click or transfer webpage focus.

After a confirmed click changes the page, GuideScreen can automatically analyze the new content. Disable this in preferences if desired. A dispatched click is not proof of task completion.

### Enter text without leaving the sidebar

1. Choose **Find text fields (no AI needed)** under **Text fields on this page**.
2. Select a detected field, such as **Search catalog**.
3. Type in the sidebar editor. The website's placeholder, such as **What do you want to learn?**, appears as a hint, not an entered value.
4. Choose **Fill webpage field**. This replaces the existing webpage value and checks it shortly afterward.

The sidebar stays open. Filling sends no submit action, although the website may react automatically to input events. Submission remains a separate, explicit action using the page's relevant control. There is no universal automatic form-submission feature.

Draft text is not added to AI requests, settings or research logs. Successful filling clears the draft. Passwords require manual entry. Read-only and disabled fields are identified. Use **Type on webpage instead (closes sidebar)** as a fallback; **Alt+Shift+G** reopens GuideScreen. Custom editors, iframe fields and website-specific input handlers are not fully supported. The menu lists detected visible text fields within the extraction limits, not every possible field on a website.

### Speech

**Speak a goal or command** listens for one phrase at a time. Supported commands include **choose one**, **select three**, **confirm**, **read this page**, **repeat**, **pause reading**, **resume reading**, and **cancel**. Ordinary spoken goals enter the web-search confirmation flow. Dedicated dictation into the field editor is not implemented.

If microphone access is denied, choose **Enable microphone**, allow access in the setup tab, then return to the webpage. The setup check releases the microphone immediately. Browser speech recognition may use an online service. Automatic read-aloud, speed, pause/resume, stop and repeat controls are available. Turn automatic reading off when using NVDA to avoid overlapping voices.

## Keyboard controls

| Action | Shortcut or control |
|---|---|
| Open GuideScreen | Alt+Shift+G |
| Move through sidebar controls | Tab / Shift+Tab |
| Select suggestion 1-9 | Left Alt + number-row 1-9; physical numpad codes are also recognized |
| Browse suggestions | Up / Down Arrow; Home / End for boundaries |
| Activate the focused button | Enter |
| Prepare or confirm Google search | Ctrl+Enter |
| Pause or resume reading | Ctrl+Space |
| Cancel selected step | Escape; other contexts stop pending work or leave the suggestion list |
| Leave sidebar deliberately | Return to webpage button; Alt+Escape only if the OS delivers it |

**Keep keyboard focus in GuideScreen** is enabled by default and can be disabled. Tab wraps across visible, enabled sidebar controls, not only suggestions. Removed or hidden focused controls trigger focus recovery while the sidebar is active. Alt+number selects but does not execute. Passive hover cannot replace a selected target's highlight.

Most shortcuts work only while focus is inside the sidebar. Windows may intercept Alt+Escape; NVDA may handle arrow keys through its browse cursor. Configurable shortcut bindings are planned, not implemented.

## Updates and troubleshooting

- After extension changes, reload GuideScreen in `chrome://extensions` and refresh the webpage to replace its old content script. Reopen the sidebar.
- After server or model-configuration changes, restart `npm start`. The saved connection code remains valid.
- **Cannot reach the local service:** check that `npm start` is running and port 4317 is available. Saving the code does not keep the process running.
- **Invalid connection code:** enter the code printed by the current service. Check for multiple project copies with different code files.
- **Page access denied:** use the toolbar action on an ordinary webpage or enable browsing access. Browser settings pages and built-in PDF viewers are unsupported.
- **Screenshot unavailable:** analysis falls back to text; permission denial disables further screenshot attempts until explicitly re-enabled. Screenshot capture checks the active page before and after capture.
- **Field changed or text rejected:** refresh the field list and inspect the webpage. Stale target validation prevents filling a different field accidentally. A short acceptance check cannot guarantee a website will never change the value later.

## Architecture and data boundaries

The extension extracts the main document's DOM. It is not a complete accessibility-tree reader and does not traverse website shadow roots, iframes, canvas content or built-in PDFs. Extraction prioritizes main content and includes up to 250 targets, 70 semantic blocks, 24,000 characters of main text, and up to 20 organic Google results. Google AI Overview regions and their sources are separate content targets; whole overview regions cannot be clicked.

AI analysis sends the question, URL, extracted content, control labels/state/positions and optionally a screenshot through the local service to the configured provider. Input values are excluded from snapshots. Page text, URLs and screenshots may still contain private information, including information a website renders after filling a field. Screenshots have no automatic redaction.

API keys stay in the local service. The service binds to loopback, checks the extension Origin and bearer connection code, and does not log request bodies. Webpage text is treated as untrusted data. Actions validate document identity, snapshot, target identity and relevant state. These safeguards do not guarantee factual summaries or universal website compatibility.

Study events remain in sidebar memory and can be exported as JSON. Closing the sidebar loses that event history and transient UI state. Events do not establish task success or provide complete baseline timing.

## Testing

```powershell
npm ci
npx playwright install chromium
npm test
npm run test:unit
npm run test:e2e
npm run test:ui
npm run test:report
npm run test:automation
npm run test:live
```

`npm test` runs Node tests and Playwright tests. At the latest completed run before this documentation update: **29 Node tests and 8 browser tests passed**. Tests cover extraction, model boundaries, stale actions, speech logic, focus navigation, persistent pairing, microphone recovery, field menus and filling without an explicit submission. See `e2e/browser.spec.js` and `playwright.config.js`. `GUIDESCREEN_BROWSER` may select another browser executable.

`test:automation` adds an offline extraction-to-panel integration flow with a fixture containing 300 unrelated controls and a mocked model. `test:live` accesses the SFU Library hours page and calls the configured real model through an isolated service. It may incur API costs. Live site/model failures are failures, not skipped successes. BotStopper pages are detected and saved as `site-blocked.png`; the test does not bypass them.

Reports are under `playwright-report/` and `test-results/`. The offline/live script writes `report.json`, `regression.txt` and `panel.png` under its respective result directory. Test services use temporary codes and ports without replacing daily-service pairing.

Browser tests simulate Chrome extension APIs and speech services where needed. They do not prove installed-extension permissions, OS focus transfer, physical audio quality, recognition accuracy or NVDA compatibility. The latest Coursera sidebar-fill workflow still requires live verification. No low-vision participant study has been completed by these tests.

## Documentation and research

- [Interaction design](DESIGN.md)
- [Historical changes, including earlier versions](CHANGELOG.md)
- [NVDA baseline evaluation plan](docs/BASELINE-EVALUATION.md)
- [Header-only study results template](docs/study-results-template.csv)

The primary proposed comparison is NVDA + Chrome versus NVDA + Chrome + GuideScreen, keeping usual visual aids consistent. Related AI assistants are not the primary baseline. Prioritize live keyboard/NVDA testing, configurable shortcuts, form compatibility, persistent per-tab context and a small participant pilot.

The project was informed by the original annotated proposal and revised literature review in the parent course directories. These documents are not bundled in this repository.

Implementation references: [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab), [scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting), [sidePanel](https://developer.chrome.com/docs/extensions/reference/api/sidePanel), [screenshot capture](https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab), [Gemini generateContent](https://ai.google.dev/api/generate-content), [Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key), [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create), and [Playwright](https://playwright.dev/docs/intro).
