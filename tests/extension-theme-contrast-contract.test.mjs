import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const sidepanelHtml = readFileSync(path.join(root, 'extension', 'sidepanel.html'), 'utf8');
const sidepanelCss = readFileSync(path.join(root, 'extension', 'sidepanel.css'), 'utf8');
const designTokensCss = readFileSync(path.join(root, 'extension', 'lib', 'design-tokens.css'), 'utf8');
const themeCss = readFileSync(path.join(root, 'extension', 'sidepanel-themes.css'), 'utf8');
const contextMenuEditorCss = readFileSync(path.join(root, 'extension', 'context-menu-editor.css'), 'utf8');
const logoPath = path.join(root, 'extension', 'assets', 'img', 'hermes-wing-mark.svg');

test('extension uses the Hermes wing as a theme-colored vector mask', () => {
  assert.equal(existsSync(logoPath), true, 'the Hermes wing SVG should ship with the extension');
  assert.match(sidepanelHtml, /class="brand-mini-mark"/, 'brand header should render the themed vector mark');
  assert.match(sidepanelCss, /mask:\s*url\("assets\/img\/hermes-wing-mark\.svg"\)/, 'brand mark should use the wing vector asset');
  assert.match(sidepanelCss, /background:\s*var\(--hermes-brand-mark/, 'brand mark should resolve through a theme color token');
});

test('Senter, Aurora, and Solstice light modes keep panel text dark while action surfaces stay light', () => {
  for (const [theme, label] of [['senter-space', 'Senter'], ['aurora', 'Aurora'], ['solstice', 'Solstice']]) {
    const selector = `html[data-hermes-theme="${theme}"][data-hermes-mode="light"]`;
    const start = themeCss.indexOf(selector);
    assert.notEqual(start, -1, `${label} light palette should exist`);
    const block = themeCss.slice(start, themeCss.indexOf('}', start));
    assert.match(block, /--hermes-fg:\s*#[0-9a-f]{6}/i, `${label} light mode needs an ink foreground token`);
    assert.match(block, /--hermes-primary-fg:\s*#[0-9a-f]{6}/i, `${label} light mode needs readable action text`);
    assert.match(block, /--hermes-user-fg:\s*#[0-9a-f]{6}/i, `${label} light mode needs readable user-message text`);
  }
});

test('context-menu settings controls use explicit calm token pairs that every theme defines', () => {
  assert.match(contextMenuEditorCss, /\.context-menu-editor-select\s*\{[^}]*background:\s*var\(--calm-bg\);[^}]*color:\s*var\(--calm-text\);/s, 'native select surface and text come from calm tokens');
  assert.match(contextMenuEditorCss, /\.context-menu-editor-select option\s*\{[^}]*background:\s*var\(--calm-bg\);[^}]*color:\s*var\(--calm-text\);/s, 'native option rows need an explicit readable background and foreground');
  assert.match(contextMenuEditorCss, /html\[data-hermes-mode="dark"\] \.context-menu-editor-select\s*\{[^}]*color-scheme:\s*dark;/s, 'dark themes request dark native select chrome');
  assert.match(contextMenuEditorCss, /\.context-menu-editor-add\s*\{[^}]*background:\s*var\(--calm-accent\);[^}]*color:\s*var\(--calm-accent-fg\);/s, 'Add action uses the accent pair');
  assert.match(contextMenuEditorCss, /\.hermes-switch-input:checked \+ \.hermes-switch-track\s*\{[^}]*background:\s*var\(--calm-accent\);/s, 'checked switches use the accent');
  assert.match(contextMenuEditorCss, /\.context-menu-context-chip\[aria-pressed="true"\]\s*\{[^}]*background:\s*var\(--calm-accent-soft\);[^}]*color:\s*var\(--calm-accent\);/s, 'chosen contexts use the soft accent pair');
  assert.doesNotMatch(contextMenuEditorCss, /var\(--hermes-/, 'the editor no longer mixes the legacy token set');
});

test('custom themes derive complete surface tokens without changing fonts or accepting raw CSS', () => {
  assert.match(designTokensCss, /html\[data-hermes-theme\^="custom:"\]\s*\{[^}]*color-scheme:\s*light;/s);
  assert.match(designTokensCss, /html\[data-hermes-theme\^="custom:"\]\[data-hermes-mode="dark"\]\s*\{[^}]*color-scheme:\s*dark;/s);

  const panelSelector = 'html[data-hermes-theme^="custom:"]';
  const panelStart = sidepanelCss.indexOf(panelSelector);
  assert.notEqual(panelStart, -1, 'side panel needs a custom-theme token adapter');
  const panelBlock = sidepanelCss.slice(panelStart, sidepanelCss.indexOf('}', panelStart));
  for (const pair of [
    '--hermes-primary-bg: var(--hermes-primary)',
    '--hermes-primary-fg: var(--hermes-on-primary)',
    '--hermes-control-bg: var(--hermes-input-bg)',
    '--danger: var(--hermes-danger)',
    '--hermes-user-fg: var(--hermes-on-primary)',
  ]) assert.ok(panelBlock.includes(pair), `expected ${pair}`);
  assert.doesNotMatch(panelBlock, /--hermes-font-(?:ui|mono|brand|display)\s*:/);

  assert.doesNotMatch(`${designTokensCss}\n${sidepanelCss}`, /--hermes-custom-(?:css|style|font-url)/i);
});

test('Everforest and Classic dark keep light text on a deep user bubble like the other dark themes', () => {
  const themes = readFileSync(new URL('../extension/sidepanel-themes.css', import.meta.url), 'utf8');
  for (const [theme, bg, fg] of [['everforest', '#4b5f36', '#fdf6e3'], ['classic', '#6b4f00', '#fff8dc']]) {
    const start = themes.indexOf(`html[data-hermes-theme="${theme}"][data-hermes-mode="dark"] {`);
    const block = start < 0 ? '' : themes.slice(start, themes.indexOf('}', start));
    assert.match(block, new RegExp(`--hermes-user-bg: ${bg};`), `${theme} dark user bubble is deep`);
    assert.match(block, new RegExp(`--hermes-user-fg: ${fg};`), `${theme} dark user text is light`);
  }
});
