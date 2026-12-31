/**
 * One shared AudioContext for all alert sounds. Browsers cap the number of contexts and start
 * them suspended unless created/resumed from a user gesture, so call `unlockAudio()` from a click
 * handler (e.g. a Start button) before alerts need to play from timers.
 */
let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  return ctx;
}

export function unlockAudio() {
  const c = getContext();
  if (c && c.state === "suspended") void c.resume().catch(() => undefined);
}

function withContext(play: (c: AudioContext, now: number) => void) {
  try {
    const c = getContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume().catch(() => undefined);
    play(c, c.currentTime);
  } catch (e) {
    console.warn("Audio playback blocked:", e);
  }
}

function tone(c: AudioContext, type: OscillatorType, freq: number, start: number, duration: number, volume: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playBeep(count = 1) {
  withContext((c, now) => {
    for (let i = 0; i < count; i++) tone(c, "sine", 1200, now + i * 0.4, 0.08, 0.12);
  });
}

export function playDing() {
  withContext((c, now) => {
    tone(c, "sine", 987.77, now, 1.0, 0.25);
    tone(c, "sine", 1318.51, now, 0.8, 0.2);
    tone(c, "sine", 987.77, now + 0.15, 1.0, 0.25);
    tone(c, "sine", 1318.51, now + 0.15, 0.8, 0.2);
  });
}

export function playWompWomp() {
  withContext((c, now) => {
    const slide = (startFreq: number, endFreq: number, delay: number, duration: number) => {
      const osc = c.createOscillator();
      const gain = c.createGain();
      const filter = c.createBiquadFilter();
      osc.type = "sawtooth";
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(startFreq * 1.5, now + delay);
      filter.frequency.exponentialRampToValueAtTime(endFreq * 1.2, now + delay + duration);
      osc.frequency.setValueAtTime(startFreq, now + delay);
      osc.frequency.linearRampToValueAtTime(endFreq, now + delay + duration);
      gain.gain.setValueAtTime(0.15, now + delay);
      gain.gain.linearRampToValueAtTime(0.12, now + delay + duration * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(c.destination);
      osc.start(now + delay);
      osc.stop(now + delay + duration);
    };
    slide(220, 130, 0, 0.45);
    slide(185, 100, 0.5, 0.75);
  });
}
