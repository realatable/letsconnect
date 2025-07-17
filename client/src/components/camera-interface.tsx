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
    <div className="relative w-full h-screen bg-background flex flex-col">
      {/* Top Section - Camera Viewfinder */}
      <div className="flex-1 relative bg-background">
        {/* Video Stream */}
        {isStreamActive && (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
        )}
        
        {/* Fallback background when camera is not active */}
        {!isStreamActive && (
          <div className="w-full h-full bg-background flex items-center justify-center">
            <div className="text-center">
              <Camera className="h-16 w-16 text-primary mx-auto mb-4" />
              <p className="text-foreground font-oswald">Initializing camera...</p>
            </div>
          </div>
        )}

        {/* Camera Overlay - Viewfinder Frame */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative flex flex-col items-center">
            {/* Clean viewfinder frame - vertical/portrait orientation */}
            <div className="w-64 h-80 border-4 border-primary rounded-xl bg-transparent relative shadow-2xl">
              {/* Corner brackets for business card alignment */}
              <div className="absolute -top-2 -left-2 w-8 h-8 border-t-4 border-l-4 border-primary rounded-tl-xl"></div>
              <div className="absolute -top-2 -right-2 w-8 h-8 border-t-4 border-r-4 border-primary rounded-tr-xl"></div>
              <div className="absolute -bottom-2 -left-2 w-8 h-8 border-b-4 border-l-4 border-primary rounded-bl-xl"></div>
              <div className="absolute -bottom-2 -right-2 w-8 h-8 border-b-4 border-r-4 border-primary rounded-br-xl"></div>
            </div>
            
            {/* Clean instruction text - centered */}
            <div className="mt-6 text-center">
              <span className="bg-background/90 text-foreground px-6 py-2 rounded-full text-sm font-oswald font-medium border border-primary/20 shadow-lg">
                Position business card in frame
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
      </div>

      {/* Bottom Section - Controls Area */}
      <div className="h-32 bg-primary flex items-center justify-center relative">
        {/* Golden Capture Button - centered in controls area */}
        <button
          onClick={capturePhoto}
          disabled={!isStreamActive}
          className="w-20 h-20 bg-accent rounded-full border-4 border-accent-foreground disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 transition-all duration-200 active:scale-95 shadow-xl"
        >
          <div className="w-full h-full bg-accent rounded-full flex items-center justify-center">
            <div className="w-14 h-14 bg-accent-foreground/20 rounded-full flex items-center justify-center">
              <Camera className="h-6 w-6 text-accent-foreground" />
            </div>
          </div>
        </button>
      </div>

      {/* Hidden canvas for capture */}
      <canvas
        ref={canvasRef}
        className="hidden"
      />
    </div>
  );
}
