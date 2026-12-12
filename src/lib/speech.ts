import { DIALECT_OPTIONS, DialectCode, VOICE_PROFILES, VoiceProfileId } from '../types/aya';

let currentUtterance: SpeechSynthesisUtterance | null = null;

function pickBestVoice(
  voices: SpeechSynthesisVoice[],
  dialect: DialectCode,
  voiceProfile: VoiceProfileId
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const dialectMeta = DIALECT_OPTIONS.find((d) => d.code === dialect);
  const fallbacks = dialectMeta?.ttsLangFallbacks || [dialect];

  let candidates: SpeechSynthesisVoice[] = [];
  for (const langTag of fallbacks) {
    const exact = voices.filter((v) => v.lang.toLowerCase() === langTag.toLowerCase());
    if (exact.length > 0) {
      candidates = exact;
      break;
    }
    const prefix = langTag.split('-')[0].toLowerCase();
    const partial = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    if (partial.length > 0) {
      candidates = partial;
      break;
    }
  }

  if (candidates.length === 0) {
    candidates = voices;
  }

  if (voiceProfile === 'playful' || voiceProfile === 'warm') {
    const preferred = candidates.find((v) =>
      /female|aya|zira|samantha|laila|salma|mageda|rana|mariam|helena|sabina|google/i.test(v.name)
    );
    if (preferred) return preferred;
  }

  if (voiceProfile === 'deep') {
    const deepVoice = candidates.find((v) =>
      /male|david|maged|tarik|naayf|jorge|daniel|alex/i.test(v.name)
    );
    if (deepVoice) return deepVoice;
  }

  return candidates[0] || null;
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  currentUtterance = null;
}

export function speakText(options: {
  text: string;
  dialect: DialectCode;
  voiceProfile: VoiceProfileId;
  rate?: number;
  pitch?: number;
  onStart?: () => void;
  onEnd?: () => void;
}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    options.onEnd?.();
    return false;
  }

  const cleanText = options.text
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[*_#`~>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) {
    options.onEnd?.();
    return false;
  }

  stopSpeaking();

  const utterance = new SpeechSynthesisUtterance(cleanText);
  const dialectMeta = DIALECT_OPTIONS.find((d) => d.code === options.dialect);
  const profileMeta = VOICE_PROFILES.find((p) => p.id === options.voiceProfile);

  utterance.lang = dialectMeta?.speechLang || options.dialect;
  utterance.pitch = options.pitch ?? profileMeta?.defaultPitch ?? 1.05;
  utterance.rate = options.rate ?? profileMeta?.defaultRate ?? 1.0;

  const voices = window.speechSynthesis.getVoices();
  const chosenVoice = pickBestVoice(voices, options.dialect, options.voiceProfile);
  if (chosenVoice) {
    utterance.voice = chosenVoice;
  }

  utterance.onstart = () => {
    options.onStart?.();
  };
  utterance.onend = () => {
    if (currentUtterance === utterance) {
      currentUtterance = null;
    }
    options.onEnd?.();
  };
  utterance.onerror = () => {
    if (currentUtterance === utterance) {
      currentUtterance = null;
    }
    options.onEnd?.();
  };

  currentUtterance = utterance;
  window.speechSynthesis.speak(utterance);
  return true;
}

export function playTimerChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore audio context blocks
  }
}
