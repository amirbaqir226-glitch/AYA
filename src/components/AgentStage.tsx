import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Bot, Camera, CameraOff, Video } from 'lucide-react';
import { AgentStageMode, DialectCode, RobotConfig, RobotMood } from '../types/aya';
import { RobotAvatar } from './RobotAvatar';
import { PushToTalkButton } from './PushToTalkButton';

export interface AgentStageHandle {
  captureFrameBase64: () => string | undefined;
}

interface AgentStageProps {
  stageMode: AgentStageMode;
  robotConfig: RobotConfig;
  mood: RobotMood;
  outOfControl?: boolean;
  dialect: DialectCode;
  isBusy: boolean;
  onChangeStageMode: (mode: AgentStageMode) => void;
  onChangeRobotConfig: (next: RobotConfig) => void;
  onListeningChange: (listening: boolean) => void;
  onInterimText: (text: string) => void;
  onSendTranscript: (text: string) => void;
  onError: (msg: string) => void;
  interimTranscript: string;
}

export const AgentStage = React.forwardRef<AgentStageHandle, AgentStageProps>(
  (
    {
      stageMode,
      robotConfig,
      mood,
      outOfControl = false,
      dialect,
      isBusy,
      onChangeStageMode,
      onChangeRobotConfig,
      onListeningChange,
      onInterimText,
      onSendTranscript,
      onError,
      interimTranscript,
    },
    ref
  ) => {
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const [showCustomizer, setShowCustomizer] = useState(false);

    useImperativeHandle(ref, () => ({
      captureFrameBase64: () => {
        if (stageMode !== 'webcam' || !videoRef.current) return undefined;
        const video = videoRef.current;
        if (!video.videoWidth || !video.videoHeight) return undefined;
        const canvas = document.createElement('canvas');
        const targetW = Math.min(640, video.videoWidth);
        const scale = targetW / video.videoWidth;
        canvas.width = targetW;
        canvas.height = Math.round(video.videoHeight * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return undefined;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        const idx = dataUrl.indexOf(',');
        return idx >= 0 ? dataUrl.slice(idx + 1) : undefined;
      },
    }));

    useEffect(() => {
      let active = true;

      const stopWebcam = () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      };

      if (stageMode === 'webcam') {
        setCameraError(null);
        if (!navigator.mediaDevices?.getUserMedia) {
          setCameraError('Camera access is not supported in this browser.');
          return;
        }
        navigator.mediaDevices
          .getUserMedia({ video: { facingMode: 'user' }, audio: false })
          .then((stream) => {
            if (!active) {
              stream.getTracks().forEach((t) => t.stop());
              return;
            }
            streamRef.current = stream;
            if (videoRef.current) {
              videoRef.current.srcObject = stream;
            }
          })
          .catch(() => {
            if (active) {
              setCameraError('Camera permission denied or unavailable.');
            }
          });
      } else {
        stopWebcam();
      }

      return () => {
        active = false;
        stopWebcam();
      };
    }, [stageMode]);

    if (stageMode === 'off') return null;

    return (
      <section className="bg-[#111520] border-b border-white/[0.08] px-4 py-4 sm:px-6">
        <div className="max-w-4xl mx-auto flex flex-col items-center gap-4">
          {/* Stage Mode Switcher */}
          <div className="w-full flex items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 bg-[#0B0E14] border border-white/10 rounded-xl gap-1">
              <button
                type="button"
                onClick={() => onChangeStageMode('robot')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageMode === 'robot'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Robot Avatar</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeStageMode('webcam')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  stageMode === 'webcam'
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Live Camera</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onChangeStageMode('off')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] border border-white/10 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <CameraOff className="w-3.5 h-3.5" />
              <span>Return to Chat</span>
            </button>
          </div>

          {/* Stage Viewport */}
          {stageMode === 'robot' ? (
            <RobotAvatar
              config={robotConfig}
              mood={mood}
              outOfControl={outOfControl}
              showCustomizer={showCustomizer}
              onToggleCustomizer={() => setShowCustomizer((v) => !v)}
              onChangeConfig={onChangeRobotConfig}
            />
          ) : (
            <div className="w-full max-w-lg aspect-video rounded-2xl overflow-hidden bg-[#0B0E14] border border-white/10 relative flex items-center justify-center">
              {cameraError ? (
                <div className="text-center p-6 space-y-2">
                  <Camera className="w-8 h-8 text-slate-500 mx-auto" />
                  <p className="text-sm text-slate-300">{cameraError}</p>
                  <button
                    type="button"
                    onClick={() => onChangeStageMode('robot')}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white transition-colors cursor-pointer"
                  >
                    Switch to Robot Avatar
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover scale-x-[-1]"
                />
              )}
              <div className="absolute bottom-3 left-3 px-2.5 py-1 rounded-md bg-black/65 backdrop-blur-sm text-[11px] text-slate-200 border border-white/10">
                AYA Vision Ready · Hold mic to ask about what you show
              </div>
            </div>
          )}

          {/* Live interim speech preview + Push-to-Talk right inside Video/Agent stage */}
          <div className="flex flex-col items-center gap-2.5">
            {interimTranscript && (
              <p className="text-sm text-sky-200 bg-sky-500/10 border border-sky-400/25 rounded-xl px-4 py-2 max-w-md text-center">
                {interimTranscript}
              </p>
            )}
            <PushToTalkButton
              dialect={dialect}
              disabled={isBusy}
              size="large"
              onListeningChange={onListeningChange}
              onInterimText={onInterimText}
              onSendTranscript={onSendTranscript}
              onError={onError}
            />
          </div>
        </div>
      </section>
    );
  }
);

AgentStage.displayName = 'AgentStage';
