const WAKE_PATTERNS: RegExp[] = [
  /أوكيه?\s*إيه\s*آي/i,
  /اوكيه?\s*ايه\s*اي/i,
  /أوكي\s*إيه\s*آي/i,
  /اوكي\s*ايه\s*اي/i,
  /أوكيه?\s*آي[هة]/i,
  /اوكيه?\s*اي[هة]/i,
  /يا\s*آي[هة]/i,
  /ok(?:ay)?\s+aya/i,
  /ok(?:ay)?\s+ai/i,
  /hey\s+aya/i,
];

export function matchWakeWord(transcript: string): {
  matched: boolean;
  trailingCommand: string;
} {
  const cleaned = transcript.trim();
  for (const pattern of WAKE_PATTERNS) {
    const m = pattern.exec(cleaned);
    if (m) {
      const after = cleaned.slice(m.index + m[0].length).replace(/^[,،.\s]+/, '').trim();
      return { matched: true, trailingCommand: after };
    }
  }
  return { matched: false, trailingCommand: '' };
}

export function playWakeChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const freqs = [523.25, 783.99];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, ctx.currentTime + idx * 0.09);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.09 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.09);
      osc.stop(ctx.currentTime + idx * 0.09 + 0.24);
    });
  } catch {
    // Ignore audio context restriction
  }
}
