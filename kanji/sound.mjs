// Voice clips and the small sounds the app makes. Sounds are synthesized; voice clips are files.
import {AUDIO} from './data/audio.mjs';

const VOICE_CACHE = 'kanji-audio';
let context;
/** Browsers only allow sound after a touch or a key, so this runs on the first one. */
function wake() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  context ??= new Context();
  if (context.state !== 'running') context.resume().catch(() => {});
}
// An iPhone counts the end of a tap, not its start.
for (const kind of ['pointerdown', 'pointerup', 'click', 'keydown']) addEventListener(kind, wake, {capture: true, passive: true});

/** One plucked note, like a string on a small koto. */
function pluck(frequency, delay = 0, volume = 0.16, length = 0.7) {
  if (context?.state !== 'running') return;
  const at = context.currentTime + delay, out = context.createGain();
  out.gain.setValueAtTime(0.0001, at);
  out.gain.exponentialRampToValueAtTime(volume, at + 0.006);
  out.gain.exponentialRampToValueAtTime(0.0001, at + length);
  out.connect(context.destination);
  for (const [times, share] of [[1, 1], [2, 0.35], [3.01, 0.12]]) {
    const string = context.createOscillator(), level = context.createGain();
    string.type = 'triangle';
    string.frequency.setValueAtTime(frequency * times * 1.012, at);
    string.frequency.exponentialRampToValueAtTime(frequency * times, at + 0.05);
    level.gain.value = share;
    string.connect(level);
    level.connect(out);
    string.start(at);
    string.stop(at + length + 0.05);
  }
}
// A Japanese folk scale. Each stroke of a kanji climbs one note, so finishing it plays a little tune.
const SCALE = [293.66, 329.63, 392, 440, 493.88];
const note = (step) => SCALE[step % 5] * 2 ** Math.floor(step / 5);
const climb = (step) => note(step < 11 ? step : 6 + (step - 6) % 5);

// A felt marker on paper: filtered noise that gets louder and brighter as the tip moves faster.
let marker;
function makeMarker() {
  const rate = context.sampleRate, noise = context.createBuffer(1, rate * 2, rate), data = noise.getChannelData(0);
  // The grain of the paper: the noise swells and fades many times a second.
  let grain = 1, goal = 1;
  for (let i = 0; i < data.length; i++) {
    if (i % 380 === 0) goal = 0.45 + Math.random() * 0.55;
    grain += (goal - grain) * 0.006;
    data[i] = (Math.random() * 2 - 1) * grain;
  }
  const source = context.createBufferSource(), tone = context.createBiquadFilter(), level = context.createGain();
  source.buffer = noise;
  source.loop = true;
  tone.type = 'bandpass';
  tone.frequency.value = 1800;
  tone.Q.value = 0.9;
  level.gain.value = 0;
  source.connect(tone);
  tone.connect(level);
  level.connect(context.destination);
  source.start();
  return {tone, level};
}
/** Called on every frame of a painted stroke. `speed` is 0 for a still tip and about 1 for a quick one. */
function rub(speed) {
  if (context?.state !== 'running') return;
  marker ??= makeMarker();
  const now = context.currentTime, amount = Math.min(1, speed);
  marker.tone.frequency.setTargetAtTime(1500 + 1700 * amount, now, 0.03);
  marker.level.gain.cancelScheduledValues(now);
  marker.level.gain.setTargetAtTime(0.2 * Math.sqrt(amount), now, 0.02);
  // It falls silent by itself if the next frame never comes.
  marker.level.gain.setTargetAtTime(0, now + 0.07, 0.025);
}

export const sounds = {
  marker: rub,
  stroke: (step) => pluck(climb(step)),
  // Two soft, low notes. A nudge, not a buzzer.
  nudge: () => { pluck(196, 0, 0.12, 0.35); pluck(174.61, 0.11, 0.1, 0.45); },
  done: () => [5, 7, 8, 10].forEach((step, i) => pluck(note(step), 0.16 + i * 0.09, 0.12, 1.1)),
};

const player = new Audio();
let address;
let turn = 0;
/** Says a word or sentence. Resolves false if the browser or connection would not allow it. */
export async function speak(key) {
  const file = AUDIO[key];
  if (!file) return false;
  turn += 1;
  const mine = turn;
  try {
    // Safari cannot stream a saved clip, so the whole clip is loaded first.
    const response = await fetch(`audio/${file}`);
    if (!response.ok) return false;
    const clip = await response.blob();
    if (mine !== turn) return true;
    if (address) URL.revokeObjectURL(address);
    address = URL.createObjectURL(clip);
    player.src = address;
    await player.play();
    return true;
  } catch (error) {
    return error.name === 'AbortError';
  }
}
export function hush() { turn += 1; player.pause(); }

/** Saves every clip on the device, a few at a time, so the voice works offline. */
export async function keepVoice() {
  if (!('caches' in window)) return;
  const cache = await caches.open(VOICE_CACHE);
  const wanted = new Set(Object.values(AUDIO).map((file) => new URL(`audio/${file}`, location.href).href));
  const saved = new Set((await cache.keys()).map(({url}) => url));
  await Promise.all([...saved].filter((url) => !wanted.has(url)).map((url) => cache.delete(url)));
  const missing = [...wanted].filter((url) => !saved.has(url));
  while (missing.length) await cache.addAll(missing.splice(0, 6));
}
