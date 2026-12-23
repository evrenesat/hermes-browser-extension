/**
 * Identity and update contract of the signed Firefox build.
 *
 * Firefox polls UPDATE_URL and installs the listed XPI when its version is
 * higher than the installed one. The XPI is signed by Mozilla as an unlisted
 * add-on and hosted on this repository's GitHub Releases.
 */
export const FIREFOX_ADDON_ID = 'hermes-browser-extension@evrenesat.github.io';
export const FIREFOX_MIN_VERSION = '142.0';
export const RELEASE_REPO_URL = 'https://github.com/evrenesat/hermes-browser-extension';
export const UPDATE_MANIFEST_NAME = 'updates.json';
export const UPDATE_URL = `${RELEASE_REPO_URL}/releases/latest/download/${UPDATE_MANIFEST_NAME}`;

/** AMO rejects version parts with more than nine digits or a leading zero. */
const BUILD_NUMBER_PATTERN = /^[1-9]\d{0,8}$/;
const BASE_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;

/** `0.4.0` plus build `12` gives `0.4.0.12`: every release sorts above the one before it. */
export function releaseVersion(baseVersion, buildNumber) {
  if (!BASE_VERSION_PATTERN.test(String(baseVersion))) throw new Error(`Invalid base version: ${baseVersion}`);
  if (!BUILD_NUMBER_PATTERN.test(String(buildNumber))) throw new Error(`Invalid Firefox build number: ${buildNumber}`);
  return `${baseVersion}.${buildNumber}`;
}

export function xpiName(version) {
  return `myhermes-${version}.xpi`;
}

export function xpiUrl(version) {
  return `${RELEASE_REPO_URL}/releases/download/v${version}/${xpiName(version)}`;
}

export function updateManifest({ version, sha256 }) {
  if (!SHA256_PATTERN.test(String(sha256))) throw new Error('The update manifest needs the SHA-256 of the signed XPI.');
  return {
    addons: {
      [FIREFOX_ADDON_ID]: {
        updates: [{
          version,
          update_link: xpiUrl(version),
          update_hash: `sha256:${sha256}`,
          applications: { gecko: { strict_min_version: FIREFOX_MIN_VERSION } },
        }],
      },
    },
  };
}
