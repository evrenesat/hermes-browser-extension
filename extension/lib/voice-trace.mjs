// Step log for the last voice attempt (dictation or voice ask).
//
// The side panel records what each capture step did: which route it chose,
// what the browser said about microphone permission, whether getUserMedia
// answered, the audio context state, bytes recorded and the STT reply. The
// owner reads it in Settings > About and in the copied diagnostics, so a mic
// that "does nothing" in one browser surface can be diagnosed without a
// debugger. It never stores audio or transcript text, only sizes and states.

export const VOICE_TRACE_MAX_ENTRIES = 40;

function compactDetail(detail) {
  if (!detail || typeof detail !== 'object' || !Object.keys(detail).length) return '';
  try {
    return JSON.stringify(detail);
  } catch {
    return '[unserializable]';
  }
}

export function createVoiceTrace({ now = () => Date.now(), maxEntries = VOICE_TRACE_MAX_ENTRIES, onChange = null } = {}) {
  let list = [];
  const notify = () => {
    if (typeof onChange === 'function') onChange(list.slice());
  };
  return {
    record(step, detail = {}) {
      const safeDetail = detail && typeof detail === 'object' ? { ...detail } : {};
      list.push({ at: Number(now()) || 0, step: String(step || 'unknown'), detail: safeDetail });
      if (list.length > maxEntries) list = list.slice(list.length - maxEntries);
      notify();
    },
    entries() {
      return list.slice();
    },
    clear() {
      list = [];
      notify();
    },
    summary() {
      if (!list.length) return '';
      const first = list[0].at;
      return list
        .map((entry) => [`+${Math.max(0, entry.at - first)}ms`, entry.step, compactDetail(entry.detail)].filter(Boolean).join(' '))
        .join('\n');
    },
  };
}
