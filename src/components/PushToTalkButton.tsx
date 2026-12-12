import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, Loader2 } from 'lucide-react';
import { DIALECT_OPTIONS, DialectCode } from '../types/aya';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface PushToTalkButtonProps {
  dialect: DialectCode;
  disabled?: boolean;
  size?: 'compact' | 'large';
  onListeningChange?: (listening: boolean) => void;
  onInterimText?: (text: string) => void;
  onSendTranscript: (text: string) => void;
  onError?: (msg: string) => void;
}

export const PushToTalkButton: React.FC<PushToTalkButtonProps> = ({
  dialect,
  disabled = false,
  size = 'compact',
  onListeningChange,
  onInterimText,
  onSendTranscript,
  onError,
}) => {
  const [isHolding, setIsHolding] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const isHoldingRef = useRef(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const startedAtRef = useRef<number>(0);

  const cleanupStreams = useCallback(() => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore
      }
      cleanupStreams();
    };
  }, [cleanupStreams]);

  const transcribeViaServer = async (blob: Blob): Promise<string> => {
    const reader = new FileReader();
    const base64: string = await new Promise((resolve, reject) => {
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

    const resp = await fetch('/api/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audioBase64: base64,
        mimeType: blob.type || 'audio/webm',
        dialect,
      }),
    });
    if (!resp.ok) {
      throw new Error('Could not transcribe audio.');
    }
    const data = await resp.json();
    return (data.text || '').trim();
  };

  const startListening = async () => {
    if (disabled || isHoldingRef.current || isTranscribing) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onError?.('الإدخال الصوتي والمايكروفون يحتاجان إلى اتصال بالإنترنت. الكتابة النصية والتشغيل الصوتي المحلي يعملان بدون نت.');
      return;
    }

    isHoldingRef.current = true;
    setIsHolding(true);
    onListeningChange?.(true);
    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    audioChunksRef.current = [];
    startedAtRef.current = Date.now();
    onInterimText?.('');

    const dialectMeta = DIALECT_OPTIONS.find((d) => d.code === dialect);
    const speechLang = dialectMeta?.speechLang || dialect;

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = speechLang;
        rec.interimResults = true;
        rec.continuous = true;

        rec.onresult = (event) => {
          let finalized = '';
          let interim = '';
          for (let i = 0; i < event.results.length; i++) {
            const res = event.results[i];
            if (res.isFinal) {
              finalized += res[0].transcript + ' ';
            } else {
              interim += res[0].transcript;
            }
          }
          finalTranscriptRef.current = finalized.trim();
          interimTranscriptRef.current = interim.trim();
          const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
          onInterimText?.(combined);
        };

        rec.onerror = () => {
          // Audio fallback via MediaRecorder handles transcription if speech recognition fails
        };

        recognitionRef.current = rec;
        rec.start();
      } catch {
        recognitionRef.current = null;
      }
    }

    // Start MediaRecorder backup stream for reliable transcription across all browsers & dialects
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isHoldingRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;
        const recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };
        mediaRecorderRef.current = recorder;
        recorder.start(250);
      } catch (err) {
        if (!recognitionRef.current) {
          onError?.(
            err instanceof Error
              ? 'Microphone access is blocked. Please allow microphone permission.'
              : 'Microphone unavailable.'
          );
          isHoldingRef.current = false;
          setIsHolding(false);
          onListeningChange?.(false);
        }
      }
    }
  };

  const stopAndFinalize = async () => {
    if (!isHoldingRef.current) return;
    isHoldingRef.current = false;
    setIsHolding(false);
    onListeningChange?.(false);

    const elapsedMs = Date.now() - startedAtRef.current;

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      // Small grace wait so final onresult fires
      await new Promise((r) => setTimeout(r, 180));
      recognitionRef.current = null;
    }

    const recorder = mediaRecorderRef.current;
    let recordedBlob: Blob | null = null;
    if (recorder && recorder.state !== 'inactive') {
      recordedBlob = await new Promise<Blob | null>((resolve) => {
        recorder.onstop = () => {
          const chunks = audioChunksRef.current;
          resolve(chunks.length ? new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }) : null);
        };
        try {
          recorder.stop();
        } catch {
          resolve(null);
        }
      });
    }
    cleanupStreams();

    const speechText = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
    onInterimText?.('');

    if (speechText.length > 0) {
      onSendTranscript(speechText);
      return;
    }

    // Fallback to Gemini 3.5 Transcribe if audio was recorded > 350ms
    if (recordedBlob && recordedBlob.size > 800 && elapsedMs > 350) {
      setIsTranscribing(true);
      try {
        const transcribed = await transcribeViaServer(recordedBlob);
        if (transcribed) {
          onSendTranscript(transcribed);
        } else {
          onError?.('Could not hear clear speech. Hold the mic button while speaking.');
        }
      } catch (err) {
        onError?.(err instanceof Error ? err.message : 'Transcription failed.');
      } finally {
        setIsTranscribing(false);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || isTranscribing) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
    void startListening();
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    void stopAndFinalize();
  };

  const isLarge = size === 'large';

  return (
    <div className="relative inline-flex items-center justify-center">
      {isHolding && (
        <span
          aria-hidden="true"
          className={`absolute inset-0 rounded-full bg-rose-500/30 animate-ping pointer-events-none`}
        />
      )}
      <button
        type="button"
        disabled={disabled || isTranscribing}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        title="Hold to speak, release to send"
        aria-label={isHolding ? 'Listening — release to send' : 'Hold to talk'}
        style={{ touchAction: 'none' }}
        className={`relative z-10 flex items-center justify-center gap-2 select-none transition-all duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
          isLarge
            ? 'h-14 px-6 rounded-full text-sm font-semibold shadow-lg'
            : 'min-h-[44px] min-w-[44px] rounded-xl px-3'
        } ${
          isHolding
            ? 'bg-rose-500 text-white scale-105 shadow-rose-500/30'
            : isTranscribing
            ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
            : isLarge
            ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-sky-500/20'
            : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10'
        } disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        {isTranscribing ? (
          <Loader2 className="w-5 h-5 animate-spin" />
        ) : (
          <Mic className="w-5 h-5" />
        )}
        {isLarge && (
          <span className="whitespace-nowrap">
            {isHolding ? 'Listening... Release to Send' : isTranscribing ? 'Transcribing...' : 'Hold to Talk'}
          </span>
        )}
      </button>
    </div>
  );
};
