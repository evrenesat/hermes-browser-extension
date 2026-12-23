/**
 * Post-release check: follows the same path Firefox does. Reads the public
 * update manifest, downloads the XPI it names and compares the hash.
 *
 * Usage: node scripts/verify-firefox-release.mjs <expected-version>
 */
import { createHash } from 'node:crypto';

import { FIREFOX_ADDON_ID, UPDATE_URL } from './firefox-release.mjs';

const ATTEMPTS = 10;
const RETRY_DELAY_MS = 6000;
const expected = process.argv[2];
if (!expected) throw new Error('Usage: node scripts/verify-firefox-release.mjs <expected-version>');

async function publishedUpdate() {
  const response = await fetch(UPDATE_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`update manifest returned HTTP ${response.status}`);
  const update = (await response.json()).addons?.[FIREFOX_ADDON_ID]?.updates?.[0];
  if (update?.version !== expected) throw new Error(`update manifest offers ${update?.version || 'nothing'}, expected ${expected}`);
  return update;
}

async function verify() {
  const update = await publishedUpdate();
  const response = await fetch(update.update_link);
  if (!response.ok) throw new Error(`XPI returned HTTP ${response.status}`);
  const sha256 = createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex');
  if (update.update_hash !== `sha256:${sha256}`) throw new Error('XPI hash does not match the update manifest');
}

for (let attempt = 1; ; attempt += 1) {
  try {
    await verify();
    console.log(`Release ${expected} is live and its hash matches.`);
    break;
  } catch (error) {
    if (attempt >= ATTEMPTS) throw error;
    console.log(`Attempt ${attempt}: ${error.message}. Retrying.`);
    await new Promise((resolve) => { setTimeout(resolve, RETRY_DELAY_MS); });
  }
}
