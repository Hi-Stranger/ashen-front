const sounds = {
  fire: { type: 'sawtooth', start: 170, end: 63, duration: .065, volume: .028 },
  shock: { type: 'square', start: 540, end: 157, duration: .13, volume: .036 },
  explosion: { type: 'sawtooth', start: 91, end: 29, duration: .27, volume: .098 },
};
const impact = { type: 'triangle', start: 113, end: 43, duration: .17, volume: .09 };

export function gameAudio() {
  let context;
  let last = 0;
  let previous;
  return {
    unlock() {
      try {
        context ??= new AudioContext();
        context.resume().catch(() => {});
      } catch {
        // The game still operates on browsers without Web Audio.
      }
    },
    play(effect) {
      if (!context || context.state !== 'running') return;
      const now = context.currentTime;
      if (now - last < .07 && !(previous === 'fire' && (effect === 'explosion' || effect === 'shock'))) return;
      last = now;
      previous = effect;
      const { type, start, end, duration, volume } = sounds[effect] ?? impact;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(start, now);
      oscillator.frequency.exponentialRampToValueAtTime(end, now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(now + duration);
    },
  };
}
