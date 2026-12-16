import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  VOICE_ASK_END_SILENCE_MS,
  VOICE_ASK_NO_SPEECH_MS,
  VOICE_CAPTURE_MAX_SEGMENT_MS,
  voiceAskDecision,
} from '../extension/lib/voice-capture.mjs';
import {
  READ_ALOUD_OPENING_MAX_CHARS,
  normalizeReadAloudScope,
  openingForSpeech,
} from '../extension/lib/read-aloud.mjs';
import { DEFAULT_SETTINGS } from '../extension/lib/common.mjs';

const root = path.resolve(import.meta.dirname, '..');
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');

test('a voice question sends on a pause after speech', () => {
  assert.equal(voiceAskDecision({ elapsedMs: 3000, sawSpeech: true, msSinceLastSignal: VOICE_ASK_END_SILENCE_MS - 1 }), 'continue');
  assert.equal(voiceAskDecision({ elapsedMs: 3000, sawSpeech: true, msSinceLastSignal: VOICE_ASK_END_SILENCE_MS }), 'send');
});

test('a voice question with no speech cancels instead of sending silence', () => {
  assert.equal(voiceAskDecision({ elapsedMs: VOICE_ASK_NO_SPEECH_MS - 1 }), 'continue');
  assert.equal(voiceAskDecision({ elapsedMs: VOICE_ASK_NO_SPEECH_MS }), 'cancel-no-speech');
});

test('without a level meter only the time limit ends the question', () => {
  assert.equal(voiceAskDecision({ elapsedMs: VOICE_ASK_NO_SPEECH_MS * 2, monitorAvailable: false }), 'continue');
  assert.equal(voiceAskDecision({ elapsedMs: VOICE_CAPTURE_MAX_SEGMENT_MS, monitorAvailable: false }), 'send');
  assert.equal(voiceAskDecision({ elapsedMs: VOICE_CAPTURE_MAX_SEGMENT_MS, sawSpeech: true }), 'send');
});

test('the opening is the first paragraph', () => {
  assert.equal(openingForSpeech('The first idea is stated here in full. More of it.\n\nSecond paragraph.'), 'The first idea is stated here in full. More of it.');
  assert.equal(openingForSpeech('A first line that is long enough to be a sentence\nanother line'), 'A first line that is long enough to be a sentence');
  assert.equal(openingForSpeech(''), '');
});

test('a short heading pulls in the paragraph after it', () => {
  assert.equal(openingForSpeech('Release plan\n\nWe ship on Monday. Then we watch.'), 'Release plan. We ship on Monday. Then we watch.');
  assert.equal(openingForSpeech('Release plan overview.\n\nWe ship on Monday.'), 'Release plan overview. We ship on Monday.', 'a heading the reader already ended with a stop');
  assert.equal(openingForSpeech('Sure.\n\nHere is the plan.\n\nMore later.'), 'Sure. Here is the plan.');
});

test('a long opening is cut at a sentence end, or at a word with an ellipsis', () => {
  const sentences = `${'Alpha beta gamma delta. '.repeat(30)}`.trim();
  const cut = openingForSpeech(sentences);
  assert.ok(cut.length <= READ_ALOUD_OPENING_MAX_CHARS);
  assert.match(cut, /delta\.$/);
  const words = 'word '.repeat(200).trim();
  const wordCut = openingForSpeech(words);
  assert.ok(wordCut.length <= READ_ALOUD_OPENING_MAX_CHARS + 1);
  assert.match(wordCut, /word…$/);
});

test('CJK full stops count as sentence ends', () => {
  const text = '这是第一句。'.repeat(100);
  const cut = openingForSpeech(text, { maxChars: 20 });
  assert.match(cut, /。$/);
  assert.ok(cut.length <= 20);
});

test('spoken answers default to on, reading the opening only', () => {
  assert.equal(DEFAULT_SETTINGS.voiceSpeakReplies, true);
  assert.equal(DEFAULT_SETTINGS.voiceSpeakRepliesScope, 'opening');
  assert.equal(normalizeReadAloudScope('full'), 'full');
  assert.equal(normalizeReadAloudScope('anything'), 'opening');
});

test('only turns that came from voice are read aloud, once, when they finish', () => {
  const source = read('extension/sidepanel.js');
  const busy = source.slice(source.indexOf('function updateComposerBusyState()'), source.indexOf('readAloudTurnWasRunning = turnRunning;'));
  assert.match(busy, /spokenTurnActive = spokenTurnPending;\s*spokenTurnPending = false;/);
  assert.match(busy, /if \(!turnRunning && readAloudTurnWasRunning && spokenTurnActive\) \{\s*spokenTurnActive = false;\s*void speakLatestReply\(\)/);
  assert.match(source, /spokenTurnPending = composerVoiceOrigin && settings\.voiceSpeakReplies !== false;/);
  const speak = source.slice(source.indexOf('async function speakLatestReply()'), source.indexOf('function stopAutoSpeech()'));
  assert.match(speak, /scope === READ_ALOUD_SCOPES\.full \? full : openingForSpeech\(full\)/);
  assert.match(speak, /readAloudPlayer\.toggle\(readAloudKey\(record\), text, \{ order \}\)/);
});

test('the voice shortcut listens, sends on a pause or a second press, and Esc cancels', () => {
  const source = read('extension/sidepanel.js');
  const ask = source.slice(source.indexOf('async function startVoiceAsk()'), source.indexOf('function voiceAskTick('));
  assert.match(ask, /if \(dictating\) \{\s*voiceAskMode = true;\s*traceVoice\('ask-send', \{ reason: 'second-press' \}\);/);
  assert.match(source, /if \(voiceAskMode && submitVoiceQuestion\('recorder'\)\) return;/);
  assert.match(source, /if \(voiceAskMode && dictating\) \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*cancelVoiceAsk\('escape'\);/);
  assert.match(source, /if \(draft\.send === true\) submitVoiceQuestion\('dictation-tab'\);/);
  assert.match(source, /\{ autostart = true, send = voiceAskMode \} = \{\}/, 'the fallback tab sends when the question came from the shortcut');
});

test('Settings > Voice has the spoken answers switch and scope choice', () => {
  const html = read('extension/sidepanel.html');
  const voicePane = html.slice(html.indexOf('id="settingsPane-voice"'), html.indexOf('id="settingsPane-about"'));
  assert.match(voicePane, /id="voiceSpeakRepliesInput"/);
  assert.match(voicePane, /name="voiceSpeakRepliesScope" value="opening"/);
  assert.match(voicePane, /name="voiceSpeakRepliesScope" value="full"/);
});
