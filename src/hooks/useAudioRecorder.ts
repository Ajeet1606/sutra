"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PREFERRED_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function detectSupportedMimeType(): string {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "";
  }
  for (const type of PREFERRED_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
}

export interface RecordedAudio {
  blob: Blob;
  mimeType: string;
  durationSec: number;
}

const BAR_COUNT = 14;
const IDLE_BARS = [0.28, 0.42, 0.56, 0.34, 0.62, 0.78, 0.48, 0.66, 0.38, 0.58, 0.72, 0.42, 0.5, 0.3];

export function useAudioRecorder(
  keepScreenAwake: boolean,
  options?: { maxDurationSec?: number; onMaxDurationReached?: () => void }
) {
  const maxDurationSec = options?.maxDurationSec ?? 30;
  const onMaxDurationReachedRef = useRef(options?.onMaxDurationReached);
  useEffect(() => {
    onMaxDurationReachedRef.current = options?.onMaxDurationReached;
  }, [options?.onMaxDurationReached]);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [levels, setLevels] = useState<number[]>(IDLE_BARS);
  const [error, setError] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("");

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const elapsedRef = useRef(0);
  const pausedRef = useRef(false);

  const releaseWakeLock = useCallback(async () => {
    try {
      if (wakeLockRef.current) {
        await wakeLockRef.current.release();
        wakeLockRef.current = null;
      }
    } catch {
      wakeLockRef.current = null;
    }
  }, []);

  const cleanupStreams = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    mediaRecorderRef.current = null;
    void releaseWakeLock();
  }, [releaseWakeLock]);

  const startMeterLoop = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (!analyserRef.current) return;
      if (!pausedRef.current) {
        analyser.getByteFrequencyData(data);
        const step = Math.max(1, Math.floor(data.length / (BAR_COUNT * 2)));
        const next: number[] = [];
        for (let i = 0; i < BAR_COUNT; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) {
            sum += data[i * step + j] ?? 0;
          }
          const avg = sum / step / 255;
          next.push(Math.max(0.18, Math.min(1, avg * 1.45)));
        }
        setLevels(next);
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startRecording = useCallback(async (): Promise<boolean> => {
    setError(null);
    chunksRef.current = [];
    elapsedRef.current = 0;
    pausedRef.current = false;
    setElapsedSec(0);
    setIsPaused(false);

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Audio recording is not supported in this browser. Try the sample Hinglish demo note.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const selectedMime = detectSupportedMimeType();
      setMimeType(selectedMime);
      const recorder = selectedMime
        ? new MediaRecorder(stream, { mimeType: selectedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      // Real-time Web Audio API waveform analyser
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 128;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);
        audioCtxRef.current = ctx;
        analyserRef.current = analyser;
        startMeterLoop();
      }

      // Screen Wake Lock API so phone does not dim mid-recording
      if (keepScreenAwake && "wakeLock" in navigator) {
        try {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        } catch {
          // Ignore wake lock rejection on unsupported or battery-saver contexts
        }
      }

      recorder.start(250);
      setIsRecording(true);

      timerRef.current = setInterval(() => {
        if (!pausedRef.current) {
          elapsedRef.current += 1;
          setElapsedSec(elapsedRef.current);
          if (elapsedRef.current >= maxDurationSec) {
            if (timerRef.current) {
              clearInterval(timerRef.current);
              timerRef.current = null;
            }
            onMaxDurationReachedRef.current?.();
          }
        }
      }, 1000);

      return true;
    } catch (err) {
      cleanupStreams();
      const msg =
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission was denied. Allow mic access or try the sample Hinglish demo note."
          : "Could not start recording. Check your microphone and try again.";
      setError(msg);
      return false;
    }
  }, [cleanupStreams, keepScreenAwake, startMeterLoop]);

  const togglePause = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === "recording") {
      recorder.pause();
      pausedRef.current = true;
      setIsPaused(true);
    } else if (recorder.state === "paused") {
      recorder.resume();
      pausedRef.current = false;
      setIsPaused(false);
    }
  }, []);

  const stopRecording = useCallback(async (): Promise<RecordedAudio | null> => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      cleanupStreams();
      setIsRecording(false);
      setIsPaused(false);
      return null;
    }

    const finalDuration = Math.max(1, elapsedRef.current);
    const activeMime = recorder.mimeType || mimeType || "audio/webm";

    return new Promise<RecordedAudio | null>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: activeMime });
        chunksRef.current = [];
        cleanupStreams();
        setIsRecording(false);
        setIsPaused(false);
        setLevels(IDLE_BARS);
        resolve(blob.size > 0 ? { blob, mimeType: activeMime, durationSec: finalDuration } : null);
      };
      recorder.stop();
    });
  }, [cleanupStreams, mimeType]);

  const cancelRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    chunksRef.current = [];
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // Ignore stop errors on cancel
      }
    }
    cleanupStreams();
    setIsRecording(false);
    setIsPaused(false);
    setElapsedSec(0);
    setLevels(IDLE_BARS);
  }, [cleanupStreams]);

  useEffect(() => {
    return () => {
      cleanupStreams();
    };
  }, [cleanupStreams]);

  return {
    isRecording,
    isPaused,
    elapsedSec,
    levels,
    error,
    mimeType,
    startRecording,
    togglePause,
    stopRecording,
    cancelRecording,
    clearError: () => setError(null),
  };
}
