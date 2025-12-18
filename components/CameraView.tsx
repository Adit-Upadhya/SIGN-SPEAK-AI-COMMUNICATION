
import React, { useRef, useEffect, useState, useImperativeHandle, forwardRef } from 'react';

interface CameraViewProps {
  onCapture: (base64: string) => void;
  isProcessing: boolean;
}

export interface CameraHandle {
  captureFrame: () => void;
}

const CameraView = forwardRef<CameraHandle, CameraViewProps>(({ onCapture, isProcessing }, ref) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCamera = async () => {
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setError(null);
    } catch (err) {
      console.error("Error accessing camera:", err);
      setError("Unable to access camera. Please ensure permissions are granted.");
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const captureFrame = () => {
    if (videoRef.current && canvasRef.current && !isProcessing) {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      
      // Maintain aspect ratio
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      
      const ctx = canvas.getContext('2d');
      if (ctx) {
        // Draw the current video frame
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        const base64 = dataUrl.split(',')[1];
        onCapture(base64);
      }
    }
  };

  useImperativeHandle(ref, () => ({
    captureFrame
  }));

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="relative aspect-video bg-black rounded-[2rem] overflow-hidden shadow-2xl border-8 border-white ring-1 ring-gray-200 group">
        {error ? (
          <div className="absolute inset-0 flex items-center justify-center text-white p-6 text-center bg-gray-900">
            <p className="font-medium">{error}</p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover scale-x-[-1]"
            />
            
            {/* Overlay indicators */}
            <div className="absolute top-4 left-4 flex gap-2">
              <div className="px-3 py-1 bg-black/40 backdrop-blur-md rounded-full border border-white/20 flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></div>
                <span className="text-[10px] font-black text-white uppercase tracking-widest">Live</span>
              </div>
            </div>

            {isProcessing && (
              <div className="absolute inset-0 bg-black/40 backdrop-blur-md flex items-center justify-center transition-all">
                <div className="flex flex-col items-center gap-4">
                  <div className="relative">
                    <div className="w-16 h-16 border-4 border-white/20 rounded-full"></div>
                    <div className="absolute inset-0 w-16 h-16 border-4 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
                  </div>
                  <span className="text-white font-black text-xs uppercase tracking-[0.3em] animate-pulse">Analyzing...</span>
                </div>
              </div>
            )}
          </>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
});

export default CameraView;
