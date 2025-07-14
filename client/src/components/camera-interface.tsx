import { useRef, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, FlashlightOff as Flash } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface CameraInterfaceProps {
  onCapture: (imageData: string) => void;
}

export default function CameraInterface({ onCapture }: CameraInterfaceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isStreamActive, setIsStreamActive] = useState(false);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, []);

  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'environment', // Use back camera
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        }
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsStreamActive(true);

        // Check if device has flash
        const track = stream.getVideoTracks()[0];
        const capabilities = track.getCapabilities();
        setHasFlash(capabilities.torch === true);
      }
    } catch (error) {
      console.error("Camera access failed:", error);
      toast({
        title: "Camera access failed",
        description: "Please allow camera permissions or use the file upload option",
        variant: "destructive"
      });
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsStreamActive(false);
    }
  };

  const toggleFlash = async () => {
    if (!hasFlash || !videoRef.current?.srcObject) return;

    try {
      const stream = videoRef.current.srcObject as MediaStream;
      const track = stream.getVideoTracks()[0];
      await track.applyConstraints({
        advanced: [{ torch: !flashEnabled }]
      });
      setFlashEnabled(!flashEnabled);
    } catch (error) {
      console.error("Flash toggle failed:", error);
    }
  };

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Draw video frame to canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Convert to base64 image data
    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    onCapture(imageData);
  };

  return (
    <div className="relative w-full h-screen">
      {/* Video Stream */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-cover"
      />

      {/* Hidden canvas for capture */}
      <canvas
        ref={canvasRef}
        className="hidden"
      />

      {/* Camera Overlay */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <div className="relative">
          <div className="w-80 h-48 border-2 border-accent rounded-lg border-dashed"></div>
          <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap">
            <span className="bg-black/50 text-white px-3 py-1 rounded-full text-sm font-oswald">
              Align business card within frame
            </span>
          </div>
        </div>
      </div>

      {/* Flash Toggle */}
      {hasFlash && (
        <div className="absolute top-4 right-4">
          <Button
            variant="ghost"
            size="sm"
            className={`bg-black/50 text-white hover:bg-black/70 p-3 rounded-full ${
              flashEnabled ? 'bg-accent text-accent-foreground' : ''
            }`}
            onClick={toggleFlash}
          >
            <Flash className="h-5 w-5" />
          </Button>
        </div>
      )}

      {/* Capture Button */}
      <div className="absolute bottom-8 left-1/2 transform -translate-x-1/2">
        <Button
          size="lg"
          className="bg-accent hover:bg-accent/80 text-accent-foreground p-6 rounded-full shadow-lg transform hover:scale-105 transition-transform"
          onClick={capturePhoto}
          disabled={!isStreamActive}
        >
          <Camera className="h-8 w-8" />
        </Button>
      </div>
    </div>
  );
}
