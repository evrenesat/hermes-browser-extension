// The product is MyHermes. The gateway plugin keeps its upstream name, because
// that is what `hermes plugins` lists.

import assert from 'node:assert/strict';
import test from 'node:test';

import english from '../extension/lib/locales/en.mjs';
import { SUPPORTED_LOCALES, loadLocaleMessages } from '../extension/lib/i18n-registry.mjs';

const PLUGIN_NAME_KEY = 'capability.feature.browserCompanionPlugin';
const STORE_DESCRIPTION_KEY = 'manifest.extension_description';
const UPSTREAM_NAME_KEYS = new Set([PLUGIN_NAME_KEY, STORE_DESCRIPTION_KEY]);

test('every locale names the extension MyHermes', async () => {
  for (const locale of SUPPORTED_LOCALES) {
    const messages = await loadLocaleMessages(locale.id);
    assert.equal(messages['manifest.extension_name'], 'MyHermes', locale.id);
    assert.equal(messages['manifest.extension_short_name'], 'MyHermes', locale.id);
    assert.match(messages[STORE_DESCRIPTION_KEY], /Hermes Browser Extension/, `${locale.id} says what MyHermes is based on`);
    const upstream = Object.entries(messages)
      .filter(([key, message]) => !UPSTREAM_NAME_KEYS.has(key) && /Hermes Browser/.test(JSON.stringify(message)))
      .map(([key]) => key);
    assert.deepEqual(upstream, [], locale.id);
  }
});

test('English copy never calls the extension just "Browser" when it is the one acting', () => {
  const acting = Object.entries(english)
    .filter(([, message]) => typeof message === 'string'
      && /(?:^|[.;:]\s+|, so |, but |, and )Browser (?:could|cannot|can|will|released|probes)\b/.test(message))
    .map(([key]) => key);
  assert.deepEqual(acting, []);
});
