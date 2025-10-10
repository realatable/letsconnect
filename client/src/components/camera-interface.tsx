import { useRef, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, FlashlightOff as Flash, QrCode, Upload } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import QrScanner from "qr-scanner";

interface CameraInterfaceProps {
  onCapture: (imageData: string) => void;
  onQRDetected?: (data: string) => void;
  onUpload?: () => void;
}

export default function CameraInterface({ onCapture, onQRDetected, onUpload }: CameraInterfaceProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrScannerRef = useRef<QrScanner | null>(null);
  const [isStreamActive, setIsStreamActive] = useState(false);
  
  // Debug state changes
  useEffect(() => {
    console.log("isStreamActive changed to:", isStreamActive);
  }, [isStreamActive]);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [qrScanningEnabled, setQrScanningEnabled] = useState(true);
  const [qrDetected, setQrDetected] = useState<string | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    startCamera();
    
    // Backup activation - force enable after 3 seconds if still not active
    const backupTimer = setTimeout(() => {
      if (!isStreamActive) {
        console.log("Backup camera activation triggered - enabling button for upload mode");
        setIsStreamActive(true);
        toast({
          title: "Camera ready!",
          description: "Button enabled - use upload if camera not working",
        });
      }
    }, 3000);
    
    return () => {
      clearTimeout(backupTimer);
      stopCamera();
      stopQRScanner();
    };
  }, []); // Remove dependency to prevent infinite loop

  useEffect(() => {
    if (isStreamActive && qrScanningEnabled && videoRef.current) {
      startQRScanner();
    } else {
      stopQRScanner();
    }
  }, [isStreamActive, qrScanningEnabled]);

  const startCamera = async () => {
    try {
      console.log("Requesting camera access...");
      
      // First check if getUserMedia is supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        console.error("getUserMedia not supported");
        // Still try to activate the button for upload functionality
        setTimeout(() => setIsStreamActive(true), 1000);
        throw new Error("Camera not supported by this browser");
      }

      // Try back camera first, fallback to any camera
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'environment', // Use back camera
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        });
      } catch (backCameraError) {
        console.log("Back camera not available, trying any camera...");
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1920 },
            height: { ideal: 1080 }
          }
        });
      }

      if (videoRef.current) {
        console.log("Camera stream received, starting video...");
        videoRef.current.srcObject = stream;
        
        // Wait for the video to be ready and ensure it starts playing
        const video = videoRef.current;
        
        const onVideoReady = () => {
          console.log("Video ready check - width:", video.videoWidth, "height:", video.videoHeight, "readyState:", video.readyState);
          if (video.videoWidth > 0 && video.videoHeight > 0) {
            setIsStreamActive(true);
            console.log("Camera is now ACTIVE! Button should be clickable!");
            
            toast({
              title: "Camera ready!",
              description: "You can now scan business cards",
            });
          } else {
            console.log("Video not ready yet, dimensions are 0");
          }
        };
        
        // Set up multiple event listeners to catch when video is ready
        video.onloadedmetadata = onVideoReady;
        video.oncanplay = onVideoReady;
        video.onplaying = onVideoReady;
        video.onloadeddata = onVideoReady;
        
        try {
          await video.play();
          console.log("Video play started");
          
          // Multiple checks with delays to ensure we catch when video becomes ready
          setTimeout(onVideoReady, 100);
          setTimeout(onVideoReady, 500);
          setTimeout(onVideoReady, 1000);
        } catch (playError) {
          console.log("Video play error:", playError);
          // Force activation after play error with delay
          setTimeout(() => {
            console.log("Force activating camera after play error");
            setIsStreamActive(true);
            
            toast({
              title: "Camera ready!",
              description: "You can now scan business cards",
            });
          }, 1000);
        }

        // Check if device has flash
        const track = stream.getVideoTracks()[0];
        const capabilities = track.getCapabilities() as any;
        setHasFlash(capabilities.torch === true);
      }
    } catch (error) {
      console.error("Camera access failed:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error";
      
      // Enable the button anyway so user can at least use upload functionality
      console.log("Enabling camera button for upload functionality");
      setIsStreamActive(true);
      
      toast({
        title: "Camera access failed",
        description: `${errorMessage}. Using upload mode instead.`,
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

  const startQRScanner = () => {
    if (!videoRef.current || qrScannerRef.current) return;
    
    try {
      qrScannerRef.current = new QrScanner(
        videoRef.current,
        (result) => {
          setQrDetected(result.data);
          if (onQRDetected) {
            onQRDetected(result.data);
          }
          toast({
            title: "QR Code Detected!",
            description: "Processing contact information...",
          });
        },
        {
          returnDetailedScanResult: true,
          highlightScanRegion: true,
          highlightCodeOutline: true,
        }
      );
      
      qrScannerRef.current.start();
    } catch (error) {
      console.error("QR Scanner start failed:", error);
    }
  };

  const stopQRScanner = () => {
    if (qrScannerRef.current) {
      qrScannerRef.current.stop();
      qrScannerRef.current.destroy();
      qrScannerRef.current = null;
    }
  };

  const toggleQRScanning = () => {
    setQrScanningEnabled(!qrScanningEnabled);
    setQrDetected(null);
  };

  const toggleFlash = async () => {
    if (!hasFlash || !videoRef.current?.srcObject) return;

    try {
      const stream = videoRef.current.srcObject as MediaStream;
      const track = stream.getVideoTracks()[0];
      await track.applyConstraints({
        advanced: [{ torch: !flashEnabled } as any]
      });
      setFlashEnabled(!flashEnabled);
    } catch (error) {
      console.error("Flash toggle failed:", error);
    }
  };

  const capturePhoto = async () => {
    // If no video stream is available, trigger upload instead
    if (!videoRef.current?.srcObject || !canvasRef.current) {
      console.log("No video stream available, triggering upload instead");
      if (onUpload) {
        onUpload();
        return;
      } else {
        toast({
          title: "Camera not available",
          description: "Please use the upload button to select a business card image",
          variant: "destructive"
        });
        return;
      }
    }

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');

    if (!context) return;

    // Check if video has loaded and has dimensions
    if (video.videoWidth === 0 || video.videoHeight === 0) {
      console.log("Video dimensions not ready, triggering upload instead");
      if (onUpload) {
        onUpload();
      } else {
        toast({
          title: "Camera not ready",
          description: "Please use the upload button instead",
          variant: "destructive"
        });
      }
      return;
    }

    // Set canvas dimensions to match video
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Draw video frame to canvas
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Calculate ROI bounds from the teal viewfinder frame
    // The frame is w-64 (256px) x 160px centered on screen
    // We need to map these screen coordinates to canvas coordinates
    const videoElement = videoRef.current;
    const videoRect = videoElement.getBoundingClientRect();
    
    // Frame dimensions in screen pixels (w-64 = 16rem = 256px, height = 160px)
    const frameWidthPx = 256;
    const frameHeightPx = 160;
    
    // Calculate scale factors
    const scaleX = canvas.width / videoRect.width;
    const scaleY = canvas.height / videoRect.height;
    
    // Center of video in screen coordinates
    const centerX = videoRect.width / 2;
    const centerY = videoRect.height / 2;
    
    // ROI bounds in screen coordinates
    const roiScreenX = centerX - (frameWidthPx / 2);
    const roiScreenY = centerY - (frameHeightPx / 2);
    
    // Convert to canvas coordinates
    const roiBounds = {
      x: Math.max(0, roiScreenX * scaleX),
      y: Math.max(0, roiScreenY * scaleY),
      width: Math.min(frameWidthPx * scaleX, canvas.width),
      height: Math.min(frameHeightPx * scaleY, canvas.height)
    };
    
    console.log('📐 ROI bounds calculated:', roiBounds);
    
    // Convert to base64 image data
    const imageData = canvas.toDataURL('image/jpeg', 0.8);
    
    // Pass both image data and ROI bounds to camera.tsx via a data attribute
    // We'll modify onCapture to accept ROI bounds
    const captureData = {
      imageData,
      roiBounds
    };
    
    // Store ROI in a way that camera.tsx can access it
    (window as any).__lastCaptureROI = roiBounds;
    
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
          <div className="w-full h-full bg-background flex items-center justify-center relative">
            {/* Instructions positioned above the frame */}
            <div className="absolute top-20 left-4 right-4 text-center z-10">
              <p className="text-sm text-foreground font-medium mb-1">Camera Loading...</p>
              <p className="text-xs text-muted-foreground">Please allow camera permissions when prompted</p>
              <p className="text-xs text-muted-foreground">Or use the upload button below</p>
            </div>
          </div>
        )}

        {/* Camera Overlay - Viewfinder Frame */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="relative flex flex-col items-center">
            {/* Clean viewfinder frame - business card size */}
            <div 
              className={`w-64 border-4 rounded-xl bg-transparent relative shadow-2xl ${
                qrDetected ? 'border-green-500' : 'border-primary'
              }`}
              style={{ height: '160px' }}
            >
              {/* Camera icon centered in frame when camera is not active */}
              {!isStreamActive && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Camera className="h-16 w-16 text-accent" />
                </div>
              )}
              {/* Corner brackets for business card alignment */}
              <div className={`absolute -top-2 -left-2 w-8 h-8 border-t-4 border-l-4 rounded-tl-xl ${
                qrDetected ? 'border-green-500' : 'border-primary'
              }`}></div>
              <div className={`absolute -top-2 -right-2 w-8 h-8 border-t-4 border-r-4 rounded-tr-xl ${
                qrDetected ? 'border-green-500' : 'border-primary'
              }`}></div>
              <div className={`absolute -bottom-2 -left-2 w-8 h-8 border-b-4 border-l-4 rounded-bl-xl ${
                qrDetected ? 'border-green-500' : 'border-primary'
              }`}></div>
              <div className={`absolute -bottom-2 -right-2 w-8 h-8 border-b-4 border-r-4 rounded-br-xl ${
                qrDetected ? 'border-green-500' : 'border-primary'
              }`}></div>
              
              {/* QR Detection Indicator */}
              {qrDetected && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-green-500/20 rounded-lg p-4 text-center">
                    <QrCode className="h-8 w-8 text-green-500 mx-auto mb-2" />
                    <p className="text-green-500 font-oswald font-medium text-sm">QR Detected!</p>
                  </div>
                </div>
              )}
            </div>
            
            {/* Clean instruction text - centered */}
            <div className="mt-6 text-center">
              <span className="bg-background/90 text-foreground px-6 py-2 rounded-full text-sm font-oswald font-medium border border-primary/20 shadow-lg">
                {qrDetected ? "Processing QR code..." : qrScanningEnabled ? "Scan QR code or business card" : "Position business card in frame"}
              </span>
            </div>
          </div>
        </div>

        {/* Top Controls */}
        <div className="absolute top-4 left-4 right-4 flex justify-between items-center">
          {/* QR Toggle */}
          <Button
            variant="ghost"
            size="sm"
            className={`bg-black/50 text-white hover:bg-black/70 p-3 rounded-full ${
              qrScanningEnabled ? 'bg-accent text-accent-foreground' : ''
            }`}
            onClick={toggleQRScanning}
          >
            <QrCode className="h-5 w-5" />
          </Button>
          
          {/* Flash Toggle */}
          {hasFlash && (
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
          )}
        </div>
      </div>

      {/* Bottom Section - Controls Area */}
      <div className="h-32 bg-primary flex items-center justify-center relative">
        <div className="flex items-center space-x-6">
          {/* Upload Button - positioned next to camera button */}
          {onUpload && (
            <div className="relative">
              <Button
                variant="ghost"
                size="sm"
                className="bg-black/50 text-white hover:bg-black/70 p-4 rounded-full"
                onClick={onUpload}
                title="Upload Business Card Image"
              >
                <Upload className="h-5 w-5" />
              </Button>
              <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap">
                <span className="text-xs text-white/80 bg-black/50 px-2 py-1 rounded">Choose Photo</span>
              </div>
            </div>
          )}

          {/* Golden Capture Button - centered in controls area */}
          <button
            onClick={() => {
              console.log("Camera button clicked! isStreamActive:", isStreamActive);
              capturePhoto();
            }}
            disabled={!isStreamActive}
            className={`w-20 h-20 rounded-full border-4 border-white transition-all duration-200 shadow-xl ${
              isStreamActive 
                ? 'bg-accent hover:scale-105 active:scale-95 cursor-pointer' 
                : 'bg-gray-400 opacity-50 cursor-not-allowed'
            }`}
            title={isStreamActive ? "Take photo" : `Waiting for camera... (Active: ${isStreamActive})`}
          >
            <div className="w-full h-full rounded-full flex items-center justify-center">
              <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
                <Camera className="h-6 w-6 text-white" />
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Hidden canvas for capture */}
      <canvas
        ref={canvasRef}
        className="hidden"
      />
    </div>
  );
}
