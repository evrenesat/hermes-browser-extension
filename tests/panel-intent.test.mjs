import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  PANEL_INTENTS,
  PANEL_INTENT_TTL_MS,
  isFreshPanelIntent,
  isPanelIntentCommand,
  makePanelIntent,
  panelIntentStorageArea,
} from '../extension/lib/panel-intent.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('only the two panel commands are panel intents', () => {
  assert.equal(isPanelIntentCommand('focus-chat'), true);
  assert.equal(isPanelIntentCommand('voice-ask'), true);
  assert.equal(isPanelIntentCommand('_execute_action'), false);
  assert.equal(isPanelIntentCommand(''), false);
});

test('a fresh intent for this window is accepted', () => {
  const intent = makePanelIntent(PANEL_INTENTS.focusChat, { windowId: 3, now: 1000 });
  assert.deepEqual(intent, { intent: 'focus-chat', windowId: 3, createdAt: 1000, expiresAt: 1000 + PANEL_INTENT_TTL_MS });
  assert.equal(isFreshPanelIntent(intent, { now: 1500, windowId: 3 }), true);
});

test('expired, foreign-window and unknown intents are ignored', () => {
  const intent = makePanelIntent(PANEL_INTENTS.voiceAsk, { windowId: 3, now: 1000 });
  assert.equal(isFreshPanelIntent(intent, { now: 1000 + PANEL_INTENT_TTL_MS, windowId: 3 }), false, 'expired');
  assert.equal(isFreshPanelIntent(intent, { now: 1500, windowId: 4 }), false, 'other window');
  assert.equal(isFreshPanelIntent({ ...intent, intent: 'other' }, { now: 1500 }), false, 'unknown');
  assert.equal(isFreshPanelIntent(null), false);
});

test('an intent without a window applies to any panel', () => {
  const intent = makePanelIntent(PANEL_INTENTS.focusChat, { now: 1000 });
  assert.equal(intent.windowId, null);
  assert.equal(isFreshPanelIntent(intent, { now: 1200, windowId: 9 }), true);
});

test('intents prefer session storage and fall back to local', () => {
  const session = { set() {} };
  const local = { set() {} };
  assert.equal(panelIntentStorageArea({ storage: { session, local } }), session);
  assert.equal(panelIntentStorageArea({ storage: { local } }), local);
  assert.equal(panelIntentStorageArea(null), null);
});

test('the background opens the panel before its first await, with open() and not toggle()', () => {
  const source = read('extension/background.js');
  const start = source.indexOf('function handlePanelCommand(command, tab)');
  const body = source.slice(start, source.indexOf('\n}\n', start));
  assert.ok(start > 0, 'handler present');
  assert.doesNotMatch(body.split('openHermesPanelFromGesture(tab)')[0], /await/, 'nothing awaited before the open');
  assert.doesNotMatch(body, /toggle\(/);
  assert.match(source, /browserApi\.commands\?\.onCommand\?\.addListener\?\.\(handlePanelCommand\)/);
});

test('the panel acts on stored and messaged intents', () => {
  const source = read('extension/sidepanel.js');
  assert.match(source, /message\?\.type === PANEL_INTENT_MESSAGE/);
  assert.match(source, /await consumePendingPanelIntent\(\);/);
  assert.match(source, /if \(value\.intent === PANEL_INTENTS\.voiceAsk\)/);
});

test('quick ask is a panel intent but not a keyboard command, and its payload is bounded', async () => {
  const { quickAskPayload, PANEL_INTENT_MAX_TEXT } = await import('../extension/lib/panel-intent.mjs');
  assert.equal(isPanelIntentCommand('quick-ask'), false);
  const intent = { ...makePanelIntent(PANEL_INTENTS.quickAsk, { now: 1000 }), text: 'x'.repeat(PANEL_INTENT_MAX_TEXT + 10), presetId: ' summarize ' };
  assert.equal(isFreshPanelIntent(intent, { now: 1200 }), true);
  const payload = quickAskPayload(intent);
  assert.equal(payload.text.length, PANEL_INTENT_MAX_TEXT);
  assert.equal(payload.presetId, 'summarize');
});

test('on Firefox the chat shortcut opens the quick-ask popup and clears it again', () => {
  const source = read('extension/background.js');
  const fn = source.slice(source.indexOf('function openQuickAskPopup()'), source.indexOf('function handlePanelCommand('));
  assert.match(fn, /action\.setPopup\(\{ popup: QUICK_ASK_PAGE \}\);\s*const opening = action\.openPopup\(\);/);
  assert.match(fn, /\.finally\(\(\) => action\.setPopup\(\{ popup: '' \}\)\)/);
  assert.match(fn, /browserApi\.sidePanel \|\| !browserApi\.sidebarAction/, 'Chromium keeps the side panel path');
  const page = read('extension/quick-ask.js');
  assert.match(page, /browserApi\?\.sidebarAction\?\.open\?\.\(\)/);
  assert.match(page, /deliver\(\{ text: input\.value, presetId: presets\[digit\]\.id \}\)/);
});

test('a second chat shortcut while the quick-ask popup shows closes it and the sidebar', () => {
  const source = read('extension/background.js');
  const handler = source.slice(source.indexOf('function handlePanelCommand('), source.indexOf('browserApi.commands?.onCommand'));
  assert.ok(handler.indexOf('closeQuickAskAndSidebar()') < handler.indexOf('openQuickAskPopup()'), 'close is checked before reopening');
  const close = source.slice(source.indexOf('function closeQuickAskAndSidebar()'), source.indexOf('function openQuickAskPopup()'));
  assert.match(close, /browserApi\.sidebarAction\?\.close\?\.\(\)/);
  assert.match(close, /port\.postMessage\(\{ type: QUICK_ASK_CLOSE_MESSAGE \}\)/);
  assert.match(read('extension/quick-ask.js'), /runtime\.connect\(\{ name: QUICK_ASK_PORT_NAME \}\)/);
  assert.doesNotMatch(read('extension/quick-ask.css'), /100vw/, 'a viewport width lets Firefox collapse the popup');
});
