# GuideScreen: comparison tools and evaluation plan

JAWS (Job Access With Speech) is a Windows screen reader for people who are blind or have significant visual impairments. The planned baseline is **JAWS + Chrome**; the comparison adds **GuideScreen to the same JAWS + Chrome setup**. This comparison has not been conducted. Record the installed JAWS version and enabled features, including any AI assistance, and keep them consistent across conditions.

Source: [Freedom Scientific JAWS FAQ](https://www.freedomscientific.com/training/jaws/frequently-asked-questions/).

Prepared 2026-11-24. This is a proposed study plan, not a report of measured user benefits. Product capabilities below are documented by their vendors; availability and actual usability must be verified on the study computer.

## Baseline decision

The primary baseline is JAWS with Chrome. The experimental condition adds GuideScreen to that same setup. This evaluates the incremental value of GuideScreen for low-vision users familiar with JAWS; it does not test replacing a full screen reader or establish superiority over other AI assistants. Gemini and the other reading tools remain related work.

| Tool or category | Role in this study | Rationale and limitations |
|---|---|---|
| Read Aloud extension | Related work; not a primary study condition | Its documented features include page text-to-speech, voice/speed controls and optional text highlighting. This directly overlaps GuideScreen's spoken reading workflow. |
| Chrome Reading mode | Related work; not a primary study condition | Provides reading adjustments and speech on supported pages. Keep normal page navigation available. |
| Read&Write for Google Chrome | Related work; not a primary study condition | Official documentation describes text-to-speech with sentence/word highlighting. Check the installed edition and available features before selection; do not assume all participants have access. |
| Dark Reader and the participant's normal zoom/contrast tools | Background accessibility accommodations, kept consistent across conditions | Dark Reader documents brightness, contrast and other display adjustments. Display tools address visual access, so they are not a sufficient sole baseline for an AI spoken-summary/navigation claim. |
| JAWS with Chrome | Primary baseline; also remains available in the GuideScreen condition | Supports Virtual Cursor navigation and Navigation Quick Keys for headings, links, tables and other elements. Allow normal expert strategies rather than restricting participants to sequential reading. |
| Gemini / Copilot | Related work, not experimental conditions | General AI assistants provide useful context but are outside the revised primary evaluation question. |

Sources: [Read Aloud project](https://github.com/Read-Aloud/read-aloud), [Chrome Reading mode](https://support.google.com/chrome/answer/14218344?hl=en), [Read&Write text-to-speech](https://academy.everway.com/read-and-write-education/text-to-speech/), [Dark Reader documentation](https://github.com/darkreader/darkreader.org/blob/main/src/help/topics/en.md), [JAWS navigation documentation](https://support.freedomscientific.com/SurfsUp/QuickKeys.htm).

Other candidates from the initial list (High Contrast, Color Enhancer, Zoom Page WE, Textise) are not selected or installation-verified here. Do not copy unverified availability or feature claims into the final report. Color-vision support is not interchangeable with all low-vision needs. Eye-Able requires particular care: its documentation discusses both website-integrated Assist and browser-extension offerings; verify the exact edition, distribution and site coverage before claiming it works on any webpage. See [Eye-Able product/deployment guidance](https://help.eye-able.com/en/can-eye-able-be-used-with-all-browsers-and-without-additional-plug-ins-or-extensions).

## Recommended scope

Research question: Does adding GuideScreen to JAWS and Chrome improve task accuracy or reduce browsing effort for low-vision JAWS users compared with JAWS and Chrome alone?

Use two primary conditions:

- A — JAWS + Chrome + the participant's usual zoom, contrast and magnification settings.
- B — JAWS + Chrome + GuideScreen, with the same accessibility settings and English tasks.

Recruit low-vision participants with prior JAWS experience for this primary comparison. Record experience and give equal task-specific practice. If only novices or sighted developers participate, label the study as a novice/developer pilot; a short tutorial does not remove the screen-reader learning confound. Do not generalize findings to all low-vision users or blind users without corresponding evidence.

Allow heading/link/table shortcuts, JAWS's heading and link navigation, find-in-page, browser navigation and any normal participant strategy in both conditions. JAWS is not a sequential-read-only baseline. Alternate A/B and B/A orders with different matched task sets.

For the main controlled comparison, keep GuideScreen automatic speech OFF and let JAWS read the panel's summary and numbered suggestions. This keeps speech output consistent and tests the added summary/navigation workflow. Test the prototype's automatic read-aloud and microphone interaction in a separate exploratory block; that block must check speech overlap and switching costs rather than silently disabling JAWS. This distinction means the primary experiment does not isolate the benefit of GuideScreen's automatic voice output.

Before participant sessions, verify keyboard access to Analyze this page, summary text, options, confirmation, stop/replay and return to the webpage using an actual installed JAWS. Verify where focus lands after highlighting and clicking: browser keyboard focus is not JAWS's Virtual Cursor. These checks are pending; mocked browser tests do not establish screen-reader compatibility.

The contribution is the integrated interaction design, not the invention of speech or summarization. GuideScreen uses click-to-speak phrases rather than continuous hands-free conversation. A faster answer alone is not enough: summaries can omit details or introduce errors, so answer accuracy and recovery remain essential outcomes.

A future optional ablation could compare summary-and-speech only with the full guided-action workflow, holding model, extracted text and summary constant. This mode is not implemented yet. It would help separate the benefit of shortening content from the benefit of navigation guidance, but would not replace the external baseline.

## Tasks and scoring

Create two or three matched task sets; each participant should see different content of similar difficulty across conditions. Prepare an answer key from the exact saved/tested page state rather than model output.

| Task family | Example objective | Success criterion |
|---|---|---|
| Find a fact | Determine a specified library's hours for a specified date. | Correct location, date and opening/closing time; participant can identify supporting page content. |
| Understand content | Explain two key points from an article. | Both predefined points correctly reported, without an unsupported central claim. |
| Choose a destination | Find the official page for a named service among results. | Correct destination opened; no credit for merely selecting a plausible label. |
| Read then navigate | Read a service overview and open its detailed schedule. | Correct details page reached and requested information found. |
| Handle uncertainty | A page lists a closed status but omits a date or schedule. | Participant identifies missing information instead of inventing hours; optional follow-up goes to a relevant source. |

Avoid uploads, checkout, account changes, and tasks requiring participant secrets in this initial study. Navigation, factual reading and basic search match the current implementation. Include a public live-site check separately from controlled tasks; a bot block or unavailable feature is recorded as such, not deleted after seeing the result. Preflight all tools on each task page; for local fixtures, confirm extension site/file permissions. Record unsupported pages and decide any substitution before the study, not after seeing performance.

## Procedure

1. Record browser/tool versions, device, account feature availability, language, zoom, speech settings, input method and prior tool familiarity. Record the GuideScreen model, JAWS version, synthesizer, speech rate and JAWS experience.
2. Complete pairing and permissions before timed tasks. Measure first-run setup separately because it affects real usability.
3. Give comparable training and a practice task for each condition. Use the participant's preferred accessibility settings; avoid two speech engines speaking simultaneously.
4. Rotate condition order and task-set assignment across participants. Do not make everyone use the baseline first. For the primary two-condition study, balance A/B and B/A orders as evenly as the sample permits.
5. Start timing when the task is presented with the agreed initial page ready. End when the participant gives a final answer or reaches the required destination. Include AI waiting time, rereading, corrections and confirmation in the total.
6. Use a prespecified task limit (e.g. five minutes, adjusted after a pilot and then held fixed). Record timeout, help and failures separately. Do not treat an incorrect fast response as success.
7. After each task ask a simple 1–7 effort question (1 very easy, 7 very difficult); do not label this custom item as a validated workload scale. Collect comments on control, clarity, speech and confidence.

Recruit actual low-vision users if claiming benefits for that population. Sighted development testers or simulated impairment can find bugs but do not establish low-vision usability. For a small class-project sample, report an exploratory pilot rather than a definitive effectiveness claim. Obtain appropriate participant consent before collecting recordings or personal data.

## Measures

Primary: independent task success, scored against the answer key.

Secondary: total completion time; user-initiated semantic actions (clicks, submitted commands, confirmations, corrections); unintended actions/wrong destinations; replays; help requests; participant effort rating. Count navigation keystrokes separately and explain the counting rules: one voice phrase is not directly equivalent to one character typed.

For AI conditions also record incorrect or unsupported summary facts, omitted task-critical information, latency and model failures. Validate comprehension, not merely the presence of a spoken summary.

Report paired participant-level outcomes, distributions and failures; do not hide failed tasks by reporting only successful completion times. Use descriptive results for small pilots and avoid unsupported statistical or accessibility claims.

## Instrumentation and next development work

The current extension log records analysis duration and selected actions, but not complete cross-tool task time, all keyboard activity, objective correctness or task completion. It cannot alone establish fewer steps than another tool. Use a consistent observer/timing protocol in all conditions; a header-only CSV template is provided alongside this plan.

Prioritize stable stop/replay behavior, reliable target matching, recovery from denied permissions and speech failure, and a consistent task log before adding more agent actions. Freeze a tested commit for study sessions. Record experimental changes separately rather than updating the interface midway through data collection.

## Report positioning

A defensible claim before user testing: GuideScreen implements an English-first, goal-oriented browser workflow integrating page summaries, speech output, numbered next steps, in-page target highlighting and user-confirmed actions.

A claim requiring collected evidence: this workflow improves completion accuracy or reduces effort for low-vision users compared with the selected baseline. Automated tests alone do not support that claim.
