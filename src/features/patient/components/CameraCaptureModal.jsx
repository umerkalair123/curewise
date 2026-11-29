import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  RefreshCw,
  RotateCcw,
  Video,
  X,
} from "lucide-react";
import Button from "@/shared/components/ui/Button.jsx";

export default function CameraCaptureModal({ isOpen, onClose, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [isLoadingCamera, setIsLoadingCamera] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState(null);
  const [capturedBlob, setCapturedBlob] = useState(null);

  // Clean up media stream helper
  const stopStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  };

  // Enumerate video devices
  const loadDevices = async () => {
    try {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = allDevices.filter(
        (device) => device.kind === "videoinput",
      );
      setDevices(videoDevices);
      if (videoDevices.length > 0 && !selectedDeviceId) {
        // Prefer back camera if available, otherwise first device
        const backCam = videoDevices.find((d) =>
          d.label.toLowerCase().includes("back"),
        );
        setSelectedDeviceId(backCam ? backCam.deviceId : videoDevices[0].deviceId);
      }
    } catch {
      // Ignore enumeration errors
    }
  };

  // Start camera stream
  const startCamera = async (deviceId) => {
    stopStream();
    setCameraError("");
    setIsLoadingCamera(true);

    if (!navigator?.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is not supported by your browser or environment. Please upload an image file instead.",
      );
      setIsLoadingCamera(false);
      return;
    }

    try {
      const constraints = {
        video: deviceId
          ? { deviceId: { exact: deviceId } }
          : {
              facingMode: { ideal: "environment" },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            },
        audio: false,
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        try {
          const playPromise = videoRef.current.play?.();
          if (playPromise && typeof playPromise.catch === "function") {
            playPromise.catch(() => {});
          }
        } catch {
          // Ignore synchronous throw in test/jsdom environments
        }
      }

      await loadDevices();
    } catch (err) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        setCameraError(
          "Camera permission was denied. Please allow camera access in your browser settings to scan prescriptions.",
        );
      } else if (
        err.name === "NotFoundError" ||
        err.name === "DevicesNotFoundError"
      ) {
        setCameraError(
          "No camera hardware was detected on your device. Please upload an image file instead.",
        );
      } else {
        setCameraError(
          `Unable to access camera: ${err.message || "Unknown error"}. You can upload an image file instead.`,
        );
      }
    } finally {
      setIsLoadingCamera(false);
    }
  };

  // Start camera when modal opens
  useEffect(() => {
    if (!isOpen) {
      stopStream();
      if (capturedPreview) {
        URL.revokeObjectURL(capturedPreview);
        setCapturedPreview(null);
        setCapturedBlob(null);
      }
      return;
    }

    setCapturedPreview(null);
    setCapturedBlob(null);
    startCamera(selectedDeviceId);

    return () => {
      stopStream();
    };
  }, [isOpen]);

  // Restart camera if selected device changes while active
  const handleDeviceChange = (e) => {
    const newDeviceId = e.target.value;
    setSelectedDeviceId(newDeviceId);
    if (!capturedPreview) {
      startCamera(newDeviceId);
    }
  };

  // Take photo from video stream
  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        setCapturedBlob(blob);
        setCapturedPreview(previewUrl);
        // Pause live video while reviewing
        stopStream();
      },
      "image/jpeg",
      0.95,
    );
  };

  // Retake photo
  const handleRetake = () => {
    if (capturedPreview) {
      URL.revokeObjectURL(capturedPreview);
      setCapturedPreview(null);
      setCapturedBlob(null);
    }
    startCamera(selectedDeviceId);
  };

  // Confirm photo usage
  const handleConfirm = () => {
    if (!capturedBlob) return;
    const filename = `prescription-camera-${Date.now()}.jpg`;
    const file = new File([capturedBlob], filename, { type: "image/jpeg" });
    onCapture(file);
    handleClose();
  };

  const handleClose = () => {
    stopStream();
    if (capturedPreview) {
      URL.revokeObjectURL(capturedPreview);
      setCapturedPreview(null);
      setCapturedBlob(null);
    }
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 px-4 py-6 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        aria-modal="true"
        className="app-card flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-slate-900 text-white shadow-2xl border border-slate-700"
        role="dialog"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/20 text-brand-400">
              <Camera className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-bold text-white">Capture Prescription</h2>
              <p className="text-xs text-slate-400">
                Align the prescription clearly inside the frame
              </p>
            </div>
          </div>
          <button
            aria-label="Close camera"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-800 hover:text-white"
            onClick={handleClose}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Viewfinder / Preview Body */}
        <div className="relative flex flex-1 flex-col items-center justify-center bg-black min-h-[320px] max-h-[60vh] overflow-hidden">
          {cameraError ? (
            <div className="flex flex-col items-center justify-center p-6 text-center max-w-md">
              <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-rose-500/20 text-rose-400">
                <AlertCircle className="h-6 w-6" />
              </span>
              <p className="font-semibold text-rose-300 mb-2">Camera Unavailable</p>
              <p className="text-xs text-slate-300 leading-relaxed mb-4">
                {cameraError}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => startCamera(selectedDeviceId)}
                icon={RefreshCw}
              >
                Try Again
              </Button>
            </div>
          ) : capturedPreview ? (
            /* Review captured photo */
            <div className="relative w-full h-full flex items-center justify-center bg-black">
              <img
                src={capturedPreview}
                alt="Captured prescription preview"
                className="max-h-[60vh] w-auto max-w-full object-contain"
              />
              <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md rounded-lg px-3 py-1 text-xs text-slate-200">
                Review Photo: Ensure text is sharp and readable
              </div>
            </div>
          ) : (
            /* Live Camera Stream */
            <div className="relative w-full h-full flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="max-h-[60vh] w-auto max-w-full object-contain"
              />

              {/* Viewfinder frame overlay */}
              <div className="pointer-events-none absolute inset-6 sm:inset-10 border-2 border-dashed border-brand-400/80 rounded-2xl flex flex-col justify-between p-3">
                <div className="flex justify-between">
                  <div className="w-4 h-4 border-t-2 border-l-2 border-brand-400" />
                  <div className="w-4 h-4 border-t-2 border-r-2 border-brand-400" />
                </div>
                <div className="text-center">
                  <span className="bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-xs font-medium text-brand-300">
                    Position prescription here
                  </span>
                </div>
                <div className="flex justify-between">
                  <div className="w-4 h-4 border-b-2 border-l-2 border-brand-400" />
                  <div className="w-4 h-4 border-b-2 border-r-2 border-brand-400" />
                </div>
              </div>

              {isLoadingCamera && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                  <RefreshCw className="h-8 w-8 animate-spin text-brand-400" />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-slate-900/90 px-6 py-4">
          {/* Device selector if multiple cameras exist */}
          <div className="flex items-center gap-2">
            {devices.length > 1 && !capturedPreview && (
              <select
                aria-label="Select camera"
                value={selectedDeviceId}
                onChange={handleDeviceChange}
                className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-slate-200 focus:border-brand-500 focus:outline-none"
              >
                {devices.map((device, index) => (
                  <option key={device.deviceId || index} value={device.deviceId}>
                    {device.label || `Camera ${index + 1}`}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2 ml-auto">
            {capturedPreview ? (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleRetake}
                  icon={RotateCcw}
                  className="bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700"
                >
                  Retake Photo
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleConfirm}
                  icon={Check}
                  className="bg-brand-600 hover:bg-brand-700 text-white"
                >
                  Use This Photo
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleClose}
                  className="bg-slate-800 text-slate-200 hover:bg-slate-700 border-slate-700"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleCapture}
                  disabled={isLoadingCamera || !!cameraError}
                  icon={Camera}
                  className="bg-brand-600 hover:bg-brand-700 text-white px-5"
                >
                  Capture Photo
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
