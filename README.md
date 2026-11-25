# GuideScreen · Chrome 扩展原型

目标驱动、用户确认的网页导航助手。结合提交的 proposal（焦点感知、手动或明确授权操作）和后来的 Literature Review（摘要、语义选项、探索与目标调整）。这是可加载的研究原型，不是已验证的无障碍产品。

## 启动

需要 Chrome 116+、Node.js 22+。运行无需安装 npm 依赖。

1. 打开 Chrome 的 `chrome://extensions`，启用“开发者模式”，点“加载已解压的扩展程序”，选择本项目中的 **extension** 文件夹。
2. 复制该扩展的 ID。把 `.env.example` 复制成 `.env`，填写：
   - `GUIDESCREEN_PROVIDER=gemini`：使用 Gemini 官方 API（默认）。
   - `GEMINI_API_KEY`：在 [Google AI Studio](https://aistudio.google.com/apikey) 创建，填入本机文件，不要发送到聊天或填入扩展面板。
   - `GEMINI_MODEL`：填写 AI Studio 中你可用的模型 ID，支持 JSON 结构化输出；启用截图时还需支持图片输入。不要填写模型显示名称或网址。
   - `GUIDESCREEN_EXTENSION_ID`：步骤 1 的扩展 ID。
   - `GUIDESCREEN_VISION=true`：仅在模型支持图片时启用；面板中还需主动勾选截图。
3. 在本项目文件夹打开终端，运行 `npm start`。
4. 复制终端显示的**本机服务连接码**到扩展的“连接与输入设置”。连接码会保存在本机，服务和浏览器重启后仍可使用。这个码不是 API Key。
5. 在 Chrome 点击扩展图标或按 **Alt+Shift+G**，输入“SFU 图书馆开放时间”，点击 **搜索网络…**。新标签页也可发起搜索，无需读取它的内容。
6. 核对查询词后点 **确认搜索**。默认在当前标签页打开 Google 并分析结果；首次会请求读取 `www.google.com` 的可选权限。拒绝权限不会导航，可取消勾选自动分析后重试搜索。
7. 用 Tab 或方向键浏览候选项。Enter 选择候选项后，再选择“定位到该控件”或“确认：仅点击这个控件”。打开新网站后，点击工具栏的扩展图标授权该站点，再点 **分析当前页面**。
8. 可修改目标继续提问，或重新搜索。原始控件测试页面仍可在 `http://127.0.0.1:4317/demo` 使用。

未配置 AI 时，可在面板切换“本地演示”，用关键词匹配测试交互；它不是模型推理，也不能回答开放式问题。演示网页由同一个本机服务提供，启动服务不要求填写 API Key。

Gemini 无需填写 Base URL。若以前创建过 `.env`，请加入上述 Gemini 字段并重启 `npm start`；首次配置时复制连接码，并在 `chrome://extensions` 中刷新扩展。其他兼容服务仍可选：设置 `GUIDESCREEN_PROVIDER=openai` 并填写 `OPENAI_API_KEY`、`OPENAI_MODEL`、`OPENAI_BASE_URL`。

## 已实现

- v0.2.1 控件高亮：鼠标悬停或键盘聚焦候选项时，在实际网页显示金色边框及浅色覆盖；目标不在视口内时滚动到可见位置。选定后保持高亮，取消、重新分析、执行操作或目标失效时清除。高亮不会点击、改变网页焦点或修改目标控件原有样式。
- 更新到 v0.2.1：在 `chrome://extensions` 刷新 GuideScreen，然后刷新正在浏览的网页，重新打开侧边栏并分析。无需修改 API Key 或重启模型服务。已有页面内的旧内容脚本需要通过网页刷新替换。
- v0.2 搜索入口：准确显示查询词、单独确认、在当前标签页打开 Google、等待加载完成后可自动分析结果。搜索不依赖 AI 改写查询，发送的是用户输入的原文。取消、停止、权限拒绝和标签页切换会取消尚未发出的导航。
- Manifest V3 侧边栏；与原网页分开，不把助手 UI 混入页面提取内容。
- 中文/英文语音输入（浏览器支持时），文字目标输入，转写后由用户确认分析。
- 页面文字、标题、区域、表格行、控件名称/状态/位置与键盘焦点提取。最多 250 个目标、70 个语义块，超出会截断。
- 默认使用 Gemini 官方 generateContent 接口，支持 JSON schema、可选图片输入、响应拦截/截断处理；保留 OpenAI 兼容接口作为可选项。
- 页面摘要、最多 6 个浅层候选方向；支持定位到章节、手动操作或明确确认一次点击。
- 文档/快照绑定、稳定元素 ID、执行前名称/角色/状态/链接校验、重复点击授权失效、标签页切换取消建议。
- 操作后比较页面地址、内容、控件状态与焦点；没有证据时不宣称成功。
- 停止、取消、重复反馈；会话内研究事件 JSON 导出。分析耗时包括读取页面及模型等待，不应称作纯模型延迟。

## 与 Gemini 草稿的取舍

保留结构化语义内容与摘要/选项循环，修复了草稿中每次提取重置 ID、章节没有可定位 ID、直接使用 input.value 作为标签等问题。

目前还没有实现任意网页的 `TYPE_AND_SUBMIT`、由模型生成的 `REFINE_GOAL` 选项、任意网站跨页自动重新调用 AI 或完整研究实验管理。已实现 Google 搜索启动器及搜索结果的自动分析；普通链接跳转后仍需授权新站点并手动分析。可以手动输入跟进目标；表单填写和文件选择仍由用户在网页完成。

没有采用草稿中的 `aria-modal=true` 浮层：该例子缺少完整的焦点约束和模态行为。当前使用原生按钮集合，不把动作伪装为 listbox 的选择状态。NVDA 浏览模式可能消费方向键，Tab/Shift+Tab/Enter 始终作为备用路径。仍需真实 NVDA 用户验证。

## 边界与数据

- 仅支持主文档普通 DOM；不遍历 iframe、网站 Shadow DOM、Canvas 或浏览器内置 PDF。DOM 提取只是可访问性语义的近似，不是浏览器完整 accessibility tree。
- `document.activeElement` 不代表 NVDA 虚拟阅读光标。不生成未经验证的 Tab 次数。
- 默认使用 activeTab 临时授权；跨站后需再次点击图标或快捷键。v0.2.4 可在侧栏点击“允许读取所有普通网页”，经 Chrome 确认后获得可选的 HTTP/HTTPS 连续浏览权限，也可撤销。未开启时，自动分析搜索结果单独申请 Google 权限。本机服务域名仍是唯一安装时必需的站点权限。授权本身不会调用模型。
- 搜索后自动分析只读取 DOM，不自动发送截图（跨站后截图的临时授权可能已失效）。如需截图，请在结果页点击扩展图标后手动分析。遇到验证码、地区重定向、登录或同意页面时可能需要手动处理；不宣称搜索结果完整或网页事实已验证。
- 某些网站不接受脚本点击；文件选择、浏览器权限提示等仍需手动操作。发送点击不代表业务操作成功，也不会提供虚假的撤销功能。
- API 分析会发送目标、当前页 URL、可见文字、标签、位置和状态。不会读取输入框值，但正文、链接或截图仍可能含私人信息。截图默认关闭且没有自动遮挡；请只使用非敏感测试页面。
- API Key 只在服务进程中使用。连接码保存在 Chrome 本地存储和被 Git 忽略的 .local/connection-code 文件中。删除该文件并重启服务可以重新生成连接码。服务只绑定 `127.0.0.1`，校验扩展 Origin 和连接码，不记录页面或模型请求正文。
- 系统提示词把网页内容当作不可信数据；目标校验和逐步确认降低错误风险，但不保证模型摘要或动作意图正确。
- 研究记录只在面板内存中保留，关闭面板会丢失；导出前请人工标注任务成功、错误、参与者和条件。不会自动追踪 baseline，也不能据此直接声称实验效果。
- 浏览器语音识别可能依赖在线服务；不可用时使用文字输入。麦克风路径尚未实机验证。

## 验证

首次准备测试：运行 `npm ci`，然后运行 `npx playwright install chromium`。`npm test` 依次运行 Node 逻辑测试与 Playwright 浏览器测试；缺少依赖或浏览器时直接失败，不静默跳过。可用 `GUIDESCREEN_BROWSER` 指定其他 Chrome 可执行文件；默认使用 Playwright 安装的 Chromium。无需 Codex 特定路径。

常用命令：

```powershell
npm test                  # 全部 20 个 Node 测试 + 5 个浏览器测试
npm run test:unit         # 仅 Node 测试
npm run test:e2e          # 仅 Playwright 浏览器测试
npm run test:ui           # 打开交互式测试窗口
npm run test:report       # 查看最新 HTML 报告
```

浏览器用例位于 `e2e/browser.spec.js`，配置位于 `playwright.config.js`。报告输出至 `playwright-report/`；失败时的截图、录像和 trace 输出至 `test-results/playwright/`（浏览器未启动时可能只有错误和 trace）。测试使用隔离浏览器，不操作日常 Chrome。依赖由 `package-lock.json` 锁定。初始化使用 [Playwright 官方工具](https://playwright.dev/docs/intro)。

当前开发验证覆盖：模型请求格式及伪造目标拒绝、输出长度限制、上游错误处理、截图开关、Chrome 中的页面提取、密码值排除、稳定 ID、旧快照拒绝、点击和章节焦点。自动化套件中的模型请求使用模拟响应，不消耗真实 API 额度；尚未完成 Chrome 扩展安装级测试与 NVDA 用户测试。

更新：Gemini 已通过真实 API 的简单问答和虚构页面结构化建议测试。v0.2 共 21 项测试通过，包括搜索词编码、拒绝权限、取消搜索、等待期间停止、切换标签页和重定向检测。界面测试在 Chrome 中运行，Chrome 扩展 API 用替身模拟；真实已安装扩展的可选权限弹窗、Google 搜索与 NVDA 仍需实机验证。

## 后续优先级

1. 用你的 Gemini Key / 模型联调，完成 Chrome + NVDA 键盘和语音检查。
2. 增加显式动作结构：点击、定位、搜索字段输入并提交；确认界面显示准确文本和提交目标。
3. 保存按标签页隔离的目标与待检查状态，处理页面导航、权限重新授予与新标签页；再增加自动摘要。
4. 支持语义 follow-up 选项、目标历史与恢复；扩展信息密集页面的内容覆盖。
5. 在实验协议确定后加入 baseline/GuideScreen 条件、任务标识、确认耗时和人工结果标注。

## 依据

- 项目文件：`../GuideScreen_Literature_Review_Revised.md`；`../../project proposal/annotated-GuideScreen20wu.pdf`。
- [Chrome activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab)：临时页面权限及跨站撤销。
- [Chrome scripting](https://developer.chrome.com/docs/extensions/reference/api/scripting)：主文档脚本注入。
- [Gemini generateContent](https://ai.google.dev/api/generate-content) 与 [API Key](https://ai.google.dev/gemini-api/docs/api-key)：官方 REST 请求、结构化输出、图片输入与身份验证。
- [OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create)：兼容请求的 messages / image_url 结构。不同服务商仍可能有兼容差异。

### v0.2.2：阅读 Google AI 摘要

- Google 结果页可见的 AI Overview 作为独立页面内容提取，优先保留正文和其中的链接；正文读取支持 `[role=main]`。
- “可以探索的方向”固定提供“阅读 Google AI 摘要”（检测到摘要时），显示页面原文、高亮对应区域，并提供来源链接。摘要区域只能定位，不能整块点击；链接仍需确认。
- 模型根据页面内容回答，并将 Google AI 摘要与已核实的来源信息区分。摘要可能延迟出现，若首次分析没有显示，请在网页摘要出现后重新分析。未展开或未加载的内容不会被当作已读取。
- 更新后需在扩展管理页重新加载扩展，再刷新搜索结果页。服务端提示词也有更新，需要重启服务。
- 验证：23 项测试通过，包含摘要提取、控件数量截断时优先保留摘要及链接、内容变化后拒绝旧操作、原文纯文本显示和链接确认。另在用户真实 Google 页面验证提取成功；模拟 Chrome API 的面板测试不等同于完整已安装扩展端到端测试。

### v0.2.3：普通搜索结果

Google 搜索页按页面顺序独立提取最多 20 条可见的网站结果（标题、网址、结果预览），优先保留对应可点击链接，避免前 250 个控件的限制挤掉结果。在“可以探索的方向”直接显示这些结果，不依赖模型是否推荐；选择可高亮标题链接，打开仍需确认。结果预览来自搜索页，不表示已经读取目标网站。AI 摘要继续作为独立阅读选项。Google 布局变化可能影响识别。

验证：24 项测试通过；在用户实际“开放sfu时间”结果页提取到其提供的全部 9 条结果及预览。更新需重新加载扩展并刷新搜索页；无需重启服务或更换连接码。

### v0.2.5：正文优先的 AI 分析

分析时将主内容区正文（保留换行、最多 24000 字符）、表格、采集时间和页面地址作为 pageContent 传给 Gemini。结构化段落和目标也优先读取主内容区，避免顶部菜单占满配额。Gemini 先返回对用户问题的实际回答，再给出有描述性标题和依据的建议；控件 ID 仅用于绑定建议到真实网页。面板显示“内容总结与回答”，保留总结换行。

已在真实 SFU Library hours 页面采集正文并调用已配置 Gemini，返回三馆及服务区的状态、时段和四个相关后续建议。页面未给出的日期/时间不能推断，未展开内容不算已读。25 项测试通过。升级需重新加载扩展、刷新网页，并重启本机服务以使用新提示词。模式需选择 AI（本地演示不会调用 Gemini）。

### 自动化验证（可重复运行）

在 guidescreen 目录执行：

```powershell
npm run test:automation
npm run test:live
```

- `test:automation`：不调用模型；运行回归测试，然后用包含 300 个无关菜单的测试页验证正文提取、模拟模型回复、侧栏展示和选择建议不会自动点击网页。
- `test:live`：运行同一回归套件，打开 SFU Library hours 公开页面，读取当时显示的正文，通过独立本机 HTTP 服务调用 `.env` 中的模型，再验证回复显示到侧栏。会产生一次实际模型请求及相应费用；网页或服务不可用时以失败退出，不伪装通过。
- 实际测试使用随机空闲端口和临时连接码，结束后只关闭自己启动的服务及测试浏览器，不重启日常服务，不更换日常连接码。默认服务仍使用 4317。
- 结果分别保存于 `test-results/automation-offline/` 和 `test-results/automation-live/`：`report.json` 为检查结果、总结和建议；`regression.txt` 为回归日志；`panel.png` 为面板截图。每次覆盖该模式的报告。报告不包含 API Key 或连接码。
- 脚本使用项目内的 Playwright 依赖和已安装的 Chromium；准备命令为 `npm ci` 和 `npx playwright install chromium`。可通过 `GUIDESCREEN_BROWSER` 指定浏览器路径。回归阶段包含 Node 与正式 Playwright 两个套件。
- SFU 返回 BotStopper / 拒绝访问页面时，live 检查失败并保存 `site-blocked.png`；不会把拦截页当成成功提取的正文，也不会绕过验证。
- 范围：真实浏览器渲染、真实页面提取（live）、真实服务和模型请求（live）。侧栏的 Chrome 扩展接口是模拟的，因此不会验证已安装扩展的权限弹窗和重载生命周期；内容断言也不代表逐句核实模型所有事实。

### v0.3.0：语音优先浏览

页面总结完成后自动朗读正文回答和前三个编号建议；全部搜索结果仍可视浏览。支持重听、暂停/继续、停止、语速设置。Ctrl+Space 暂停/继续，Esc 停止待处理任务。使用 NVDA 时可关闭自动朗读，改由屏幕阅读器播报状态。中文/英文语音按设置中的语言选择；实际声音取决于浏览器和系统。

语音输入改为单次说话：点击“说出目标或指令”，说目标进入搜索确认；“选择一”预览建议，“确认”执行已选步骤，“取消”取消待处理建议，“重听”重读总结，“分析当前页面”直接分析。网页文字和模型输出不能触发语音命令。浏览器可能要求麦克风许可，在线识别服务不可用时用键盘继续。

默认在确认操作且观察到页面变化后自动分析和朗读（可在设置关闭，AI 模式会发送新页面内容）。初次设置折叠，文字和按钮加大。升级需重新加载扩展并刷新网页；本次没有更改后端。设计与评估边界见 DESIGN.md。

验证：23 个 Node 测试、5 个 Playwright 浏览器测试及离线总结流程通过。语音输出和麦克风在自动化中模拟；实际发声、识别准确度、Chrome 麦克风授权及 NVDA 共存仍需人工验证，不能据此宣称低视力用户可用性评估已完成。

### v0.3.1 — English-first testing

The interface, status/error messages, Gemini summaries and suggestions, speech recognition, and read-aloud output now use English. Old saved Chinese language settings migrate to `en-US`. Gemini is explicitly asked to translate meaning into English rather than output pinyin. Speech synthesis selects an English voice when available instead of relying on the system default. If installed voices contain no English voice, reading reports an error rather than selecting an unrelated language.

English commands include “choose one”, “select three”, “confirm”, “read this page”, “repeat”, “pause reading”, “resume reading”, and “cancel”. Original website names and extracted source text are preserved as evidence; they are not automatically rewritten.

Validation: 24 Node tests, 5 browser tests, and the offline automation flow passed. A real Gemini call with a Chinese question and the saved SFU snapshot returned an English summary and English suggestions (this was not a current-hours check). Reload the extension, refresh the webpage, and restart the local service to load the updated model instructions. The saved connection code survives restarts. Physical voice quality still requires listening in Chrome.

### v0.3.2 — Optional screenshot failure no longer blocks analysis

Reproduced the Chrome captureVisibleTab error in the installed extension with screenshot enabled and ordinary HTTP/HTTPS access already granted. Screenshot capture now checks the active page before and after capture. A capture failure proceeds with text-only analysis and displays/reads an explicit notice; a changed active page rejects the request. No all-URLs permission was added. The screenshot preference is preserved.

Verified a live installed-extension analysis through Gemini after refreshing the panel: English summary and four suggestions displayed with the text-only notice. Added unit coverage for capture denial, success, and navigation during capture, plus a panel-to-API regression proving that the denied image is omitted and the summary still displays. Chrome screenshot permissions are described in https://developer.chrome.com/docs/extensions/reference/api/tabs#method-captureVisibleTab .

### v0.3.4 — Stop repeating optional screenshot warnings

When Chrome denies capture permissions, the screenshot checkbox is switched off and saved. Analysis continues normally; the successful summary status remains visible and spoken output contains the summary rather than permission instructions. A quiet “Text-only analysis” context note identifies the fallback. Users may explicitly re-enable screenshots in settings. Regression checks verify the setting is saved and a second analysis does not retry denied capture.

## Comparison tools and evaluation

See [the baseline evaluation plan](docs/BASELINE-EVALUATION.md) for sourced comparisons with Gemini in Chrome, Chrome Reading mode, Read Aloud, NVDA and Copilot, and a proposed controlled usability study. [The results template](docs/study-results-template.csv) contains headers only; no participant study results have been collected by these scripts.
