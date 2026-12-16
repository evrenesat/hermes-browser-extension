// The keyboard Actions strip above the composer.
//
// It offers the right-click prompt actions that make sense from the panel:
// enabled, prompt-type, and shown on the page or on a selection. Running one
// targets the current tab: its selection when the action takes selections and
// text is selected, otherwise the whole page.

import { CONTEXT_MENU_ACTION_TYPES } from './context-menu-config.mjs';

export const ACTION_PRESET_CONTEXTS = Object.freeze(['page', 'selection']);
// Digits 1-9 run the matching preset while the strip has focus.
export const ACTION_PRESET_MAX_DIGIT = 9;

export function presetActionsFromConfig(config) {
  const items = Array.isArray(config?.items) ? config.items : [];
  return items
    .filter((item) => item && item.enabled !== false)
    .filter((item) => item.action?.type === CONTEXT_MENU_ACTION_TYPES.PROMPT && String(item.action.prompt || '').trim())
    .filter((item) => Array.isArray(item.contexts) && item.contexts.some((context) => ACTION_PRESET_CONTEXTS.includes(context)))
    .map((item) => ({
      id: String(item.id),
      title: String(item.title || ''),
      titleKey: String(item.titleKey || ''),
      prompt: String(item.action.prompt).trim(),
      contexts: item.contexts.filter((context) => ACTION_PRESET_CONTEXTS.includes(context)),
    }));
}

/**
 * Decide how a preset runs. `selection` is the current tab's selected text;
 * `composerText` is whatever the user already typed, sent as extra
 * instructions after the preset prompt.
 */
export function presetRunPlan(preset, { selection = '', composerText = '' } = {}) {
  if (!preset) return { ok: false, reason: 'unknown-action' };
  const hasSelection = Boolean(String(selection || '').trim());
  const allowsSelection = preset.contexts.includes('selection');
  const allowsPage = preset.contexts.includes('page');
  let trigger = '';
  if (hasSelection && allowsSelection) trigger = 'selection';
  else if (allowsPage) trigger = 'page';
  else return { ok: false, reason: 'needs-selection' };
  const extra = String(composerText || '').trim();
  return {
    ok: true,
    trigger,
    selection: trigger === 'selection' ? String(selection) : '',
    prompt: extra ? `${preset.prompt}\n\n${extra}` : preset.prompt,
    usedComposerText: Boolean(extra),
  };
}

/** Next roving index for an arrow, Home or End key; null for other keys. */
export function presetIndexForKey(key, index, count) {
  if (!count) return null;
  if (key === 'ArrowRight' || key === 'ArrowDown') return (index + 1) % count;
  if (key === 'ArrowLeft' || key === 'ArrowUp') return (index - 1 + count) % count;
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** Zero-based preset index for a digit key, or null. */
export function presetIndexForDigit(key, count) {
  if (!/^[1-9]$/.test(String(key))) return null;
  const index = Number(key) - 1;
  return index < Math.min(count, ACTION_PRESET_MAX_DIGIT) ? index : null;
}
