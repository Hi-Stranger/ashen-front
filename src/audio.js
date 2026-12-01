export function gameAudio() {
  let context;
  let last = 0;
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
      if (now - last < .07) return;
      last = now;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const loud = effect !== 'fire';
      const duration = loud ? .17 : .065;
      oscillator.type = loud ? 'triangle' : 'sawtooth';
      oscillator.frequency.setValueAtTime(loud ? 113 : 170, now);
      oscillator.frequency.exponentialRampToValueAtTime(loud ? 43 : 63, now + duration);
      gain.gain.setValueAtTime(loud ? .09 : .028, now);
      gain.gain.exponentialRampToValueAtTime(.001, now + duration);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(now + duration);
    },
  };
}
