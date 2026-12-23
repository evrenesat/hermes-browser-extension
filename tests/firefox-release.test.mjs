import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { browserManagesUpdates } from '../extension/lib/update-flow.mjs';
import { FIREFOX_ADDON_ID, UPDATE_URL, releaseVersion, updateManifest, xpiUrl } from '../scripts/firefox-release.mjs';

const SHA256 = 'a'.repeat(64);
const workflow = readFileSync(new URL('../.github/workflows/release-firefox.yml', import.meta.url), 'utf8');

test('a release version appends the build number and rejects values AMO would refuse', () => {
  assert.equal(releaseVersion('0.4.0', '12'), '0.4.0.12');
  for (const bad of ['', '0', '012', '1.2', 'abc', '1234567890']) assert.throws(() => releaseVersion('0.4.0', bad));
  assert.throws(() => releaseVersion('0.4', '1'));
});

test('the update manifest names the fork add-on, the versioned XPI and its hash', () => {
  const [update] = updateManifest({ version: '0.4.0.12', sha256: SHA256 }).addons[FIREFOX_ADDON_ID].updates;
  assert.equal(update.version, '0.4.0.12');
  assert.equal(update.update_link, xpiUrl('0.4.0.12'));
  assert.equal(update.update_hash, `sha256:${SHA256}`);
  assert.throws(() => updateManifest({ version: '0.4.0.12', sha256: '' }));
});

test('only a build with an update_url leaves updating to the browser', () => {
  assert.equal(browserManagesUpdates({ browser_specific_settings: { gecko: { update_url: UPDATE_URL } } }), true);
  assert.equal(browserManagesUpdates({ browser_specific_settings: { gecko: {} } }), false);
  assert.equal(browserManagesUpdates(null), false);
});

test('signing secrets are only used by the release workflow, which never runs for pull requests', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(ci, /secrets\./);
  assert.doesNotMatch(workflow, /pull_request/);
  assert.match(workflow, /WEB_EXT_API_SECRET: \$\{\{ secrets\.AMO_API_SECRET \}\}/);
});
