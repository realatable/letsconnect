import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { X, Camera as CameraIcon, Upload, Image, FlashlightOff as Flash } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTrial } from "@/hooks/use-trial";
import CameraInterface from "@/components/camera-interface";
import { processOCR } from "@/lib/ocr";
import { queryClient } from "@/lib/queryClient";
import type { OCRResult } from "@/types/contact";
import { qrDataToContact } from "@/lib/qr-parser";
import QrScanner from 'qr-scanner';

export default function Camera() {
  const [, setLocation] = useLocation();
  const [isProcessing, setIsProcessing] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const { toast } = useToast();
  const { hasFullAccess, scansRemaining } = useTrial();
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!hasFullAccess && scansRemaining <= 0) {
      toast({
        title: "Scan limit reached",
        description: "Upgrade to Pro for unlimited scans",
        variant: "destructive"
      });
      setLocation("/contacts");
    }
  }, [hasFullAccess, scansRemaining, setLocation, toast]);

  const handleCapture = async (imageData: string) => {
    setCapturedImage(imageData);
    setIsProcessing(true);

    try {
      const ocrResult = await processOCR(imageData);
      await saveContact(ocrResult);
    } catch (error) {
      console.error("OCR processing failed:", error);
      toast({
        title: "Processing failed",
        description: "Unable to extract text from the image. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleQRDetected = async (qrData: string) => {
    setIsProcessing(true);
    
    try {
      // If QR code contains a URL, try to fetch contact data from the webpage
      if (qrData.startsWith('http')) {
        try {
          const response = await fetch('/api/qr/fetch-content', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ url: qrData }),
          });

          if (response.ok) {
            const { extractedData, debug } = await response.json();
            await saveContactDirect(extractedData);
            
            // Check if we got meaningful contact data or just basic info
            const hasFullData = extractedData.email || extractedData.phone || extractedData.company;
            
            toast({
              title: "QR Contact imported!",
              description: hasFullData 
                ? `${extractedData.name} added with contact details`
                : `${extractedData.name} added - you can edit to add more details`,
            });
            
            setTimeout(() => {
              setLocation("/contacts");
            }, 1500);
            return;
          }
        } catch (fetchError) {
          console.log("Failed to fetch webpage content, using URL fallback:", fetchError);
        }
      }

      // Fallback to basic QR parsing if URL fetch fails
      const contactData = qrDataToContact(qrData);
      await saveContactDirect(contactData);
      
      toast({
        title: "QR Code processed!",
        description: `Contact "${contactData.name}" added successfully`,
      });
      
      setTimeout(() => {
        setLocation("/contacts");
      }, 1500);
      
    } catch (error) {
      console.error("QR processing failed:", error);
      toast({
        title: "QR processing failed",
        description: "Unable to process QR code data. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    
    try {
      // Convert file to data URL for processing
      const reader = new FileReader();
      reader.onload = async (e) => {
        const imageData = e.target?.result as string;
        
        // Check for QR codes first
        try {
          const qrResult = await QrScanner.scanImage(file);
          if (qrResult) {
            console.log("QR code detected in uploaded file:", qrResult);
            
            // If QR code contains meaningful contact data (vCard format or contact URL), use it
            if (qrResult.startsWith('BEGIN:VCARD') || qrResult.includes('contact') || qrResult.includes('mailto:')) {
              setIsProcessing(false);
              handleQRDetected(qrResult);
              return;
            } else {
              // QR code is present but not contact-related (like a meeting link)
              // Continue with OCR to extract the actual business card text
              console.log("QR code found but not contact-related, also running OCR for business card text");
            }
          }
        } catch (qrError) {
          console.log("No QR code found in uploaded file, proceeding with OCR:", qrError);
        }

        // Always run OCR for business card text extraction
        handleCapture(imageData);
      };
      reader.readAsDataURL(file);
      
    } catch (error) {
      console.error("File upload processing failed:", error);
      setIsProcessing(false);
      toast({
        title: "Upload failed",
        description: "Unable to process the uploaded image. Please try again.",
        variant: "destructive"
      });
    }
  };

  const saveContact = async (ocrResult: OCRResult) => {
    try {
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...ocrResult.extractedData,
          rawOcrData: { text: ocrResult.rawText },
          ocrConfidence: ocrResult.confidence
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to save contact');
      }

      const savedContact = await response.json();
      
      // Invalidate contacts cache
      queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
      
      toast({
        title: "Contact saved!",
        description: `${savedContact.name || 'Contact'} has been added to your contacts`,
      });
      
      // Navigate to contacts page
      setTimeout(() => {
        setLocation("/contacts");
      }, 1500);
      
    } catch (error) {
      console.error("Failed to save contact:", error);
      throw error;
    }
  };

  const saveContactDirect = async (contactData: any) => {
    try {
      const response = await fetch('/api/contacts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(contactData),
      });

      if (!response.ok) {
        throw new Error('Failed to save contact');
      }

      const savedContact = await response.json();
      
      // Invalidate contacts cache
      queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
      
      return savedContact;
      
    } catch (error) {
      console.error("Failed to save contact:", error);
      throw error;
    }
  };

  return (
    <div className="min-h-screen bg-background relative">
      {/* Processing Overlay */}
      {isProcessing && (
        <div className="fixed inset-0 bg-background/80 flex items-center justify-center z-50">
          <div className="bg-card p-8 rounded-xl text-center max-w-sm mx-4 border border-border shadow-2xl">
            <div className="animate-spin w-12 h-12 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
            <h3 className="font-oswald text-lg font-semibold text-gray-900 mb-2">
              Processing Business Card
            </h3>
            <p className="text-gray-700 text-sm">
              Extracting contact information...
            </p>
          </div>
        </div>
      )}

      {/* Camera Interface */}
      <CameraInterface onCapture={handleCapture} onQRDetected={handleQRDetected} />

      {/* Top Controls */}
      <div className="absolute top-4 left-4 right-4 flex justify-between items-center z-10">
        <Button
          variant="ghost"
          size="sm"
          className="bg-black/50 text-white hover:bg-black/70 p-3 rounded-full"
          onClick={() => setLocation("/contacts")}
        >
          <X className="h-5 w-5" />
        </Button>
        
        <div className="text-white text-sm bg-black/50 px-3 py-1 rounded-full">
          {hasFullAccess ? "Unlimited" : `${scansRemaining} scans left`}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="absolute bottom-8 left-0 right-0 flex justify-center items-center space-x-6 z-10">
        {/* File Upload */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            className="bg-black/50 text-white hover:bg-black/70 p-4 rounded-full"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-5 w-5" />
          </Button>
          <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap">
            <span className="bg-black/50 text-white px-2 py-1 rounded text-xs">
              Upload
            </span>
          </div>
        </div>

        {/* Main Capture Button - handled by CameraInterface */}
        <div className="w-16 h-16" /> {/* Placeholder for camera button */}

        {/* Gallery/Recent */}
        <div className="relative">
          <Button
            variant="ghost"
            size="sm"
            className="bg-black/50 text-white hover:bg-black/70 p-4 rounded-full"
            onClick={() => setLocation("/contacts")}
          >
            <Image className="h-5 w-5" />
          </Button>
          <div className="absolute -bottom-8 left-1/2 transform -translate-x-1/2 whitespace-nowrap">
            <span className="bg-black/50 text-white px-2 py-1 rounded text-xs">
              Gallery
            </span>
          </div>
        </div>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFileUpload}
        className="hidden"
      />
    </div>
  );
}
