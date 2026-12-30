import type {AlertSeverity} from '../types/wifi';

let audioCtx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  gainPeak: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + startOffset + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startOffset + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startOffset);
  osc.stop(ctx.currentTime + startOffset + duration + 0.02);
}

/** Synthesizes gentle desktop alert chimes with zero external audio files */
export function playAlertSound(severity: AlertSeverity) {
  const ctx = getContext();
  if (!ctx) return;
  try {
    if (severity === 'critical') {
      playTone(ctx, 880, 0, 0.14, 0.12);
      playTone(ctx, 660, 0.16, 0.14, 0.12);
      playTone(ctx, 520, 0.32, 0.22, 0.14);
    } else if (severity === 'warning') {
      playTone(ctx, 660, 0, 0.16, 0.08);
      playTone(ctx, 495, 0.18, 0.22, 0.08);
    } else {
      playTone(ctx, 523.25, 0, 0.14, 0.06);
      playTone(ctx, 659.25, 0.15, 0.18, 0.06);
    }
  } catch {
    // Ignore audio context autoplay errors silently
  }
}
