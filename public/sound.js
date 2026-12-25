// Every sound is made on the spot, so there are no audio files to load.

import { remembered } from './net.js';

let audio = null;
let muted = remembered.muted();

export const isMuted = () => muted;

export function setMuted(next) {
  muted = next;
  remembered.saveMuted(next);
}

// Browsers only allow sound after a tap or key press.
for (const event of ['pointerdown', 'keydown']) addEventListener(event, wake, { passive: true });

function wake() {
  audio ??= window.AudioContext ? new AudioContext() : null;
  if (audio && audio.state !== 'running') audio.resume(); // phones pause it after a lock or a call
}

function note({ from, to = from, at = 0, length = 0.2, volume = 0.16, shape = 'triangle' }) {
  const start = audio.currentTime + at;
  const tone = audio.createOscillator();
  const level = audio.createGain();
  tone.type = shape;
  tone.frequency.setValueAtTime(from, start);
  if (to !== from) tone.frequency.exponentialRampToValueAtTime(to, start + length * 0.7);
  level.gain.setValueAtTime(0.0001, start);
  level.gain.exponentialRampToValueAtTime(volume, start + 0.012);
  level.gain.exponentialRampToValueAtTime(0.0001, start + length);
  tone.connect(level).connect(audio.destination);
  tone.start(start);
  tone.stop(start + length + 0.02);
}

// Low and in a minor key: a typewriter, a double bass, and something in the dark.
const sounds = {
  hint: () => [0, 0.07].forEach((at) => note({ from: 1300, to: 500, at, length: 0.035, volume: 0.06, shape: 'square' })),
  deal: () => [165, 147, 131].forEach((from, i) => note({ from, at: i * 0.09, length: 0.16, volume: 0.2 })),
  turn: () => {
    note({ from: 220, length: 0.16, volume: 0.2 });
    note({ from: 262, at: 0.13, length: 0.34, volume: 0.2 });
  },
  tick: () => note({ from: 900, to: 420, length: 0.05, volume: 0.13 }),
  vote: () => [220, 208, 196, 185].forEach((from, i) => note({ from, at: i * 0.17, length: 0.3, volume: 0.15 })),
  hush: () => [0, 0.2, 0.8, 1, 1.6].forEach((at) => note({ from: 78, to: 52, at, length: 0.22, volume: 0.45, shape: 'sine' })),
  quack: () => [0, 0.22].forEach((at) => note({ from: 300, to: 150, at, length: 0.2, volume: 0.09, shape: 'sawtooth' })),
  reveal: () => {
    [110, 131, 156, 220].forEach((from) => note({ from, length: 1.3, volume: 0.13 }));
    note({ from: 622, to: 587, at: 0.05, length: 0.9, volume: 0.07 });
  },
  final: () => {
    [147, 175, 220, 262].forEach((from, i) => note({ from, at: i * 0.22, length: 0.42, volume: 0.16 }));
    [147, 220, 262, 330].forEach((from) => note({ from, at: 0.95, length: 1.6, volume: 0.09 }));
  },
};

export function play(name, detail) {
  if (muted || audio?.state !== 'running') return;
  sounds[name]?.(detail);
}

export function buzz(pattern) {
  if (!muted) navigator.vibrate?.(pattern);
}
