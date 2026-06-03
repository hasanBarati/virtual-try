"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export default function CameraNailTryOn() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [handLandmarker, setHandLandmarker] = useState<HandLandmarker | null>(
    null,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [selectedDesign, setSelectedDesign] = useState<HTMLImageElement | null>(
    null,
  );
  const [cameraAvailable, setCameraAvailable] = useState(false); // فعال فقط بعد از کلیک
  const [showUpload, setShowUpload] = useState(false); // اگر دوربین خطا داد آپلود نشون بده
  const [uploadedImage, setUploadedImage] = useState<HTMLImageElement | null>(
    null,
  );
  const [debugMsg, setDebugMsg] = useState("");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const animationFrameRef = useRef<number>(0);
  const handDetectionActive = useRef(false); // جلوگیری از اجرای چندباره loop

  // Load MediaPipe model (بدون تغییر)
  useEffect(() => {
    const loadModel = async () => {
      try {
        setDebugMsg("Loading MediaPipe...");
        const vision = await FilesetResolver.forVisionTasks("/wasm");
        const handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/models/hand_landmarker.task",
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        setHandLandmarker(handLandmarker);
        setIsLoading(false);
        setDebugMsg('Model loaded. Click "Start Demo" to begin.');
      } catch (error) {
        console.error("Model load error:", error);
        setDebugMsg("Model load failed. Check console.");
      }
    };
    loadModel();
  }, []);

  // Load design image OR fallback
  useEffect(() => {
    const img = new Image();
    img.src = "/designs/red_polish.png";
    img.onload = () => setSelectedDesign(img);
    img.onerror = () => {
      console.warn("Design image not found, using solid red fallback.");
      const fallbackCanvas = document.createElement("canvas");
      fallbackCanvas.width = 30;
      fallbackCanvas.height = 30;
      const fctx = fallbackCanvas.getContext("2d");
      if (fctx) {
        fctx.fillStyle = "#ff3366";
        fctx.beginPath();
        fctx.arc(15, 15, 14, 0, Math.PI * 2);
        fctx.fill();
      }
      const fallbackImg = new Image();
      fallbackImg.src = fallbackCanvas.toDataURL();
      fallbackImg.onload = () => setSelectedDesign(fallbackImg);
    };
  }, []);

  // تابع شروع دوربین – فقط با کلیک صدا زده می‌شود
  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setDebugMsg("Camera API not available. Upload an image instead.");
      setShowUpload(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: { ideal: "environment" }, },
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setCameraStream(stream);
        setCameraAvailable(true);
        setShowUpload(false);
        setDebugMsg("Camera on. Show your hand!");
      }
    } catch (error) {
      console.error("Camera error:", error);
      setDebugMsg(
        "Camera access denied or not found. Upload an image instead.",
      );
      setShowUpload(true);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (cameraStream) {
        cameraStream.getTracks().forEach((track) => track.stop());
      }
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [cameraStream]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const img = new Image();
    img.src = URL.createObjectURL(file);
    img.onload = () => {
      setUploadedImage(img);
      setDebugMsg("Photo uploaded. Detecting hand...");
    };
  };

  // Main detection & drawing loop
  useEffect(() => {
    if (!handLandmarker || !selectedDesign || isLoading) return;
    if (!cameraAvailable && !uploadedImage) return;

    if (handDetectionActive.current) return; // جلوگیری از loop تکراری
    handDetectionActive.current = true;

    const processFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      if (canvas.width !== 640) canvas.width = 640;
      if (canvas.height !== 480) canvas.height = 480;

      let detections = null;

      if (
        cameraAvailable &&
        videoRef.current &&
        videoRef.current.readyState >= 2
      ) {
        ctx.drawImage(
          videoRef.current,
          -50,
          0,
          canvas.width + 100,
          canvas.height,
        );
        detections = handLandmarker.detectForVideo(
          videoRef.current,
          performance.now(),
        );
      } else if (uploadedImage) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(uploadedImage, 0, 0, canvas.width, canvas.height);
        detections = handLandmarker.detect(uploadedImage);
      }

      if (detections?.landmarks && detections.landmarks.length > 0) {
        drawLandmarks(ctx, detections.landmarks, canvas, selectedDesign);
        setDebugMsg(`Detected ${detections.landmarks.length} hand(s)`);
      } else {
        setDebugMsg("No hand detected. Adjust lighting/position.");
      }

      animationFrameRef.current = requestAnimationFrame(processFrame);
    };

    processFrame();
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      handDetectionActive.current = false;
    };
  }, [
    handLandmarker,
    selectedDesign,
    isLoading,
    cameraAvailable,
    uploadedImage,
  ]);

  if (isLoading)
    return <div className="p-4">Loading hand detection model...</div>;

  return (
    <div className="relative w-full max-w-4xl mx-auto">
      {/* دکمه شروع (فقط وقتی دوربین و آپلود فعال نیست) */}
      {!cameraAvailable && !uploadedImage && !showUpload && (
        <div className="flex flex-col items-center gap-4 p-8">
          <button
            className="px-6 py-3 bg-purple-600 text-white text-lg rounded-full shadow-lg hover:bg-purple-700 transition"
            onClick={startCamera}
          >
            📷 Start Demo
          </button>
          <p className="text-gray-500 text-sm">or upload a photo:</p>
          <label className="px-6 py-3 bg-gray-600 text-white rounded-full cursor-pointer hover:bg-gray-700 transition">
            📁 Upload Hand Photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileUpload}
            />
          </label>
        </div>
      )}

      {/* نوار وضعیت */}
      {debugMsg && (
        <p className="text-sm text-gray-600 mb-2 text-center">{debugMsg}</p>
      )}

      {/* نمایش فریم دوربین (زنده) */}
      {/* {cameraAvailable && <video ref={videoRef} className="hidden" />} */}
      <video
        ref={videoRef}
        muted
        playsInline
        style={{
          position: "fixed",
          top: "-9999px",
          left: "-9999px",
          width: "1px",
          height: "1px",
          opacity: 0,
          pointerEvents: "none",
        }}
      />
      {/* حالت آپلود (وقتی دوربین خطا داد) */}
      {showUpload && (
        <div className="mb-4 p-4 bg-yellow-50 border border-yellow-200 rounded">
          <p className="text-center text-gray-700 mb-2">
            📷 Camera not available. Upload a photo of your hand instead.
          </p>
          <input
            type="file"
            accept="image/*"
            onChange={handleFileUpload}
            className="block mx-auto"
          />
        </div>
      )}

      {/* Canvas اصلی */}
      {(cameraAvailable || uploadedImage) && (
        <canvas
          ref={canvasRef}
          className="w-full h-auto border-2 border-gray-300 rounded-lg shadow-lg"
          style={{ maxWidth: "640px" }}
        />
      )}

      {/* دکمه‌های عمل */}
      {(cameraAvailable || uploadedImage) && (
        <div className="mt-4 flex gap-2 justify-center">
          <button
            className="px-4 py-2 bg-blue-600 text-white rounded"
            onClick={() => {
              const canvas = canvasRef.current;
              if (!canvas) return;
              const link = document.createElement("a");
              link.download = "nail-design.png";
              link.href = canvas.toDataURL("image/png");
              link.click();
            }}
          >
            📸 Capture
          </button>
          <button
            className="px-4 py-2 bg-gray-600 text-white rounded"
            onClick={() => {
              // طرح جدید fallback
              const newColor = "#ff66b2";
              const fallbackCanvas = document.createElement("canvas");
              fallbackCanvas.width = 30;
              fallbackCanvas.height = 30;
              const fctx = fallbackCanvas.getContext("2d");
              if (fctx) {
                fctx.fillStyle = newColor;
                fctx.beginPath();
                fctx.arc(15, 15, 14, 0, Math.PI * 2);
                fctx.fill();
              }
              const fallbackImg = new Image();
              fallbackImg.src = fallbackCanvas.toDataURL();
              fallbackImg.onload = () => setSelectedDesign(fallbackImg);
            }}
          >
            🎨 Pink Design
          </button>
        </div>
      )}
    </div>
  );
}

// تابع رسم طرح روی ناخن (بدون تغییر)
function drawLandmarks(
  ctx: CanvasRenderingContext2D,
  landmarks: NormalizedLandmark[][],
  canvas: HTMLCanvasElement,
  design: HTMLImageElement,
  debug = false, // برای دیدن ناحیه‌ای که طرح می‌افته
) {
  const W = canvas.width;
  const H = canvas.height;

  for (const handLandmarks of landmarks) {
    if (!handLandmarks || handLandmarks.length < 21) continue;

    const fingerPairs = [
      { tip: 4, dip: 3 },   // شست
      { tip: 8, dip: 7 },   // اشاره
      { tip: 12, dip: 11 }, // میانی
      { tip: 16, dip: 15 }, // انگشتری
      { tip: 20, dip: 19 }, // کوچک
    ];

    for (const { tip, dip } of fingerPairs) {
      const tipPoint = handLandmarks[tip];
      const dipPoint = handLandmarks[dip];
      if (!tipPoint || !dipPoint) continue;

      const tx = tipPoint.x * W;
      const ty = tipPoint.y * H;
      const dx = dipPoint.x * W;
      const dy = dipPoint.y * H;

      // زاویه از DIP به سمت TIP
      const angle = Math.atan2(ty - dy, tx - dx);
      const fingerLength = Math.hypot(tx - dx, ty - dy);

      // طول ناخن: فاصله‌ی DIP تا TIP × ۲.۵ (بیشتر از انگشت)
      const nailLength = fingerLength * 2.5;
      // عرض ناخن: نصف طول (قابل تنظیم)
      const nailWidth = nailLength * 0.5;

      // مرکز بیضی رو به سمت نوک ببریم (از DIP به TIP، ۸۰٪ جلوتر)
      const centerX = dx + (tx - dx) * 0.8;
      const centerY = dy + (ty - dy) * 0.8;

      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(angle + Math.PI / 2); // تصویر رو طوری بچرخون که ناخن از این زاویه دیده بشه

      // تعریف ناحیه‌ی برش (بیضی)
      ctx.beginPath();
      ctx.ellipse(0, 0, nailLength / 2, nailWidth / 2, 0, 0, Math.PI * 2);
      ctx.clip();

      // رسم تصویر
      ctx.drawImage(
        design,
        -nailLength / 2,
        -nailWidth / 2,
        nailLength,
        nailWidth,
      );

      // اگر debug فعال بود، دور بیضی خط بکش
      if (debug) {
        ctx.strokeStyle = 'red';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.restore();
    }
  }
}
