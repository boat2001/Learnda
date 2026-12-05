import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getUiSoundsEnabled, playUiSound, setUiSoundsEnabledLocal } from './uiSounds.js';

test('sound preference works independently of reduced motion and schedules lesson cues', () => {
  const previousWindow = globalThis.window;
  let stored = null;
  let notes = 0;
  const parameter = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
  class AudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    createGain() { return { gain: { ...parameter }, connect() {} }; }
    createOscillator() { return { frequency: parameter, connect() {}, start() { notes += 1; }, stop() {} }; }
  }
  globalThis.window = {
    matchMedia: () => ({ matches: true }),
    localStorage: { getItem: () => stored, setItem: (_, value) => { stored = value; } },
    AudioContext,
  };
  try {
    assert.equal(getUiSoundsEnabled(), true);
    for (const cue of ['lessonStart', 'lessonCardFlip', 'lessonStreak', 'success', 'lessonComplete']) {
      const before = notes;
      playUiSound(cue);
      assert.ok(notes > before, `${cue} should schedule audio`);
    }
    setUiSoundsEnabledLocal(false);
    const before = notes;
    playUiSound('lessonStart');
    assert.equal(notes, before, 'mute should suppress lesson audio');
    setUiSoundsEnabledLocal(true);
    playUiSound('lessonStart');
    assert.ok(notes > before, 'turning sound on should restore audio');
    window.localStorage.getItem = () => { throw new Error('Storage blocked'); };
    assert.doesNotThrow(() => playUiSound('lessonCardFlip'));
  } finally {
    globalThis.window = previousWindow;
  }
});
