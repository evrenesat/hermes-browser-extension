# MyHermes

A browser side panel for [Hermes Agent](https://hermes-agent.nousresearch.com/docs): a simplified version of [Hermes Browser Extension](https://github.com/abundantbeing/hermes-browser-extension) by Jon Komet, made for daily desktop use with a keyboard or voice.

It reads the page you're on, sends it with your question to your own Hermes (local gateway, Hermes Cloud or a remote one), and shows the reply next to the page.

| Before (original) and after (MyHermes) | Chat | Settings |
| --- | --- | --- |
| <img src="./docs/screenshots/before-after.png" alt="The original panel next to the MyHermes panel" width="300" /> | <img src="./docs/screenshots/chat-long-top-360-dark.png" alt="A conversation in the MyHermes panel, dark mode" width="240" /> | <img src="./docs/screenshots/settings-home-360-dark.png" alt="The searchable settings list" width="240" /> |

## What we're aiming for

A quiet, compact panel that you can leave open all day:

- The conversation gets the space. Controls are small and stay out of the way until you need them.
- Everything works from the keyboard, and common questions can be asked by voice.
- It fits a narrow desktop sidebar. Firefox on macOS is the main target, Chromium comes second.
- When something fails or gets cut off, the panel says so and offers the action that fixes it.

"Simplified" is about the interface and the defaults. Most of the original's features are still here, just less prominent. The design rules are in [docs/design/ui-revamp.md](./docs/design/ui-revamp.md).

## How it differs from the original

| Original | MyHermes |
| --- | --- |
| Retro look: display fonts, background artwork, pixel icons | One neutral theme with system fonts and line icons by default. The other themes are still selectable. |
| Message boxes with role labels, a separate Ask Hermes row | Plain replies, compact user bubbles, one composer box |
| Settings as large category cards | A searchable list, with rare options under Advanced |
| Setup asks for theme, font, style and layout first | Two steps: welcome, then connect |
| The sidebar shortcut only toggles the panel | `Ctrl/Cmd+Shift+H` to type a question, `Alt+Shift+H` to ask by voice and hear the answer |
| Three fixed prompt suggestions | An actions strip that runs your own prompts on the page or selection |
| Page text stops at 30,000 characters without telling you | 40,000 characters, a notice when text was cut, and with this repo's gateway plugin Hermes can read the rest |

MyHermes is a separate project, not an official release of the original. It has its own add-on ID and settings, and it doesn't try to stay compatible. Fixes from the original are picked up by hand when they're useful.

## Install in Firefox

Needs Firefox 142 or newer.

1. Download the `.xpi` from the [latest release](https://github.com/evrenesat/hermes-browser-extension/releases/latest).
2. Open `about:addons`, click the gear, choose **Install Add-on From File** and pick the `.xpi`.
3. Open the sidebar with `Ctrl+Shift+H` (`Cmd+Shift+H` on macOS) and connect to your Hermes.

Mozilla signs each release as an unlisted add-on, so it isn't in the Firefox Add-ons catalog. Firefox checks this repo for new versions about once a day and installs them by itself. To update right away, open `about:addons`, click the gear and choose **Check for Updates**.

Coming from the original extension? Settings don't carry over, because Firefox treats MyHermes as a different add-on. Remove the original after you've connected this one, since both add a sidebar and use the same shortcuts.

## Install in Chrome or Edge

There's no packaged Chromium release. Build it and load it unpacked:

```bash
git clone https://github.com/evrenesat/hermes-browser-extension.git
cd hermes-browser-extension
npm ci
npm run build
```

Open `chrome://extensions` or `edge://extensions`, turn on **Developer mode**, click **Load unpacked** and select `dist/`. After a code update, build again and click **Reload** on the MyHermes card.

## Requirements

- A working Hermes Agent, with its API server reachable for Local or Remote mode. Hermes Cloud needs a signed-in agent tab instead.
- Firefox 142+, or a Chromium browser with Side Panel support (116+).
- Node.js 20+ if you build it yourself.

## Firefox scope

MyHermes on Firefox is a chat-and-context client with a restricted Hermes Control: pairing, the sidebar (declared with `sidebar_action`, not the Chromium side panel), streaming replies, attachments, and page-context capture all work, and Hermes Control can read the page, open addresses, scroll, take a screenshot you allow, and list, open, switch and close tabs. Firefox has no equivalent to Chromium's `debugger` API, so the Firefox package omits that permission, and that means no trusted input (no clicks, typing or key presses) and no control of controls inside frames on Firefox. Hermes Control says so when it is asked for one of those, and Settings > About & Diagnostics lists every Firefox limit before you start a task. The newer panel screens (first-time setup, Projects, capability states, Compact context) use no Chromium-only API, but they were not exercised in the Firefox sidebar for this release.

If you need Hermes to click or type on your behalf, load the extension in Chrome, Edge, Brave, or another Chromium browser. [guides/firefox.md](./guides/firefox.md) has the table of what is supported, limited, experimental and unavailable on each surface, and why; the general compatibility matrix is in [guides/connection-guide.md](./guides/connection-guide.md).

## Hermes Control

Hermes Control lets Hermes operate a tab you attach. It is opt-in and off until you turn it on. It is complete on Chromium; Firefox has a restricted version (no clicks, typing or frame control, see [guides/firefox.md](./guides/firefox.md)).

- **Current Hermes needs the extension's Hermes plugin for it.** Hermes 0.22.5 and earlier carry Hermes Control themselves. Hermes builds from October 24, 2026 on (canary, and every release after 0.22.5) get it from the `hermes-browser-extension` plugin: run `hermes plugins install https://github.com/evrenesat/hermes-browser-extension.git#companion-plugin --enable` (add `--profile <name>` per bot) and restart the gateway. [companion-plugin/README.md](./companion-plugin/README.md) lists everything it needs.
- **Several tabs at once.** Hermes can list the tabs it may use, open pages in new background tabs, act in any of them by tab id without changing what you are looking at, close tabs (after asking you), and group the ones it opened. A link Hermes clicks that opens a new tab becomes a tab it can use, and every result says which tab it ran in.
- **The attached tab is announced to the model.** Each turn tells Hermes the tab is ready and lists its interactive elements with refs, so the first click works without a separate snapshot or navigate step.
- **Every action returns the updated page.** Click, type, scroll, and navigate give back a compact, redacted view of the page with fresh refs, so Hermes can chain steps.
- **One debugger session per attached tab.** Chrome shows its debugging banner while a tab is attached. The session detaches when you detach the tab, pause or turn off control, or after 60 seconds without a command.
- **Approvals still gate risky actions.** Consequential or privileged actions wait for your approval, and restricted pages and sensitive fields stay blocked.
- **Frames are read and judged again at action time.** Hermes can reach controls inside same-site frames of an attached page, such as a live chat box. A frame on a restricted page is never read, and a click, type or hover is refused if the frame it would land in has moved to a restricted address since the page was read or is covered by one. Frames from another site, which Chrome runs in their own process, are not read or acted on.

## Keyboard and voice

| Keys | What it does |
|---|---|
| `Alt+H` | Toolbar button: opens the panel (toggles the Firefox sidebar). |
| `Ctrl+Shift+H` (`Cmd+Shift+H` on macOS) | Chromium: opens the side panel with the cursor in the chat box. Firefox: opens a small quick-ask popup with the cursor in it (Firefox never gives an extension sidebar keyboard focus); pressing it again while the popup shows closes the popup and the sidebar. Enter sends to the sidebar chat; Tab reaches the actions, and an action uses what you typed as extra instructions. |
| `Alt+Shift+H` | Opens the panel and listens. Ask about the page; a pause sends it, a second press sends at once, `Esc` cancels. |
| `Tab` in the chat box | Moves to the Actions strip (your right-click prompt actions). Arrows or `1`-`9` pick, `Enter` runs, `Esc` goes back. |

Change the keys at `about:addons` > gear > Manage Extension Shortcuts in Firefox, or `chrome://extensions/shortcuts` in Chromium.

Answers to spoken questions are read aloud. Settings > Voice > Spoken answers turns this off or switches between the opening only (default) and the whole answer. Settings > Actions & prompts edits the actions.

Known issues:

- Firefox never moves keyboard focus into an extension sidebar (its `SidebarFocused` event has no handler in the extension sidebar wrapper), which is why `Cmd+Shift+H` uses the quick-ask popup there.
- The first mic use in the Firefox sidebar opens a Hermes tab to ask for the microphone. Tick "Remember this decision" there; after that the sidebar records directly.
- If the mic seems to do nothing, Settings > About > Voice capture log shows each step of the last attempt.

## Connect to Hermes

Settings exposes the same three product-level choices as Hermes Desktop:

| Connection mode | Use it for | Transport and boundary |
| --- | --- | --- |
| **Local gateway** | Hermes running on this machine | Local API server, default `http://127.0.0.1:8642`, with a scoped browser token or `API_SERVER_KEY`. |
| **Hermes Cloud** | A signed-in Hermes Cloud agent open in a normal browser tab | Trusted Dashboard Attach mints a short-lived, single-use WebSocket ticket from the active HTTPS agent tab. Chat-only; no page text, selected text, open-tab context, or attachments are sent. |
| **Remote gateway** | A self-hosted Hermes backend on another machine or behind a trusted proxy | With a key: remote API server. Without a key: signed-in HTTPS dashboard ticket/WebSocket. |

Existing installations migrate automatically: prior `local-api` settings become Local gateway, while prior `remote-api` and `remote-dashboard` settings remain Remote gateway. A legacy remote dashboard is never silently relabeled as Hermes Cloud.

Settings > Connections lists your saved connections as cards that show each one's kind and address; select a card to switch. **Add** opens a window that takes you through a new connection: where it is (this computer, a remote gateway or Hermes Cloud), how you sign in (the browser, or an API key or browser token) and its options (custom headers for a gateway behind an authenticating proxy, and a note for a gateway with its own certificate). The connection is tested before it is added; if the test fails you can try again, open the address in a tab to accept its certificate, or add it untested. A connection added with the browser sign-in starts signing in as soon as it is added. **Options** changes the headers and the certificate note of the connection you are using, **Rename** opens a name field in place, and **Delete** opens a window that lists your connections, so you choose which one to remove, and says what it removes. Custom headers go with every request the extension makes to that address, streamed replies included, and to nothing else; a browser cannot put headers on the dashboard's live WebSocket connection. A private network needs nothing special: start the SSH tunnel, Tailscale or WireGuard first, then add a Remote gateway at the address it gives you, with your API key. An extension cannot open an SSH session itself. Each entry keeps its own gateway address, API key/browser token, and dashboard settings in browser-local storage. Your existing setup becomes the first entry. Switching saves the current settings, closes the old connection, and reloads the panel with a fresh chat on the selected gateway. Earlier conversations remain in that gateway's session list. Only one saved connection is active at a time; enable Hermes Control again when you need it on the selected connection.

### Local API server

Local-only is the safest default. Put this in your Hermes `.env` on the machine running Hermes: `%LOCALAPPDATA%\hermes\.env` on native Windows, `~/.hermes/.env` on Linux/macOS/WSL, or `$HERMES_HOME/.env` if you relocated the data dir or use a named profile:

```bash
API_SERVER_ENABLED=true
API_SERVER_HOST=127.0.0.1
API_SERVER_PORT=8642
API_SERVER_KEY=<your-api-server-key>
API_SERVER_CORS_ORIGINS=chrome-extension://<your-extension-id>
```

On Firefox the extension origin is `moz-extension://<extension-uuid>`, not `chrome-extension://<id>`. Use that form in `API_SERVER_CORS_ORIGINS` instead. Copy the exact value from Settings → Support diagnostics (**Extension origin**). Firefox assigns the UUID when the extension is installed, so copy it again after a reinstall.

Start or restart the gateway:

```bash
hermes gateway run
```

Verify the API server:

```bash
HERMES_GATEWAY_URL=http://127.0.0.1:8642
HERMES_API_TOKEN='<your-api-server-key-or-browser-token>'
curl "$HERMES_GATEWAY_URL/health"
curl -H "Authorization: Bearer $HERMES_API_TOKEN" "$HERMES_GATEWAY_URL/v1/models"
```

Then in the extension side panel:

1. Click **Connect to Hermes**, the last step of first-time setup or the pop-up that opens when the panel is not paired, and approve locally if your Hermes Desktop/gateway supports the approval flow. **Connect later** or the pop-up's X dismisses it.
2. If approval is not available yet, click **Manual setup**.
3. Choose **Local gateway**.
4. Use Gateway URL `http://127.0.0.1:8642`.
5. Paste your scoped browser token or `API_SERVER_KEY`.
6. Click **Test connection**, then **Save settings**.
7. Open a normal `https://` page and ask: `Summarize this page in one sentence.`

### Remote and Cloud

For a remote machine, bind the API server to a reachable trusted interface and keep CORS narrow. Use a private same-LAN/Tailscale/VPN host with HTTP, or put the API server behind a trusted HTTPS reverse proxy. Do **not** expose the Hermes API server naked to the public internet.

Hermes Cloud uses **Trusted Dashboard Attach**: open your Hermes Cloud agent in a normal browser tab, sign in, choose **Hermes Cloud** in Settings, and click **Connect to Hermes**. The ticket stays in memory only and is never persisted or logged. Cloud is **Chat-only** in this release.

Full setup for remote API servers, self-hosted dashboards, and what syncs after connection is in [guides/connection-guide.md](./guides/connection-guide.md).

## Security model

MyHermes is intentionally conservative:

- Local gateway by default; remote API server support requires an explicit URL, token, and CORS allowlist.
- Hermes Cloud and self-hosted dashboard attach require an explicit HTTPS origin, the exact active signed-in tab, and a short-lived single-use WebSocket ticket kept only in memory.
- Cloud/dashboard-ticket connections are Chat-only and cannot send browser page text, selected text, open-tab context, or attachments.
- Strong bearer/API key required for API access.
- Page content is wrapped as untrusted context before it reaches Hermes.
- Credential-bearing URLs are omitted from active, selected, open-tab, pinned-scope, prompt, receipt, and payload-hash surfaces.
- Page context capture is read-only. Page control exists only through opt-in Hermes Control (complete on Chromium, restricted on Firefox), which acts on tabs you attach and pauses risky actions for approval. Hermes Assist may insert a reviewed draft into a supported focused composer only after an explicit user action; it never clicks Send/Post/Submit, navigates, checks out, or performs browser-control workflows.
- Chromium builds request `debugger` for opt-in Hermes Control; Firefox builds omit it. No `nativeMessaging`, `cookies`, `history`, or `bookmarks` permissions. `downloads` is limited to explicit user-requested generated-image/artifact saves.
- Restricted pages include browser internals, extension pages, and obvious banking/crypto/password/payment/health/government-tax categories.

See [`SECURITY.md`](SECURITY.md), [`PERMISSIONS.md`](PERMISSIONS.md), [`DATA-FLOW.md`](DATA-FLOW.md), and [`PRIVACY.md`](PRIVACY.md) for details.

## Troubleshooting

Tools available to the agent come from your Hermes setup. See the [Hermes docs](https://hermes-agent.nousresearch.com/docs).

### I loaded the extension but nothing works

Make sure you loaded `dist/`, not the repo root. The selected folder must contain `manifest.json` directly.

### Chrome still shows an older version after updating

The browser is still using the old unpacked build. Run `npm run build`, open `chrome://extensions` or `edge://extensions`, and click **Reload** on the MyHermes card. If that doesn't help, remove the card and load `dist/` again.

### Skills or profiles do not load

Startup shows Skills and Profiles separately. A current Hermes connection can load profiles and skills through its API routes when no dashboard is available. Older connections keep the dashboard path, and a missing route preserves the last loaded details instead of clearing them. A connected gateway does not guarantee that every catalog route is available, and each route is advertised on its own.

Images attached earlier in a session load again when the gateway serves its stored files. On a gateway that does not, the panel keeps the previews it still has and shows the file names for the rest.

After the Hermes backend is responding again, reopen the panel or use **Test connection** to retry. Existing skills and profiles are not deleted by a catalog timeout.

### Voice dictation records but no text appears

Hermes transcription needs an advertised API transcription route or a reachable dashboard transcription route. If neither is available, the panel uses browser speech when that browser supports it. A slow or unavailable browser speech download now falls through instead of leaving the click waiting, but browser speech itself depends on the browser.

### A reply is not read aloud

The speaker button beside Copy reads the finished reply aloud when you press it. With the Hermes dashboard reachable on this computer it uses your Hermes profile's own voice (the `tts` setting of that profile) through the dashboard's `/api/audio/speak` route; otherwise it uses the browser's speech voices, which are the ones your operating system offers. Settings → About & Diagnostics shows a **Voice (read aloud)** row naming the route in use: Gateway TTS, Browser speech or None. If Hermes has no voice set up or cannot make the audio, that row says the last read fell back to the browser's voice and gives Hermes' reason.

### Filing a support issue

Open Settings → **Support diagnostics** → **Copy Diagnostics** and paste the report into the GitHub issue or support thread.

The copied block includes version/build, browser family, gateway origin, connection state, each capability's state, source, age and reason, selected model/provider, context mode, extractor mode, last visible error, and a bounded gateway failure classification when available. It intentionally excludes API keys, bearer tokens, cookies, page text, selected text, tab titles, raw tracebacks, local paths, and full tab URLs.

### The side panel says it cannot connect

Check that Hermes Gateway/API server is running and reachable from the browser:

```bash
curl http://127.0.0.1:8642/health
# or, for remote mode:
curl http://<trusted-remote-host>:8642/health
```

If `/v1/models` fails, check `API_SERVER_KEY`, the extension's stored API key/browser token, and `API_SERVER_CORS_ORIGINS`. For remote mode, the browser extension origin (`chrome-extension://<id>`, or `moz-extension://<extension-uuid>` on Firefox) must be allowlisted on the Hermes machine. A session request that fails with HTTP 403 and no error body is the same CORS gate. The side panel then names the exact origin and the `API_SERVER_CORS_ORIGINS=` line to add to the Hermes `.env`, and your draft stays in the composer.

If the browser only reports a failed fetch, it cannot prove whether the gateway refused the connection, blocked the request, or received a turn before the response was lost. The side panel keeps the draft and offers **Check connection**. It never resends automatically. Check the session history before manually sending again, since a dropped response can leave delivery unconfirmed and a second send could duplicate the turn. An answered `/health` probe confirms reachability at probe time, not that the earlier turn failed because of CORS.

More troubleshooting, including runtime warnings and native Hermes computer use, is in [guides/troubleshooting.md](./guides/troubleshooting.md).

## Development

```bash
npm ci
npm run verify          # tests, syntax, voice, manifest and locale checks
npm run build           # Chromium, dist/
npm run build:firefox   # Firefox, dist/firefox/
```

For a local Firefox test, open `about:debugging`, choose **This Firefox**, then **Load Temporary Add-on**, and pick `dist/firefox/manifest.json`. It uses the same add-on ID as the release, so it replaces the installed copy until Firefox restarts.

```text
extension/          MV3 source: sidepanel, background worker, content scripts, lib/
companion-plugin/   optional Hermes gateway plugin (Hermes Control, browser-context tools)
scripts/            builds, release files, manifest checks
tests/              node:test suite
```

### Releases

Every merge to `main` runs [release-firefox.yml](./.github/workflows/release-firefox.yml): test, build, sign with Mozilla, publish a GitHub release, then download the published files and check them. The version is the one in `package.json` plus the workflow run number, for example `0.4.0.12`.

To roll back, revert the change on `main`. That ships the old code under a higher version, because Firefox never installs a lower one. If signing fails, start a new run from the Actions page instead of re-running the old one, since Mozilla refuses a version it has already seen.

The structure and release flow are described in [ARCHITECTURE.md](./ARCHITECTURE.md).

## Credits and license

Based on [Hermes Browser Extension](https://github.com/abundantbeing/hermes-browser-extension) by **Jon Komet** (`@abundantbeing`) and its [contributors](./CONTRIBUTORS.md). If the original work helps you, [support Jon on Ko-fi](https://ko-fi.com/T8Z726J5YZ). [Hermes Agent](https://github.com/NousResearch/hermes-agent) is by Nous Research.

MIT, see [LICENSE](LICENSE). The Rules typefaces in this repo are licensed to the original project and aren't included in the signed Firefox package. Details are in [extension/assets/fonts/README.md](extension/assets/fonts/README.md).
