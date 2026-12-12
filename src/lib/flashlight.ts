let activeTorchStream: MediaStream | null = null;

export interface FlashlightResult {
  active: boolean;
  mode: 'hardware' | 'screen';
}

export async function setFlashlightState(enable: boolean): Promise<FlashlightResult> {
  if (!enable) {
    if (activeTorchStream) {
      activeTorchStream.getTracks().forEach((track) => {
        try {
          void track.applyConstraints({
            advanced: [{ torch: false } as unknown as MediaTrackConstraintSet],
          });
        } catch {
          // Ignore
        }
        track.stop();
      });
      activeTorchStream = null;
    }
    return { active: false, mode: 'hardware' };
  }

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      const track = stream.getVideoTracks()[0];
      if (track) {
        const capabilities =
          typeof track.getCapabilities === 'function'
            ? (track.getCapabilities() as { torch?: boolean })
            : {};
        if (capabilities.torch) {
          await track.applyConstraints({
            advanced: [{ torch: true } as unknown as MediaTrackConstraintSet],
          });
          activeTorchStream = stream;
          return { active: true, mode: 'hardware' };
        }
      }
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      // Fall back to screen light gracefully
    }
  }

  return { active: true, mode: 'screen' };
}

export function detectFlashlightCommand(text: string): 'on' | 'off' | null {
  const normalized = text.toLowerCase();
  const mentionsLight =
    /flashlight|torch|linterna|فلاش|كشاف|الكشاف|لايت|فلایت/.test(normalized);
  if (!mentionsLight) return null;

  if (/off|stop|close|disable|apaga|طفي|اطفي|اقفل|بكوژێنە|خاموش/.test(normalized)) {
    return 'off';
  }
  if (/on|start|open|enable|enciende|شغل|افتح|ولع|هەڵکە/.test(normalized)) {
    return 'on';
  }
  return null;
}
