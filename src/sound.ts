/** Alert sounds, made on the spot. Browsers only allow sound after a click, so call `unlock` from one. */
let ctx: AudioContext | null = null;
export function unlock() {
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
}
function tone(type: OscillatorType, from: number, to: number, at: number, length: number, volume: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  if (to !== from) osc.frequency.linearRampToValueAtTime(to, t + length);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}
/** Cooked. */
export const ding = () => [0, 0.15].forEach((at) => (tone("sine", 988, 988, at, 1, 0.25), tone("sine", 1319, 1319, at, 0.8, 0.2)));
/** About to burn. */
export const beep = (times = 1) => Array.from({ length: times }, (_, k) => tone("sine", 1200, 1200, k * 0.4, 0.08, 0.12));
/** Burnt. */
export const womp = () => (tone("sawtooth", 220, 130, 0, 0.45, 0.13), tone("sawtooth", 185, 100, 0.5, 0.75, 0.13));
