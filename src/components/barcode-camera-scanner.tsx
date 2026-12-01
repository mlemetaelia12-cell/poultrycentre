"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorInstance = { detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]> };
type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance;

export function BarcodeCameraScanner({ onDetected, locale = "en" }: { onDetected: (value: string) => void; locale?: "en" | "sw" }) {
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    const video = videoRef.current;
    const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;

    async function start() {
      if (!video) return;
      if (!Detector) {
        setMessage(locale === "sw" ? "Browser hii haitumii camera barcode scanning. Tumia scanner ya kawaida au ingiza barcode." : "This browser does not support camera barcode scanning. Use a hardware scanner or enter the barcode.");
        setActive(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setMessage(locale === "sw" ? "Camera haipatikani. Hakikisha unatumia HTTPS." : "Camera access is unavailable. Make sure you are using HTTPS.");
        setActive(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (stopped) { stream.getTracks().forEach((track) => track.stop()); return; }
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"] });
        const scan = async () => {
          if (stopped || !video) return;
          try {
            const codes = await detector.detect(video);
            const value = codes[0]?.rawValue?.trim();
            if (value) {
              onDetected(value);
              setActive(false);
              setMessage(locale === "sw" ? "Barcode imepatikana na bidhaa imechaguliwa." : "Barcode detected and product selected.");
              return;
            }
          } catch { /* Continue scanning while the camera is active. */ }
          frame = requestAnimationFrame(scan);
        };
        frame = requestAnimationFrame(scan);
      } catch {
        setMessage(locale === "sw" ? "Imeshindikana kufungua camera. Ruhusu camera kwenye browser." : "Could not open the camera. Allow camera access in your browser.");
        setActive(false);
      }
    }
    void start();
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      if (video) video.srcObject = null;
    };
  }, [active, locale, onDetected]);

  return <div className="mt-2">
    <button type="button" onClick={() => { setMessage(""); setActive((value) => !value); }} className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-forest-200 px-3 text-[11px] font-semibold text-forest-700 hover:bg-forest-50">
      {active ? <CameraOff size={14}/> : <Camera size={14}/>}
      {active ? (locale === "sw" ? "Zima camera" : "Stop camera") : (locale === "sw" ? "Scan kwa camera" : "Scan with camera")}
    </button>
    {active && <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-black"><video ref={videoRef} muted playsInline className="max-h-52 w-full object-cover"/></div>}
    {message && <p role="status" className="mt-2 text-[11px] text-slate-500">{message}</p>}
  </div>;
}
