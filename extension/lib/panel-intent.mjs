// What a keyboard command wants the side panel to do once it is open.
//
// The background opens the panel inside the command listener (the only moment
// the browser treats it as user input), then leaves an intent for the panel:
// stored for a panel that is still loading, and sent as a runtime message for
// one that is already open. The panel acts on each intent once.

export const PANEL_INTENT_STORAGE_KEY = 'hermesPanelIntent';
export const PANEL_INTENT_MESSAGE = 'hermes-panel-intent';
// An intent older than this belongs to an earlier key press; ignore it. Long
// enough to cover a cold panel start that waits for the gateway first.
export const PANEL_INTENT_TTL_MS = 30_000;

export const PANEL_INTENTS = Object.freeze({
  focusChat: 'focus-chat',
  voiceAsk: 'voice-ask',
  // From the Firefox quick-ask popup: { text, presetId }.
  quickAsk: 'quick-ask',
});
// The quick-ask popup holds this runtime port open while it is showing, so
// a second Ctrl+Shift+H can close it (and the sidebar) instead of reopening it.
export const QUICK_ASK_PORT_NAME = 'hermes-quick-ask';
export const QUICK_ASK_CLOSE_MESSAGE = 'close';
// Longest question the quick-ask popup hands over.
export const PANEL_INTENT_MAX_TEXT = 8000;

const KNOWN_INTENTS = new Set(Object.values(PANEL_INTENTS));
const COMMAND_INTENTS = new Set([PANEL_INTENTS.focusChat, PANEL_INTENTS.voiceAsk]);

export function isPanelIntentCommand(command) {
  return COMMAND_INTENTS.has(String(command || ''));
}

/** The question and preset a quick-ask intent carries, bounded. */
export function quickAskPayload(value) {
  return {
    text: String(value?.text || '').trim().slice(0, PANEL_INTENT_MAX_TEXT),
    presetId: String(value?.presetId || '').trim().slice(0, 64),
  };
}

export function makePanelIntent(intent, { windowId = null, now = Date.now() } = {}) {
  const numericWindowId = windowId == null ? NaN : Number(windowId);
  return {
    intent: String(intent || ''),
    windowId: Number.isFinite(numericWindowId) ? numericWindowId : null,
    createdAt: now,
    expiresAt: now + PANEL_INTENT_TTL_MS,
  };
}

/**
 * True when `value` is an intent this panel should act on: known, not expired,
 * and for this panel's window when both sides know their window.
 */
export function isFreshPanelIntent(value, { now = Date.now(), windowId = null } = {}) {
  if (!value || typeof value !== 'object') return false;
  if (!KNOWN_INTENTS.has(value.intent)) return false;
  const expiresAt = Number(value.expiresAt);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  const intentWindow = Number(value.windowId);
  const panelWindow = Number(windowId);
  if (value.windowId != null && windowId != null && Number.isFinite(intentWindow) && Number.isFinite(panelWindow)) {
    return intentWindow === panelWindow;
  }
  return true;
}

export function panelIntentStorageArea(browserApi) {
  return browserApi?.storage?.session?.set ? browserApi.storage.session : browserApi?.storage?.local || null;
}
