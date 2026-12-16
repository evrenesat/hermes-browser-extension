import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { VOICE_TRACE_MAX_ENTRIES, createVoiceTrace } from '../extension/lib/voice-trace.mjs';
import { VOICE_CAPTURE_GUM_TIMEOUT_MS, withVoiceTimeout } from '../extension/lib/voice-capture.mjs';
import { buildSupportDiagnostics } from '../extension/lib/support-diagnostics.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('voice trace keeps the newest entries up to its cap', () => {
  let clock = 0;
  const trace = createVoiceTrace({ now: () => clock, maxEntries: 3 });
  for (const step of ['a', 'b', 'c', 'd']) {
    clock += 10;
    trace.record(step);
  }
  assert.deepEqual(trace.entries().map((entry) => entry.step), ['b', 'c', 'd']);
  assert.equal(VOICE_TRACE_MAX_ENTRIES, 40);
});

test('voice trace summary shows elapsed time, step and compact detail', () => {
  let clock = 1000;
  const trace = createVoiceTrace({ now: () => clock });
  trace.record('gum-start');
  clock = 1250;
  trace.record('gum-ok', { tracks: 1, muted: false });
  assert.equal(trace.summary(), '+0ms gum-start\n+250ms gum-ok {"tracks":1,"muted":false}');
  trace.clear();
  assert.equal(trace.summary(), '');
});

test('voice trace tells its listener about every change', () => {
  const seen = [];
  const trace = createVoiceTrace({ onChange: (entries) => seen.push(entries.length) });
  trace.record('one');
  trace.record('two');
  trace.clear();
  assert.deepEqual(seen, [1, 2, 0]);
});

test('withVoiceTimeout resolves a prompt answer', async () => {
  assert.equal(await withVoiceTimeout(Promise.resolve('stream'), 50), 'stream');
});

test('withVoiceTimeout rejects with TimeoutError and releases a late answer', async () => {
  let release;
  const late = new Promise((resolve) => { release = resolve; });
  const released = [];
  await assert.rejects(
    withVoiceTimeout(late, 5, { onLateValue: (value) => released.push(value) }),
    (error) => error.name === 'TimeoutError' && /5 ms/.test(error.message),
  );
  release('late-stream');
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(released, ['late-stream']);
  assert.equal(VOICE_CAPTURE_GUM_TIMEOUT_MS, 5000);
});

test('withVoiceTimeout passes an early rejection through', async () => {
  const error = new Error('denied');
  error.name = 'NotAllowedError';
  await assert.rejects(withVoiceTimeout(Promise.reject(error), 50), (caught) => caught === error);
});

test('support diagnostics carry the voice capture log, or say there was none', () => {
  const withTrace = buildSupportDiagnostics({ voiceTrace: '+0ms gum-start\n+5000ms gum-timeout {"ms":5000}' }).markdown;
  assert.match(withTrace, /## Voice capture \(last attempt\)\n```text\n\+0ms gum-start\n\+5000ms gum-timeout/);
  const without = buildSupportDiagnostics({}).markdown;
  assert.match(without, /Voice capture: no attempt in this panel session/);
});

test('side panel wraps getUserMedia in the timeout and records each capture step', () => {
  const source = read('extension/sidepanel.js');
  const fn = source.slice(source.indexOf('async function getMicrophoneStreamWithPermissionRetry'), source.indexOf('function renderWakeState'));
  assert.match(fn, /withVoiceTimeout\(\s*navigator\.mediaDevices\.getUserMedia/);
  assert.match(fn, /onLateValue: releaseLateMicrophoneStream/);
  for (const step of ['route', 'permission', 'gum-start', 'gum-ok', 'gum-timeout', 'audio-context', 'segment-stop', 'stt-request', 'stt-response', 'fallback-tab']) {
    assert.ok(source.includes(`traceVoice('${step}'`), `records ${step}`);
  }
  assert.match(source, /voiceTrace: voiceTrace\.summary\(\)/);
});

test('a suspended audio context no longer freezes capture silently', () => {
  const source = read('extension/sidepanel.js');
  const tick = source.slice(source.indexOf('function voiceCaptureTick'), source.indexOf('function escalateSilentVoiceCapture'));
  assert.match(tick, /resumeSuspendedVoiceContext\(session, now\)/);
  assert.match(tick, /noteVoiceMonitorUnavailable\(session, now\)/);
});

test('dictation tab starts by itself when the panel asks and passes the send flag back', () => {
  const page = read('extension/voice-dictation.js');
  assert.match(page, /pageParams\.get\('autostart'\) === '1'/);
  assert.match(page, /send: sendRequested/);
  assert.match(page, /if \(autostartRequested && loadedFromExtensionStorage/);
  const panel = read('extension/sidepanel.js');
  assert.match(panel, /function voiceDictationPageUrl\(\{ autostart = true, send = false \} = \{\}\)/);
});

test('dictation tab reads the API token from the saved-connection secrets, like the panel', () => {
  const page = read('extension/voice-dictation.js');
  const fn = page.slice(page.indexOf('async function loadSettings'), page.indexOf('function authHeaders'));
  assert.match(fn, /hydrateHermesBrowserSettingsFromStorage\(\{\}, storage\)/);
  assert.doesNotMatch(fn, /stored\.hermesBrowserSettings/);
});

test('a second mic click reuses the open dictation tab instead of opening another', () => {
  const panel = read('extension/sidepanel.js');
  const fn = panel.slice(panel.indexOf('async function openVoiceDictationPage'), panel.indexOf('function insertExternalVoiceTranscript'));
  assert.match(fn, /const existing = await findVoiceDictationTab\(\)/);
  assert.match(fn, /browserApi\.tabs\.update\(existing\.id, \{ url, active: true \}\)/);
});
