import {
  CONTEXT_MENU_ACTION_TYPES,
  CONTEXT_MENU_CONTEXTS,
  CONTEXT_MENU_MAX_PROMPT_LENGTH,
  CONTEXT_MENU_MAX_TITLE_LENGTH,
  cloneDefaultContextMenuConfig as defaultContextMenuConfig,
  normalizeContextMenuConfig,
} from './context-menu-config.mjs';

// Settings > Actions & prompts. A compact list of actions; opening one shows a
// single full-width form for it. Every field saves on change through `mutate`,
// the same contract the background controller applies to the browser menu.

const CONTEXT_LABELS = Object.freeze({
  page: ['ui.context.menu.editor.context.page', 'Page'],
  selection: ['ui.context.menu.editor.context.selection', 'Selection'],
  editable: ['ui.context.menu.editor.context.editable', 'Editable field'],
  link: ['ui.context.menu.editor.context.link', 'Link'],
  image: ['ui.context.menu.editor.context.image', 'Image'],
  video: ['ui.context.menu.editor.context.video', 'Video'],
  audio: ['ui.context.menu.editor.context.audio', 'Audio'],
});

const ACTION_LABELS = Object.freeze({
  [CONTEXT_MENU_ACTION_TYPES.PROMPT]: ['ui.context.menu.editor.action.prompt', 'Prompt Hermes'],
  [CONTEXT_MENU_ACTION_TYPES.INLINE]: ['ui.context.menu.editor.action.inline', 'Improve inline'],
  [CONTEXT_MENU_ACTION_TYPES.OPEN]: ['ui.context.menu.editor.action.open', 'Open Hermes'],
});

// A second Delete click within this window confirms the removal.
export const CONTEXT_MENU_DELETE_CONFIRM_MS = 4000;
export const CONTEXT_MENU_PROMPT_ROWS = 10;

function defaultCreateId() {
  const suffix = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `custom-${suffix}`.toLowerCase().replace(/[^a-z0-9._-]/g, '-').slice(0, 64);
}

export function createContextMenuEditor({
  root,
  config,
  mutate,
  translate = (_key, fallback) => fallback,
  createId = defaultCreateId,
} = {}) {
  if (!root?.ownerDocument) throw new TypeError('Context-menu editor requires a root element.');
  if (typeof mutate !== 'function') throw new TypeError('Context-menu editor requires a mutation handler.');
  const documentRef = root.ownerDocument;
  let currentConfig = normalizeContextMenuConfig(config);
  let t = translate;
  let busy = false;
  let statusMessage = '';
  let statusKind = 'ok';
  let openItemId = null;
  let pendingFocusKey = '';
  let deleteArmedId = '';
  let deleteArmedTimer = null;

  function text(key, fallback) {
    const translated = t(key, fallback);
    return typeof translated === 'string' && translated !== key ? translated : fallback;
  }

  function element(tag, className = '', content = '') {
    const node = documentRef.createElement(tag);
    if (className) node.className = className;
    if (content !== '') node.textContent = content;
    return node;
  }

  function button(className, label, content = label) {
    const node = element('button', className, content);
    node.type = 'button';
    node.setAttribute('aria-label', label);
    node.title = label;
    return node;
  }

  function arrowIcon(direction) {
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = documentRef.createElementNS(svgNs, 'svg');
    for (const [name, value] of Object.entries({ viewBox: '0 0 24 24', width: '14', height: '14', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) {
      svg.setAttribute(name, value);
    }
    const path = documentRef.createElementNS(svgNs, 'path');
    path.setAttribute('d', direction === 'up' ? 'm18 15-6-6-6 6' : 'm6 9 6 6 6-6');
    svg.append(path);
    return svg;
  }

  function focusKey(node, key) {
    node.dataset.focusKey = key;
    return node;
  }

  function itemById(id) {
    return currentConfig.items.find((item) => item.id === id) || null;
  }

  function displayTitle(item) {
    return item.titleKey ? text(item.titleKey, item.title) : item.title;
  }

  function contextSummary(item) {
    const contexts = item.contexts.map((name) => text(...CONTEXT_LABELS[name])).join(', ');
    if (item.action.type === CONTEXT_MENU_ACTION_TYPES.PROMPT) return contexts;
    return `${text(...ACTION_LABELS[item.action.type])} · ${contexts}`;
  }

  function setStatus(message, kind) {
    statusMessage = message;
    statusKind = kind;
  }

  function clearStatus() {
    if (!statusMessage) return;
    setStatus('', 'ok');
    const status = root.querySelector('.context-menu-editor-status');
    if (!status) return;
    status.textContent = '';
    status.className = 'context-menu-editor-status ok';
    status.hidden = true;
  }

  function disarmDelete() {
    if (deleteArmedTimer) clearTimeout(deleteArmedTimer);
    deleteArmedTimer = null;
    deleteArmedId = '';
  }

  async function perform(mutation, { focus = '' } = {}) {
    if (busy) return;
    clearStatus();
    busy = true;
    root.setAttribute('aria-busy', 'true');
    try {
      const response = await mutate(mutation);
      const next = response?.config || response;
      if (next) currentConfig = normalizeContextMenuConfig(next);
      if (openItemId && !itemById(openItemId)) openItemId = null;
      setStatus(text('ui.context.menu.editor.saved', 'Right-click actions saved.'), 'ok');
    } catch (error) {
      setStatus(error?.message || text('ui.context.menu.editor.error.save', 'Right-click actions could not be saved.'), 'error');
    } finally {
      busy = false;
      root.setAttribute('aria-busy', 'false');
    }
    if (focus) pendingFocusKey = focus;
    render();
  }

  function showError(errorNode, message) {
    errorNode.textContent = message;
    errorNode.hidden = false;
  }

  function renderField(labelText, control, hint = null) {
    const label = element('label', 'context-menu-editor-field');
    label.append(element('span', 'context-menu-editor-field-label', labelText), control);
    if (hint) label.append(hint);
    return label;
  }

  function renderSwitch(item, label) {
    const wrap = element('label', 'context-menu-enabled-control hermes-switch');
    const input = element('input', 'hermes-switch-input');
    input.type = 'checkbox';
    input.checked = item.enabled;
    input.dataset.field = 'enabled';
    input.setAttribute('aria-label', `${text('ui.context.menu.editor.enabled', 'Enabled')}: ${label}`);
    focusKey(input, `enabled:${item.id}`);
    const track = element('span', 'hermes-switch-track');
    track.setAttribute('aria-hidden', 'true');
    wrap.append(input, track);
    input.addEventListener('change', () => perform(
      { type: 'update', id: item.id, patch: { enabled: input.checked } },
      { focus: `enabled:${item.id}` },
    ));
    return wrap;
  }

  function openItem(id, focus = `title:${id}`) {
    clearStatus();
    disarmDelete();
    openItemId = id;
    pendingFocusKey = focus;
    render();
  }

  function closeItem() {
    const id = openItemId;
    clearStatus();
    disarmDelete();
    openItemId = null;
    pendingFocusKey = id ? `open:${id}` : '';
    render();
  }

  function renderRow(item, index) {
    const row = element('div', 'context-menu-editor-row');
    row.dataset.itemId = item.id;
    row.classList.toggle('disabled', !item.enabled);
    const label = displayTitle(item);
    const open = focusKey(button('context-menu-editor-row-open', `${text('ui.context.menu.editor.expand', 'Edit action')}: ${label}`, ''), `open:${item.id}`);
    open.append(
      element('span', 'context-menu-editor-row-title', label),
      element('span', 'context-menu-editor-row-meta', contextSummary(item)),
    );
    open.addEventListener('click', () => openItem(item.id));
    open.addEventListener('keydown', (event) => {
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        event.preventDefault();
        const offset = event.key === 'ArrowUp' ? -1 : 1;
        const target = index + offset;
        if (target < 0 || target >= currentConfig.items.length) return;
        perform({ type: 'move', id: item.id, offset }, { focus: `open:${item.id}` });
      }
    });

    const order = element('div', 'context-menu-editor-row-order');
    const up = focusKey(button('context-menu-icon-button', text('ui.context.menu.editor.move.up', 'Move up'), ''), `up:${item.id}`);
    const down = focusKey(button('context-menu-icon-button', text('ui.context.menu.editor.move.down', 'Move down'), ''), `down:${item.id}`);
    up.append(arrowIcon('up'));
    down.append(arrowIcon('down'));
    up.disabled = index === 0;
    down.disabled = index === currentConfig.items.length - 1;
    up.addEventListener('click', () => perform({ type: 'move', id: item.id, offset: -1 }, { focus: `up:${item.id}` }));
    down.addEventListener('click', () => perform({ type: 'move', id: item.id, offset: 1 }, { focus: `down:${item.id}` }));
    order.append(up, down);

    row.append(open, order, renderSwitch(item, label));
    return row;
  }

  function renderListView() {
    const view = element('div', 'context-menu-editor-list-view');
    const head = element('div', 'context-menu-editor-list-head');
    head.append(element('p', 'context-menu-editor-hint', text('ui.context.menu.editor.list.hint', 'Enter opens an action. Alt+Up and Alt+Down reorder.')));
    const add = focusKey(button('context-menu-editor-add button-secondary', text('ui.context.menu.editor.add', 'Add action')), 'add');
    add.addEventListener('click', () => {
      const id = createId();
      openItemId = id;
      perform({
        type: 'add',
        item: {
          id,
          title: text('ui.context.menu.editor.new.action', 'New action'),
          titleKey: '',
          enabled: true,
          contexts: ['selection'],
          action: { type: 'prompt', prompt: text('ui.context.menu.editor.new.prompt', 'Ask Hermes about this selection.') },
        },
      }, { focus: `title:${id}` });
    });
    head.append(add);

    const list = element('div', 'context-menu-editor-list');
    list.setAttribute('role', 'list');
    currentConfig.items.forEach((item, index) => {
      const row = renderRow(item, index);
      row.setAttribute('role', 'listitem');
      list.append(row);
    });
    const empty = element('div', 'context-menu-editor-empty', text('ui.context.menu.editor.empty', 'No right-click actions are enabled. Add one or restore the defaults.'));
    empty.hidden = currentConfig.items.length > 0;

    const footer = element('div', 'context-menu-editor-footer');
    const restore = focusKey(button('context-menu-editor-restore button-ghost', text('ui.context.menu.editor.restore', 'Restore defaults')), 'restore');
    restore.addEventListener('click', () => perform({ type: 'restore' }, { focus: 'restore' }));
    footer.append(restore);
    view.append(head, list, empty, footer);
    return view;
  }

  function renderContextChips(item, error) {
    const fieldset = element('fieldset', 'context-menu-context-fieldset');
    fieldset.append(element('legend', 'context-menu-editor-field-label', text('ui.context.menu.editor.contexts', 'Show on')));
    const chips = element('div', 'context-menu-context-chips');
    for (const contextName of CONTEXT_MENU_CONTEXTS) {
      const chip = focusKey(button('context-menu-context-chip', text(...CONTEXT_LABELS[contextName])), `context:${item.id}:${contextName}`);
      chip.dataset.context = contextName;
      const pressed = item.contexts.includes(contextName);
      chip.setAttribute('aria-pressed', String(pressed));
      chip.disabled = item.action.type === CONTEXT_MENU_ACTION_TYPES.INLINE && contextName !== 'editable';
      chip.addEventListener('click', () => {
        clearStatus();
        const next = pressed ? item.contexts.filter((name) => name !== contextName) : [...item.contexts, contextName];
        if (!next.length) {
          showError(error, text('ui.context.menu.editor.error.context', 'Choose at least one context.'));
          return;
        }
        perform({ type: 'update', id: item.id, patch: { contexts: next } }, { focus: `context:${item.id}:${contextName}` });
      });
      chips.append(chip);
    }
    fieldset.append(chips);
    return fieldset;
  }

  function renderDetailView(item) {
    const view = element('div', 'context-menu-editor-detail');
    view.dataset.itemId = item.id;
    const label = displayTitle(item);

    const bar = element('div', 'context-menu-editor-detail-bar');
    const back = focusKey(button('context-menu-editor-back', text('ui.context.menu.editor.back', 'All actions'), `← ${text('ui.context.menu.editor.back', 'All actions')}`), 'back');
    back.addEventListener('click', closeItem);
    bar.append(back, renderSwitch(item, label));

    const error = element('p', 'context-menu-editor-error');
    error.hidden = true;
    error.setAttribute('role', 'alert');

    const titleInput = focusKey(element('input', 'context-menu-editor-input'), `title:${item.id}`);
    titleInput.type = 'text';
    titleInput.maxLength = CONTEXT_MENU_MAX_TITLE_LENGTH;
    titleInput.value = label;
    titleInput.dataset.field = 'title';
    titleInput.addEventListener('change', () => {
      clearStatus();
      const title = titleInput.value.trim();
      if (!title) {
        showError(error, text('ui.context.menu.editor.error.title', 'Title is required.'));
        return;
      }
      perform({ type: 'update', id: item.id, patch: { title, titleKey: '' } });
    });

    const actionSelect = focusKey(element('select', 'context-menu-editor-select'), `action:${item.id}`);
    actionSelect.dataset.field = 'action';
    for (const actionType of Object.values(CONTEXT_MENU_ACTION_TYPES)) {
      const option = element('option', '', text(...ACTION_LABELS[actionType]));
      option.value = actionType;
      option.selected = actionType === item.action.type;
      actionSelect.append(option);
    }
    actionSelect.addEventListener('change', () => {
      const actionType = actionSelect.value;
      const patch = actionType === CONTEXT_MENU_ACTION_TYPES.PROMPT
        ? { action: { type: actionType, prompt: item.action.prompt || 'Ask Hermes about this context.' } }
        : actionType === CONTEXT_MENU_ACTION_TYPES.INLINE
          ? { action: { type: actionType, actionId: 'improve' }, contexts: ['editable'] }
          : { action: { type: actionType } };
      perform({ type: 'update', id: item.id, patch }, { focus: `action:${item.id}` });
    });

    const promptInput = focusKey(element('textarea', 'context-menu-editor-textarea'), `prompt:${item.id}`);
    promptInput.rows = CONTEXT_MENU_PROMPT_ROWS;
    promptInput.maxLength = CONTEXT_MENU_MAX_PROMPT_LENGTH;
    promptInput.value = item.action.type === CONTEXT_MENU_ACTION_TYPES.PROMPT ? item.action.prompt : '';
    promptInput.dataset.field = 'prompt';
    const counter = element('small', 'context-menu-editor-counter');
    const updateCounter = () => { counter.textContent = `${promptInput.value.length} / ${CONTEXT_MENU_MAX_PROMPT_LENGTH}`; };
    updateCounter();
    promptInput.addEventListener('input', updateCounter);
    promptInput.addEventListener('change', () => {
      clearStatus();
      const prompt = promptInput.value.trim();
      if (!prompt) {
        showError(error, text('ui.context.menu.editor.error.prompt', 'Prompt is required.'));
        return;
      }
      perform({ type: 'update', id: item.id, patch: { action: { type: 'prompt', prompt } } });
    });
    const promptField = renderField(text('ui.context.menu.editor.prompt', 'Prompt'), promptInput, counter);
    promptField.classList.add('context-menu-editor-prompt-field');
    promptField.hidden = item.action.type !== CONTEXT_MENU_ACTION_TYPES.PROMPT;

    const remove = focusKey(button(
      'context-menu-editor-delete button-ghost',
      deleteArmedId === item.id
        ? text('ui.context.menu.editor.remove.confirm', 'Click again to delete')
        : text('ui.context.menu.editor.remove', 'Remove action'),
    ), `delete:${item.id}`);
    remove.classList.toggle('armed', deleteArmedId === item.id);
    remove.addEventListener('click', () => {
      if (deleteArmedId === item.id) {
        disarmDelete();
        openItemId = null;
        perform({ type: 'remove', id: item.id }, { focus: 'add' });
        return;
      }
      disarmDelete();
      deleteArmedId = item.id;
      deleteArmedTimer = setTimeout(() => {
        disarmDelete();
        render();
      }, CONTEXT_MENU_DELETE_CONFIRM_MS);
      pendingFocusKey = `delete:${item.id}`;
      render();
    });

    view.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.target?.tagName === 'SELECT') return;
      event.preventDefault();
      event.stopPropagation();
      closeItem();
    });

    view.append(
      bar,
      renderField(text('ui.context.menu.editor.title', 'Title'), titleInput),
      renderField(text('ui.context.menu.editor.action', 'Action'), actionSelect),
      promptField,
      renderContextChips(item, error),
      error,
      remove,
    );
    return view;
  }

  function currentFocusKey() {
    const active = documentRef.activeElement;
    return active && root.contains(active) ? active.dataset?.focusKey || '' : '';
  }

  function restoreFocus(key) {
    if (!key) return;
    const target = [...root.querySelectorAll('[data-focus-key]')].find((node) => node.dataset.focusKey === key);
    target?.focus?.();
  }

  function render() {
    const focus = pendingFocusKey || currentFocusKey();
    pendingFocusKey = '';
    root.replaceChildren();
    root.classList.add('context-menu-editor');
    const status = element('p', `context-menu-editor-status ${statusKind}`, statusMessage);
    status.hidden = !statusMessage;
    status.setAttribute('role', 'status');
    const item = openItemId ? itemById(openItemId) : null;
    if (openItemId && !item) openItemId = null;
    root.append(status, item ? renderDetailView(item) : renderListView());
    restoreFocus(focus);
  }

  function setConfig(nextConfig) {
    currentConfig = normalizeContextMenuConfig(nextConfig);
    clearStatus();
    render();
  }

  function setTranslator(nextTranslate) {
    if (typeof nextTranslate === 'function') t = nextTranslate;
    clearStatus();
    render();
  }

  render();
  return {
    setConfig,
    setTranslator,
    openItem: (id) => openItem(id),
    closeItem,
    getConfig: () => normalizeContextMenuConfig(currentConfig),
    destroy: () => {
      disarmDelete();
      root.replaceChildren();
    },
  };
}

export { defaultContextMenuConfig };
