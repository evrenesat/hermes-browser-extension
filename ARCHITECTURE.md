# Architecture

MyHermes is a browser extension (Manifest V3) that talks to a Hermes Agent gateway. There is no server of its own.

## Parts

| Part | Role |
| --- | --- |
| `extension/sidepanel.*` | Main UI: chat, sessions, settings. `sidepanel-calm.css` and the `calm-*.css` files are the fork's design layer, loaded last. |
| `extension/background.js` | Shortcuts, right-click menu, drafts that run without an open panel, Hermes Control. |
| `extension/content*.js` | Reads page text and draws Hermes Assist. `content-extractor.js` is generated from `lib/` by `scripts/build-content-runtime.mjs`. |
| `extension/lib/` | Shared modules: gateway transport, context protocol, themes, voice, locales. |
| `companion-plugin/` | Optional Python plugin on the gateway: page-capture chunks, browser tools, Hermes Control. |

Page context goes from the content script to the panel, then to the gateway you configured. See [DATA-FLOW.md](./DATA-FLOW.md).

## Names that must not change

The visible name is MyHermes. These keep the upstream name because the gateway, the plugin or saved sessions match on them: the `hermes-browser-extension` plugin ID, the `hermes_browser` session source, the default session title, and the `[Hermes Browser context unchanged` marker.

## Firefox release flow

1. A merge to `main` starts `.github/workflows/release-firefox.yml`.
2. `scripts/build-firefox.mjs` builds with `FIREFOX_BUILD_NUMBER` set. That adds the fourth version part and the `update_url`. Local builds have neither, so they never update themselves.
3. `web-ext sign --channel=unlisted` sends the build and a source archive to addons.mozilla.org and downloads the signed XPI. The credentials are the repo secrets `AMO_API_KEY` and `AMO_API_SECRET`.
4. `scripts/prepare-firefox-release.mjs` writes `updates.json` with the version, download link and SHA-256.
5. Both files go into one GitHub release. Firefox polls `releases/latest/download/updates.json`.
6. `scripts/verify-firefox-release.mjs` downloads the public files and compares the hash. A mismatch fails the run.

`scripts/firefox-release.mjs` holds the add-on ID and URLs. Changing the ID creates a different add-on: installed copies stop updating and lose their settings.
