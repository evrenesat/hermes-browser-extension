import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';

import {
  applyContextMenuConfigMutation,
  cloneDefaultContextMenuConfig as defaultContextMenuConfig,
} from '../extension/lib/context-menu-config.mjs';
import { CONTEXT_MENU_PROMPT_ROWS, createContextMenuEditor } from '../extension/lib/context-menu-editor.mjs';

const ASK = 'hermes-browser-ask-selection';
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function harness({
  translate = (_key, fallback) => fallback,
  mutate = null,
} = {}) {
  const { document, Event } = parseHTML('<!doctype html><html><body><div id="editor"></div></body></html>');
  const mutations = [];
  let config = defaultContextMenuConfig();
  const editor = createContextMenuEditor({
    root: document.getElementById('editor'),
    config,
    translate,
    createId: () => 'custom-action',
    mutate: async (mutation) => {
      mutations.push(mutation);
      if (mutate) return mutate(mutation);
      config = applyContextMenuConfigMutation(config, mutation);
      return config;
    },
  });
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const click = (node) => node.dispatchEvent(new Event('click'));
  const change = (node, value) => {
    if (value !== undefined) node.value = value;
    node.dispatchEvent(new Event('change'));
  };
  const key = (node, init) => {
    const event = new Event('keydown', { bubbles: true, cancelable: true });
    Object.assign(event, init);
    node.dispatchEvent(event);
    return event;
  };
  return { document, Event, editor, mutations, $, $$, click, change, key };
}

test('the list shows one compact row per action with title, contexts and a switch', () => {
  const { $$ } = harness();
  const rows = $$('.context-menu-editor-row');
  assert.equal(rows.length, defaultContextMenuConfig().items.length);
  const first = rows[0];
  assert.equal(first.dataset.itemId, ASK);
  assert.equal(first.querySelector('.context-menu-editor-row-title').textContent, 'Ask Hermes about this selection');
  assert.equal(first.querySelector('.context-menu-editor-row-meta').textContent, 'Selection');
  assert.ok(first.querySelector('.hermes-switch-input[data-field="enabled"]'));
  assert.equal(first.querySelector('[data-field="title"]'), null, 'no form fields in the list');
  const inline = rows.find((row) => row.dataset.itemId === 'hermes-browser-improve-editable');
  assert.match(inline.querySelector('.context-menu-editor-row-meta').textContent, /^Improve inline · Editable field$/);
});

test('opening a row shows one full-width form with a large prompt box and context chips', () => {
  const { $, $$, click } = harness();
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  const detail = $('.context-menu-editor-detail');
  assert.equal(detail.dataset.itemId, ASK);
  assert.equal($$('.context-menu-editor-row').length, 0, 'the list is replaced, not stacked');
  assert.equal($('[data-field="title"]').value, 'Ask Hermes about this selection');
  assert.equal($('[data-field="prompt"]').rows, CONTEXT_MENU_PROMPT_ROWS);
  assert.equal($('.context-menu-editor-counter').textContent, `${$('[data-field="prompt"]').value.length} / 2000`);
  const chips = $$('.context-menu-context-chip');
  assert.equal(chips.length, 7);
  assert.deepEqual(chips.filter((chip) => chip.getAttribute('aria-pressed') === 'true').map((chip) => chip.dataset.context), ['selection']);
  click($('.context-menu-editor-back'));
  assert.ok($('.context-menu-editor-list'), 'back returns to the list');
});

test('fields save targeted mutations, never whole-settings snapshots', async () => {
  const { $, click, change, mutations } = harness();
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  change($('[data-field="title"]'), 'Ask quickly');
  await settle();
  change($('[data-field="prompt"]'), 'Explain this briefly:');
  await settle();
  click($('.context-menu-context-chip[data-context="page"]'));
  await settle();
  assert.deepEqual(mutations, [
    { type: 'update', id: ASK, patch: { title: 'Ask quickly', titleKey: '' } },
    { type: 'update', id: ASK, patch: { action: { type: 'prompt', prompt: 'Explain this briefly:' } } },
    { type: 'update', id: ASK, patch: { contexts: ['selection', 'page'] } },
  ]);
  assert.equal($('.context-menu-editor-detail').dataset.itemId, ASK, 'stays on the open action after saving');
  assert.equal($('.context-menu-context-chip[data-context="page"]').getAttribute('aria-pressed'), 'true');
});

test('empty title or prompt and an empty context set are refused with a visible error', async () => {
  const { $, click, change, mutations } = harness();
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  change($('[data-field="prompt"]'), '   ');
  await settle();
  assert.equal($('.context-menu-editor-error').hidden, false);
  assert.match($('.context-menu-editor-error').textContent, /Prompt is required/);
  click($('.context-menu-context-chip[data-context="selection"]'));
  await settle();
  assert.match($('.context-menu-editor-error').textContent, /Choose at least one context/);
  assert.equal(mutations.length, 0);
});

test('inline actions only allow the editable context', () => {
  const { $, $$, click } = harness();
  click($('[data-item-id="hermes-browser-improve-editable"] .context-menu-editor-row-open'));
  const enabled = $$('.context-menu-context-chip').filter((chip) => !chip.disabled).map((chip) => chip.dataset.context);
  assert.deepEqual(enabled, ['editable']);
  assert.equal($('.context-menu-editor-prompt-field').hidden, true);
});

test('row switches and Alt+arrow keys save without opening the action', async () => {
  const { $, change, key, mutations } = harness();
  change($(`[data-item-id="${ASK}"] .hermes-switch-input`), undefined);
  await settle();
  const second = $('[data-item-id="hermes-browser-summarize-selection"] .context-menu-editor-row-open');
  key(second, { key: 'ArrowUp', altKey: true });
  await settle();
  const first = $(".context-menu-editor-row .context-menu-editor-row-open");
  const ignored = key(first, { key: 'ArrowUp', altKey: true });
  await settle();
  assert.equal(ignored.defaultPrevented, true);
  assert.deepEqual(mutations, [
    { type: 'update', id: ASK, patch: { enabled: true } },
    { type: 'move', id: 'hermes-browser-summarize-selection', offset: -1 },
  ]);
  assert.equal($('.context-menu-editor-row').dataset.itemId, 'hermes-browser-summarize-selection');
});

test('move buttons emit the controller offset contract', async () => {
  const { $, click, mutations } = harness();
  const row = $(`[data-item-id="${ASK}"]`);
  const [up, down] = row.querySelectorAll('.context-menu-icon-button');
  assert.equal(up.disabled, true, 'the first row cannot move up');
  click(down);
  await settle();
  assert.deepEqual(mutations, [{ type: 'move', id: ASK, offset: 1 }]);
});

test('delete needs a second click and then returns to the list', async () => {
  const { $, click, mutations, editor } = harness();
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  click($('.context-menu-editor-delete'));
  assert.equal(mutations.length, 0);
  assert.match($('.context-menu-editor-delete').textContent, /Click again to delete/);
  click($('.context-menu-editor-delete'));
  await settle();
  assert.deepEqual(mutations, [{ type: 'remove', id: ASK }]);
  assert.ok($('.context-menu-editor-list'));
  assert.equal($(`[data-item-id="${ASK}"]`), null);
  editor.destroy();
});

test('Add action creates the item and opens it', async () => {
  const { $, click, mutations } = harness();
  click($('.context-menu-editor-add'));
  await settle();
  assert.equal(mutations[0].type, 'add');
  assert.equal(mutations[0].item.id, 'custom-action');
  assert.equal($('.context-menu-editor-detail').dataset.itemId, 'custom-action');
  assert.equal($('[data-field="title"]').value, 'New action');
});

test('a failed save shows the reason and clears when the user tries again', async () => {
  let fail = true;
  const { $, click, change } = harness({
    mutate: async () => {
      if (fail) throw new Error('Browser menu permission was revoked.');
      return defaultContextMenuConfig();
    },
  });
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  change($('[data-field="title"]'), 'Rejected');
  await settle();
  assert.equal($('.context-menu-editor-status.error').hidden, false);
  assert.match($('.context-menu-editor-status').textContent, /permission was revoked/);
  fail = false;
  change($('[data-field="title"]'), 'Accepted');
  await settle();
  assert.equal($('.context-menu-editor-status.error'), null);
  click($('.context-menu-editor-back'));
  assert.equal($('.context-menu-editor-status').hidden, true, 'navigation clears the banner');
});

test('external config sync keeps the open action and refreshes its fields', () => {
  const { $, click, editor } = harness();
  click($(`[data-item-id="${ASK}"] .context-menu-editor-row-open`));
  const next = applyContextMenuConfigMutation(defaultContextMenuConfig(), { type: 'update', id: ASK, patch: { title: 'Changed elsewhere', titleKey: '' } });
  editor.setConfig(next);
  assert.equal($('[data-field="title"]').value, 'Changed elsewhere');
  editor.setConfig(applyContextMenuConfigMutation(next, { type: 'remove', id: ASK }));
  assert.ok($('.context-menu-editor-list'), 'a removed open action falls back to the list');
});

test('application-owned copy follows the locale', () => {
  const { $, editor } = harness();
  editor.setTranslator((key, fallback) => (key === 'ui.ask.hermes.about.this.selection' ? 'Hermes fragen' : key === 'ui.context.menu.editor.add' ? 'Aktion hinzufügen' : fallback));
  assert.equal($(`[data-item-id="${ASK}"] .context-menu-editor-row-title`).textContent, 'Hermes fragen');
  assert.equal($('.context-menu-editor-add').textContent, 'Aktion hinzufügen');
});
