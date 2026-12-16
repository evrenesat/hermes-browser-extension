import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  presetActionsFromConfig,
  presetIndexForDigit,
  presetIndexForKey,
  presetRunPlan,
} from '../extension/lib/action-presets.mjs';
import { DEFAULT_CONTEXT_MENU_CONFIG } from '../extension/lib/context-menu-config.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

const item = (id, contexts, extra = {}) => ({
  id, title: id, enabled: true, contexts, action: { type: 'prompt', prompt: `do ${id}` }, ...extra,
});

test('presets are the enabled prompt actions shown on the page or a selection, in config order', () => {
  const presets = presetActionsFromConfig({
    items: [
      item('page', ['page']),
      item('sel', ['selection', 'link']),
      item('off', ['page'], { enabled: false }),
      item('editable', ['editable']),
      { id: 'inline', title: 'x', enabled: true, contexts: ['selection'], action: { type: 'inline', actionId: 'improve' } },
      { id: 'open', title: 'x', enabled: true, contexts: ['page'], action: { type: 'open' } },
      item('empty', ['page'], { action: { type: 'prompt', prompt: '  ' } }),
    ],
  });
  assert.deepEqual(presets.map((preset) => preset.id), ['page', 'sel']);
  assert.deepEqual(presets[1].contexts, ['selection'], 'only the panel-relevant contexts are kept');
});

test('the default actions include one that runs on the whole page', () => {
  const presets = presetActionsFromConfig(DEFAULT_CONTEXT_MENU_CONFIG);
  assert.ok(presets.some((preset) => preset.contexts.includes('page')), 'a page action exists without any setup');
});

test('a selection action uses the selection when text is selected', () => {
  const [preset] = presetActionsFromConfig({ items: [item('both', ['page', 'selection'])] });
  assert.deepEqual(presetRunPlan(preset, { selection: 'picked words' }), {
    ok: true, trigger: 'selection', selection: 'picked words', prompt: 'do both', usedComposerText: false,
  });
  assert.equal(presetRunPlan(preset, { selection: '   ' }).trigger, 'page');
});

test('a selection-only action without a selection asks for one', () => {
  const [preset] = presetActionsFromConfig({ items: [item('sel', ['selection'])] });
  assert.deepEqual(presetRunPlan(preset, {}), { ok: false, reason: 'needs-selection' });
  assert.deepEqual(presetRunPlan(null), { ok: false, reason: 'unknown-action' });
});

test('typed composer text rides along as extra instructions', () => {
  const [preset] = presetActionsFromConfig({ items: [item('page', ['page'])] });
  const plan = presetRunPlan(preset, { composerText: '  in German  ' });
  assert.equal(plan.prompt, 'do page\n\nin German');
  assert.equal(plan.usedComposerText, true);
});

test('arrow, Home and End keys move with wrap-around; digits pick 1 to 9', () => {
  assert.equal(presetIndexForKey('ArrowRight', 2, 3), 0);
  assert.equal(presetIndexForKey('ArrowLeft', 0, 3), 2);
  assert.equal(presetIndexForKey('Home', 2, 3), 0);
  assert.equal(presetIndexForKey('End', 0, 3), 2);
  assert.equal(presetIndexForKey('a', 0, 3), null);
  assert.equal(presetIndexForKey('ArrowRight', 0, 0), null);
  assert.equal(presetIndexForDigit('1', 3), 0);
  assert.equal(presetIndexForDigit('3', 3), 2);
  assert.equal(presetIndexForDigit('4', 3), null);
  assert.equal(presetIndexForDigit('0', 3), null);
});

test('Tab from the composer opens the strip only when no suggestion menu is open', () => {
  const source = read('extension/sidepanel.js');
  const listener = source.slice(source.indexOf("els.input.addEventListener('keydown'"), source.indexOf("els.input.addEventListener('paste'"));
  const tabBranch = listener.indexOf('shouldOpenActionPresetsFromComposer(event)');
  assert.ok(tabBranch > listener.indexOf('replaceActiveSkillToken'), 'skill completion keeps Tab first');
  assert.match(source, /function shouldOpenActionPresetsFromComposer\(event\) \{[\s\S]*?els\.skillMenu\.hidden[\s\S]*?quickMoreMenu/);
});

test('the strip replaces the fixed first-prompt chips', () => {
  const html = read('extension/sidepanel.html');
  assert.match(html, /<div id="actionPresets" class="action-presets" role="toolbar"/);
  assert.doesNotMatch(html, /first-prompt-chip/);
  assert.doesNotMatch(read('extension/sidepanel.js'), /firstPromptChip/);
});

test('panel presets run through the right-click request path in the current chat', () => {
  const source = read('extension/sidepanel.js');
  const fn = source.slice(source.indexOf('async function runActionPreset('), source.indexOf('function shouldOpenActionPresetsFromComposer'));
  assert.match(fn, /normalizeContextMenuRequest\(/);
  assert.match(fn, /executeContextMenuRequest\(request, 'current'\)/);
});
