"use client";

import { Camera, FolderOpen, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onFileSelected: (file: File) => void;
}

export function CameraCaptureModal({
  open,
  onClose,
  onFileSelected,
}: CameraCaptureModalProps) {
  const [step, setStep] = useState<"choose" | "camera">("choose");
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    stopStream();
    setStep("choose");
    setError(null);
    setIsStarting(false);
    onClose();
  }, [onClose, stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      setStep("choose");
      setError(null);
      setIsStarting(false);
    }
    return () => {
      stopStream();
    };
  }, [open, stopStream]);

  const startCamera = useCallback(
    async (requestedFacing: "environment" | "user") => {
      setError(null);
      setIsStarting(true);
      stopStream();

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setError("Camera access is not supported in this browser. Choose an existing image instead.");
        setIsStarting(false);
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
            audio: false,
          });
        } catch {
          // Fallback for MacBook / desktop webcams that reject facingMode constraints
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        setStep("camera");

        // Check if device has multiple cameras (e.g. front/back on mobile)
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === "videoinput");
          setHasMultipleCameras(videoInputs.length > 1);
        } catch {
          setHasMultipleCameras(false);
        }

        requestAnimationFrame(() => {
          const video = videoRef.current;
          if (!video) return;
          video.srcObject = stream;
          void video.play().catch(() => {});
        });
      } catch (err) {
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError(
            "Camera permission was denied. Allow camera access in your browser settings or choose an existing file."
          );
        } else if (name === "NotFoundError") {
          setError("No camera was found on this device. Choose an existing file instead.");
        } else {
          setError("Could not start camera. Try choosing an existing image file instead.");
        }
        setStep("choose");
      } finally {
        setIsStarting(false);
      }
    },
    [stopStream]
  );

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError("Camera feed is not ready yet. Please try again.");
      return;
    }

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Failed to capture photo. Please try again.");
          return;
        }
        const file = new File([blob], `sutra-scan-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        stopStream();
        setStep("choose");
        onFileSelected(file);
        onClose();
      },
      "image/jpeg",
      0.92
    );
  };

  const handleFlipCamera = () => {
    const nextFacing = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    void startCamera(nextFacing);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopStream();
    setStep("choose");
    onFileSelected(file);
    onClose();
  };

  if (!open) return null;

  return (
    <>
      <div
        aria-hidden="true"
        onClick={handleClose}
        className="fixed inset-0 bg-primary/40 z-40"
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      <section
        role="dialog"
        aria-modal="true"
        aria-label={step === "camera" ? "Live camera capture" : "Scan or upload image"}
        className="sheet-enter fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[680px] z-50 bg-surface-card rounded-t-sheet border-t border-x border-outline px-lg pt-md pb-2xl flex flex-col gap-lg"
      >
        <div className="w-10 h-1 rounded-full bg-outline mx-auto" />

        <div className="flex items-center justify-between gap-md">
          <span className="font-mono text-mono-xs uppercase text-on-surface-muted">
            {step === "camera" ? "LIVE CAMERA · DOCUMENT SCAN" : "SCAN OR UPLOAD"}
          </span>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close camera modal"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="rounded-md bg-surface border border-recording/40 px-md py-sm">
            <p className="font-body text-body-sm text-recording text-pretty">{error}</p>
          </div>
        )}

        {step === "choose" ? (
          <div className="flex flex-col gap-sm">
            <button
              type="button"
              disabled={isStarting}
              onClick={() => void startCamera(facingMode)}
              className="w-full rounded-card bg-primary text-on-primary px-lg py-lg flex items-center gap-md text-left hover:opacity-90 active:scale-[0.99] transition-all duration-state-change disabled:opacity-60"
            >
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-on-primary/15 shrink-0">
                <Camera className="w-5 h-5" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-primary">
                  {isStarting ? "Opening Camera…" : "Open Camera"}
                </span>
                <span className="font-body text-body-sm text-on-primary/75">
                  Capture handwritten notes, whiteboards, or book pages live
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-card bg-surface-card text-on-surface border border-outline px-lg py-lg flex items-center gap-md text-left hover:bg-surface-subtle active:scale-[0.99] transition-all duration-state-change"
            >
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface-subtle text-on-surface shrink-0">
                <FolderOpen className="w-5 h-5" strokeWidth={1.75} />
              </span>
              <div className="flex flex-col gap-0.5">
                <span className="font-title text-title-md text-on-surface">
                  Select Existing File
                </span>
                <span className="font-body text-body-sm text-on-surface-muted">
                  Choose a photo or screenshot from your device
                </span>
              </div>
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-lg">
            <div className="relative w-full aspect-[4/3] rounded-card overflow-hidden bg-primary border border-outline">
              <video
                ref={videoRef}
                playsInline
                autoPlay
                muted
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex items-center justify-between gap-md">
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  setStep("choose");
                }}
                className="inline-flex items-center justify-center rounded-full px-lg py-sm font-label text-label-md text-on-surface-muted hover:text-on-surface hover:bg-surface-subtle transition-colors duration-state-change"
              >
                Back
              </button>

              <button
                type="button"
                onClick={handleCapture}
                aria-label="Capture photo"
                className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-primary text-on-primary border-4 border-outline hover:opacity-90 active:scale-95 transition-transform duration-state-change"
              >
                <Camera className="w-6 h-6" strokeWidth={1.75} />
              </button>

              {hasMultipleCameras ? (
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  aria-label="Switch camera"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-subtle text-on-surface border border-outline hover:bg-outline transition-colors duration-state-change"
                >
                  <RefreshCw className="w-5 h-5" strokeWidth={1.75} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Select existing file"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-surface-subtle text-on-surface border border-outline hover:bg-outline transition-colors duration-state-change"
                >
                  <FolderOpen className="w-5 h-5" strokeWidth={1.75} />
                </button>
              )}
            </div>
          </div>
        )}
      </section>
    </>
  );
}
