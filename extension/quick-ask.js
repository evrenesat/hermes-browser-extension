// Quick ask: a focused text box for Ctrl+Shift+H on Firefox. Firefox never
// gives an extension sidebar keyboard focus, but it does focus a toolbar
// popup. The question (or a preset, optionally with the typed text as extra
// instructions) is handed to the sidebar, which runs it in the current chat.

import { getBrowserApi } from './lib/browser-api.mjs';
import { initI18n, t } from './lib/i18n.mjs';
import { applyStoredPanelAppearance } from './lib/apply-stored-appearance.mjs';
import { CONTEXT_MENU_CONFIG_GET } from './lib/context-menu-controller.mjs';
import { normalizeContextMenuConfig } from './lib/context-menu-config.mjs';
import { presetActionsFromConfig, presetIndexForDigit, presetIndexForKey } from './lib/action-presets.mjs';
import {
  PANEL_INTENTS,
  PANEL_INTENT_MESSAGE,
  PANEL_INTENT_STORAGE_KEY,
  makePanelIntent,
  panelIntentStorageArea,
  QUICK_ASK_CLOSE_MESSAGE,
  QUICK_ASK_PORT_NAME,
} from './lib/panel-intent.mjs';

const browserApi = getBrowserApi();
const input = document.getElementById('quickAskInput');
const strip = document.getElementById('quickAskPresets');
const status = document.getElementById('quickAskStatus');
let presets = [];
let presetIndex = 0;
let windowId = null;
let sending = false;

function translateTitle(preset) {
  if (!preset.titleKey) return preset.title;
  const translated = t(preset.titleKey);
  return translated === preset.titleKey ? preset.title : translated;
}

function renderPresets() {
  strip.replaceChildren();
  presets.forEach((preset, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quick-ask-preset';
    button.dataset.presetId = preset.id;
    button.tabIndex = index === presetIndex ? 0 : -1;
    if (index < 9) {
      const key = document.createElement('span');
      key.className = 'quick-ask-preset-key';
      key.textContent = String(index + 1);
      key.setAttribute('aria-hidden', 'true');
      button.append(key);
    }
    button.append(document.createTextNode(translateTitle(preset)));
    strip.append(button);
  });
}

function focusPreset(index) {
  const buttons = [...strip.querySelectorAll('.quick-ask-preset')];
  if (!buttons.length) return;
  presetIndex = Math.max(0, Math.min(index, buttons.length - 1));
  buttons.forEach((button, position) => { button.tabIndex = position === presetIndex ? 0 : -1; });
  buttons[presetIndex].focus();
}

function showStatus(message) {
  status.textContent = message;
  status.hidden = !message;
}

/**
 * Hand the question to the sidebar. The sidebar is opened first, inside the
 * key handler, because Firefox only allows that while handling user input.
 */
async function deliver({ text = '', presetId = '' } = {}) {
  if (sending) return;
  const question = String(text || '').trim();
  if (!question && !presetId) return;
  sending = true;
  try {
    browserApi?.sidebarAction?.open?.()?.catch?.(() => {});
  } catch {
    /* the panel also picks the intent up the next time it opens */
  }
  const intent = { ...makePanelIntent(PANEL_INTENTS.quickAsk, { windowId }), text: question, presetId: String(presetId || '') };
  try {
    await panelIntentStorageArea(browserApi)?.set?.({ [PANEL_INTENT_STORAGE_KEY]: intent });
    await browserApi.runtime.sendMessage({ type: PANEL_INTENT_MESSAGE, ...intent }).catch(() => undefined);
    window.close();
  } catch (error) {
    sending = false;
    showStatus(error?.message || String(error));
  }
}

function handleInputKeydown(event) {
  if (event.isComposing) return;
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    void deliver({ text: input.value });
    return;
  }
  if (event.key === 'Tab' && !event.shiftKey && presets.length) {
    event.preventDefault();
    focusPreset(presetIndex);
    return;
  }
  if (event.key === 'Escape') {
    event.preventDefault();
    window.close();
  }
}

function handlePresetKeydown(event) {
  const button = event.target.closest?.('.quick-ask-preset');
  if (!button) return;
  const moved = presetIndexForKey(event.key, presetIndex, presets.length);
  if (moved !== null) {
    event.preventDefault();
    focusPreset(moved);
    return;
  }
  const digit = presetIndexForDigit(event.key, presets.length);
  if (digit !== null) {
    event.preventDefault();
    void deliver({ text: input.value, presetId: presets[digit].id });
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    void deliver({ text: input.value, presetId: button.dataset.presetId });
    return;
  }
  if (event.key === 'Escape' || (event.key === 'Tab' && event.shiftKey)) {
    event.preventDefault();
    input.focus();
  }
}

async function loadPresets() {
  try {
    const response = await browserApi.runtime.sendMessage({ type: CONTEXT_MENU_CONFIG_GET });
    if (response?.ok && response.config) presets = presetActionsFromConfig(normalizeContextMenuConfig(response.config));
  } catch (error) {
    console.warn('[Hermes Browser] Quick ask could not load the actions:', error);
  }
  renderPresets();
}

try {
  const port = browserApi.runtime.connect({ name: QUICK_ASK_PORT_NAME });
  port.onMessage.addListener((message) => {
    if (message?.type === QUICK_ASK_CLOSE_MESSAGE) window.close();
  });
} catch (error) {
  console.warn('[Hermes Browser] Quick ask could not register with the background:', error);
}

input.addEventListener('keydown', handleInputKeydown);
strip.addEventListener('keydown', handlePresetKeydown);
strip.addEventListener('click', (event) => {
  const button = event.target.closest?.('.quick-ask-preset');
  if (button) void deliver({ text: input.value, presetId: button.dataset.presetId });
});

input.focus();
await initI18n();
await applyStoredPanelAppearance(document.documentElement);
windowId = Number((await browserApi?.windows?.getCurrent?.().catch(() => null))?.id) || null;
await loadPresets();
input.focus();
