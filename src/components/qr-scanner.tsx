"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, ScanLine } from "lucide-react";

type DetectedCode = { rawValue: string };
type Detector = { detect: (source: HTMLVideoElement) => Promise<DetectedCode[]> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;

export default function QrScanner({ onScan }: { onScan: (value: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const scanningRef = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const [supported, setSupported] = useState(true);

  function stop() {
    scanningRef.current = false;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }

  async function start() {
    setError("");
    const DetectorClass = (window as unknown as { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
    if (!DetectorClass) {
      setSupported(false);
      setError("This browser cannot decode QR from camera. Use the manual token field below or try a current Chrome browser.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera access requires HTTPS or localhost. Use the manual token field below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      streamRef.current = stream;
      if (!videoRef.current) return;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new DetectorClass({ formats: ["qr_code"] });
      scanningRef.current = true;
      setScanning(true);
      const scanFrame = async () => {
        if (!scanningRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes[0]?.rawValue) {
            scanningRef.current = false;
            onScan(codes[0].rawValue);
            stop();
            return;
          }
        } catch {
          // A single frame can fail while autofocus settles; continue scanning.
        }
        if (scanningRef.current) frameRef.current = requestAnimationFrame(scanFrame);
      };
      frameRef.current = requestAnimationFrame(scanFrame);
    } catch (reason) {
      stop();
      setError(reason instanceof Error ? reason.message : "Camera permission was denied.");
    }
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="scanner-panel">
      {supported && <div className="scanner-video-wrap"><video ref={videoRef} className={scanning ? "scanner-video active" : "scanner-video"} playsInline muted aria-label="Camera QR scanner" />{scanning && <div className="scanner-overlay"><span className="scanner-corner top-left" /><span className="scanner-corner top-right" /><span className="scanner-corner bottom-left" /><span className="scanner-corner bottom-right" /><span className="scanner-beam" /></div>}{!scanning && <div className="scanner-placeholder"><ScanLine size={26} /><span>Camera scanner is off</span></div>}</div>}
      {error && <div className="form-error" role="status">{error}</div>}
      <button className="button button-outline scanner-button" type="button" onClick={scanning ? stop : start}>{scanning ? <CameraOff size={16} /> : <Camera size={16} />}{scanning ? "Stop camera" : "Start camera scan"}</button>
      <p className="scanner-hint">Camera scanning uses a secure browser API. If unavailable, paste the member’s QR token in the field below.</p>
    </div>
  );
}
