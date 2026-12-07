"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  onCapture: (payload: {
    dataUrl: string;
    width: number;
    height: number;
  }) => void;
  disabled?: boolean;
};

export function CameraCapture({ onCapture, disabled }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");

  useEffect(() => {
    let cancelled = false;

    async function start() {
      setError(null);
      setReady(false);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("This browser does not support camera capture. Use Chrome/Safari/Firefox on HTTPS.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setReady(true);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : "Camera permission denied";
        setError(
          `${message}. Grant camera access, then reload. HTTPS is required outside localhost.`,
        );
      }
    }

    void start();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [facingMode]);

  function capture() {
    const video = videoRef.current;
    if (!video || !ready) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 140);
    onCapture({ dataUrl, width, height });
  }

  return (
    <div className="stack">
      <div className="video-wrap">
        <video ref={videoRef} playsInline muted autoPlay />
        {!ready && !error ? <div className="cam-fallback">Starting camera…</div> : null}
        {error ? <div className="cam-fallback">{error}</div> : null}
        <div className={`capture-flash${flash ? " on" : ""}`} aria-hidden />
      </div>
      <div className="btn-row">
        <button className="primary" type="button" onClick={capture} disabled={disabled || !ready}>
          Capture frame
        </button>
        <button
          className="ghost"
          type="button"
          onClick={() => setFacingMode((m) => (m === "environment" ? "user" : "environment"))}
        >
          Flip camera
        </button>
      </div>
      <p className="help">
        Live browser camera — frames are sealed with SHA-256 + timestamp when you capture. No canned
        fixture images.
      </p>
    </div>
  );
}
