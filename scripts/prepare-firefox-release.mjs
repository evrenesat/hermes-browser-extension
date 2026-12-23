/**
 * Turns the XPI that `web-ext sign` downloaded into release assets:
 * artifacts/release/myhermes-<version>.xpi and artifacts/release/updates.json.
 * Prints `version=<version>` for the release workflow.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import { UPDATE_MANIFEST_NAME, updateManifest, xpiName } from './firefox-release.mjs';

const SIGNED_DIR = path.resolve('artifacts/signed');
const RELEASE_DIR = path.resolve('artifacts/release');
const BUILT_MANIFEST = path.resolve('dist/firefox/manifest.json');

const signed = fs.readdirSync(SIGNED_DIR).filter((name) => name.endsWith('.xpi'));
if (signed.length !== 1) throw new Error(`Expected one signed XPI in ${SIGNED_DIR}, found ${signed.length}.`);

const { version } = JSON.parse(fs.readFileSync(BUILT_MANIFEST, 'utf8'));
const xpi = fs.readFileSync(path.join(SIGNED_DIR, signed[0]));
const sha256 = createHash('sha256').update(xpi).digest('hex');

fs.rmSync(RELEASE_DIR, { recursive: true, force: true });
fs.mkdirSync(RELEASE_DIR, { recursive: true });
fs.writeFileSync(path.join(RELEASE_DIR, xpiName(version)), xpi);
fs.writeFileSync(
  path.join(RELEASE_DIR, UPDATE_MANIFEST_NAME),
  `${JSON.stringify(updateManifest({ version, sha256 }), null, 2)}\n`,
);
console.log(`version=${version}`);
