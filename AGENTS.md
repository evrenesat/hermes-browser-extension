# MyHermes (hard fork of Hermes Browser Extension)

Hard fork of `abundantbeing/hermes-browser-extension`. Public, MIT. We do not
track upstream compatibility: settings, storage keys, themes and UI may change
freely. Upstream is the `upstream` remote for cherry-picking fixes only.

## Goal of the fork

A calm, desktop-first side panel for daily use with a mouse and keyboard in a
narrow sidebar (Firefox sidebar on macOS is the owner's main target; Chromium
side panel second). Dense, legible, quiet; no retro/cyberpunk chrome.
See `docs/design/ui-revamp.md` for the design system and decisions.

## Layout

- `extension/` MV3 extension source. `sidepanel.html|js|css` is the main UI;
  `sidepanel-calm.css` is the fork's design layer, loaded last.
- `extension/lib/*.mjs` shared modules (gateway transport, themes, onboarding,
  model discovery, browser control).
- `companion-plugin/` optional Hermes gateway plugin (Python).
- `tests/*.test.mjs` node:test unit tests (`npm test` builds Firefox first).
- `temp/` is scratch (git-ignored); `temp/harness/` holds the visual QA harness.

## Keyboard, voice and actions

- Shortcuts: `focus-chat` and `voice-ask` commands in both manifests. On Firefox `focus-chat` opens `quick-ask.html` as the toolbar popup (`action.setPopup` + `openPopup`, then the popup is cleared so the toolbar button still toggles the sidebar), because Firefox never focuses an extension sidebar; the popup hands `{ text, presetId }` to the panel as a `quick-ask` intent. `background.js` opens the panel before any await, then leaves a panel intent (`lib/panel-intent.mjs`: session storage plus a runtime message); the panel acts on it once.
- Voice: `lib/voice-capture.mjs` holds the pure timing decisions (getUserMedia timeout, voice-ask pause/no-speech rules); `lib/voice-trace.mjs` is the step log shown in Settings > About and in copied diagnostics. Record a trace step for every new capture branch.
- In the Firefox sidebar the mic permission reads `prompt` and getUserMedia never settles, so the panel opens `voice-dictation.html?autostart=1` instead. That page must read settings through `hydrateHermesBrowserSettingsFromStorage`, because the API token is in the saved-connection secrets.
- Spoken answers: a turn whose text came from voice is read aloud through the read-aloud player when it finishes (`speakLatestReply`); `openingForSpeech` in `lib/read-aloud.mjs` picks the opening.
- Actions strip (`lib/action-presets.mjs`) and Settings > Actions & prompts (`lib/context-menu-editor.mjs`, list and detail views) both read the right-click config; panel presets run through `executeContextMenuRequest(request, 'current')`.
- Harness: `temp/harness/kv.mjs` (Chromium scenarios: iconRows, presets, actionsPane, voiceAsk, dictationTab; `FAKE_MIC=1`), `temp/harness/ff-voice.mjs` (real Firefox sidebar: mic, `GRANT=1` to simulate a remembered mic grant, `SHORTCUT=focus-chat|voice-ask`, `POPUP_E2E=1` for quick ask, `REVAMP=1` for the new sidebar with vertical tabs, `GRANT_HOSTS=1` for all-sites access). `npm run build` wipes `dist/firefox`; rebuild it before Firefox runs.

## Working rules

- Merging to `main` ships: it signs a new Firefox version that installed copies pick up by themselves. Work on a branch and merge through a green PR. See `ARCHITECTURE.md` for the release flow and for names that must not change.
- User-visible text says MyHermes. Never change the Firefox add-on ID in `scripts/firefox-release.mjs`.
- Build: `npm run build` (Chromium, `dist/`), `npm run build:firefox`.
- Verify: `npm test` and `npm run check:js`. Many tests are source-shape
  tests over CSS/HTML; when a redesign intentionally changes a contract,
  update or delete the test in the same commit and say so in the message.
- Visual check: `node temp/harness/capture.mjs <outdir>` (fake gateway +
  Playwright screenshots). Look at the screenshots before claiming a UI change works.
- Project management lives in Paperclip (personal company, project
  "Hermes Browser Extension"). GitHub issues are the public mirror.
- Commit messages: `<type>/<scope>: <imperative summary>` plus a few bullets.
