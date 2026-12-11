// SPDX-License-Identifier: MIT
"use client";

import * as React from "react";

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext;
}

function createAudioContext(): AudioContext | null {
  if (typeof window === "undefined") {
    return null;
  }
  const win = window as WindowWithWebkitAudio;
  const AudioCtx = window.AudioContext ?? win.webkitAudioContext;
  if (!AudioCtx) {
    return null;
  }
  try {
    return new AudioCtx();
  } catch {
    return null;
  }
}

function playGentleChime(ctx: AudioContext): void {
  if (ctx.state !== "running") {
    return;
  }

  const now = ctx.currentTime;
  const notes = [
    { freq: 523.25, startOffset: 0, duration: 0.28 },
    { freq: 659.25, startOffset: 0.22, duration: 0.36 },
  ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(note.freq, now + note.startOffset);

    gain.gain.setValueAtTime(0.0001, now + note.startOffset);
    gain.gain.exponentialRampToValueAtTime(0.055, now + note.startOffset + 0.04);
    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + note.startOffset + note.duration,
    );

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + note.startOffset);
    osc.stop(now + note.startOffset + note.duration + 0.02);
  }
}

/**
 * Plays a gentle synthesized Web Audio chime while `enabled` is true
 * and cleans up the AudioContext immediately on stop or unmount.
 */
export function useRingtone(enabled: boolean): void {
  React.useEffect(() => {
    if (!enabled) {
      return;
    }

    const ctx = createAudioContext();
    if (!ctx) {
      return;
    }

    let disposed = false;
    let intervalId: number | null = null;

    const triggerChimeIfRunning = () => {
      if (disposed) {
        return;
      }
      if (ctx.state === "suspended") {
        void ctx
          .resume()
          .then(() => {
            if (!disposed) {
              playGentleChime(ctx);
            }
          })
          .catch(() => {
            // Browser autoplay policy may block audio before user gesture.
          });
        return;
      }
      playGentleChime(ctx);
    };

    const handleUserGesture = () => {
      if (!disposed && ctx.state === "suspended") {
        void ctx
          .resume()
          .then(() => {
            if (!disposed) {
              playGentleChime(ctx);
            }
          })
          .catch(() => {
            // Ignore autoplay restriction errors until user interacts again.
          });
      }
    };

    triggerChimeIfRunning();
    intervalId = window.setInterval(triggerChimeIfRunning, 2800);

    window.addEventListener("pointerdown", handleUserGesture, { passive: true });
    window.addEventListener("keydown", handleUserGesture, { passive: true });

    return () => {
      disposed = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
      window.removeEventListener("pointerdown", handleUserGesture);
      window.removeEventListener("keydown", handleUserGesture);
      if (ctx.state !== "closed") {
        void ctx.close().catch(() => {
          // Ignore close errors if context was already closing.
        });
      }
    };
  }, [enabled]);
}
