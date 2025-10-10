import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { X, Camera as CameraIcon, Upload, Image, FlashlightOff as Flash, AlertTriangle, CreditCard } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTrial } from "@/hooks/use-trial";
import { useQuery } from "@tanstack/react-query";
import CameraInterface from "@/components/camera-interface";
import { processOCR, extractContactFields } from "@/lib/ocr";
import { normalizeCardImage } from "@/lib/ocr-normalizer";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { OCRResult } from "@/types/contact";
import { qrDataToContact } from "@/lib/qr-parser";
import QrScanner from 'qr-scanner';
import MeetingLocationDialog from "@/components/meeting-location-dialog";
import { offlineContactManager } from "@/lib/offline-contacts";

interface CreditsBalance {
  balance: number;
}

export default function Camera() {
  const [, setLocation] = useLocation();
  const [isProcessing, setIsProcessing] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [showMeetingDialog, setShowMeetingDialog] = useState(false);
  const [pendingContact, setPendingContact] = useState<any>(null);
  const { toast } = useToast();
  const { hasFullAccess, scansRemaining } = useTrial();
  
  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/billing/balance'],
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (balance && balance.balance <= 0) {
      toast({
        title: "No credits remaining",
        description: "Purchase credit packs to continue scanning",
        variant: "destructive",
        action: (
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setLocation("/billing")}
            className="text-xs"
            data-testid="button-buy-credits"
          >
            <CreditCard className="h-4 w-4 mr-1" />
            Buy Credits
          </Button>
        )
      });
      setLocation("/contacts");
    }
  }, [balance, setLocation, toast]);

  const handleCapture = async (imageData: string) => {
    // Check credits before processing
    if (balance && balance.balance <= 0) {
      toast({
        title: "No credits remaining",
        description: "Purchase credit packs to continue scanning",
        variant: "destructive",
        action: (
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setLocation("/billing")}
            className="text-xs"
            data-testid="button-buy-credits"
          >
            <CreditCard className="h-4 w-4 mr-1" />
            Buy Credits
          </Button>
        )
      });
      setLocation("/billing");
      return;
    }

    setCapturedImage(imageData);
    setIsProcessing(true);

    try {
      // Get ROI bounds from the camera interface (stored in window global)
      const roiBounds = (window as any).__lastCaptureROI;
      
      // Convert base64 to blob for normalization
      const base64Data = imageData.split(',')[1];
      const byteCharacters = atob(base64Data);
      const byteNumbers = new Array(byteCharacters.length);
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i);
      }
      const byteArray = new Uint8Array(byteNumbers);
      const blob = new Blob([byteArray], { type: 'image/jpeg' });
      
      // Normalize the image with ROI bounds from camera
      console.log('📸 Camera capture: Normalizing with ROI bounds', roiBounds);
      const normalized = await normalizeCardImage(blob, roiBounds, 'camera');
      
      // Convert normalized blob back to base64 for OCR
      const reader = new FileReader();
      const normalizedImageData = await new Promise<string>((resolve) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.readAsDataURL(normalized.blob);
      });
      
      // Telemetry: Log OCR input details (no images, text only)
      console.log('📊 OCR Telemetry (Camera):', {
        source: 'camera',
        normalizedSize: { width: normalized.width, height: normalized.height },
        rotationApplied: normalized.rotationApplied
      });
      
      console.log("Processing online with hybrid OCR (normalized image)");
      const ocrResult = await processOCR(normalizedImageData);
      
      // Telemetry: Log OCR output details
      console.log('📊 OCR Telemetry (Results):', {
        chosenName: ocrResult.extractedData?.name || 'NOT FOUND',
        avgConf: ocrResult.confidence,
        method: ocrResult.method,
        fallbackUsed: ocrResult.fallbackUsed
      });
      
      // Show feedback if Cloud Vision was used
      if (ocrResult.fallbackUsed) {
        toast({
          title: "Enhanced OCR used",
          description: `Improved accuracy with cloud processing (${ocrResult.method})`,
          variant: "default"
        });
      }
      
      // Show meeting location dialog before saving
      setPendingContact({
        type: 'ocr',
        data: ocrResult
      });
      setShowMeetingDialog(true);
    } catch (error: any) {
      console.error("OCR processing failed:", error);
      
      // Handle 402 no credits error specifically
      if (error?.status === 402 || error?.message?.includes('no_credits')) {
        toast({
          title: "No credits remaining",
          description: "Purchase credit packs to continue scanning",
          variant: "destructive",
          action: (
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setLocation("/billing")}
              className="text-xs"
              data-testid="button-buy-credits"
            >
              <CreditCard className="h-4 w-4 mr-1" />
              Buy Credits
            </Button>
          )
        });
        setLocation("/billing");
        return;
      }
      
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
    // Check credits before processing
    if (balance && balance.balance <= 0) {
      toast({
        title: "No credits remaining",
        description: "Purchase credit packs to continue scanning",
        variant: "destructive"
      });
      setLocation("/billing");
      return;
    }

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
            
            // Show meeting location dialog before saving
            setPendingContact({
              type: 'qr_url',
              data: extractedData
            });
            setShowMeetingDialog(true);
            setIsProcessing(false);
            return;
          }
        } catch (fetchError) {
          console.log("Failed to fetch webpage content, using URL fallback:", fetchError);
        }
      }

      // Fallback to basic QR parsing if URL fetch fails
      const contactData = qrDataToContact(qrData);
      
      // Show meeting location dialog before saving
      setPendingContact({
        type: 'qr',
        data: contactData
      });
      setShowMeetingDialog(true);
      setIsProcessing(false);
      return;
      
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
      console.log('📤 Upload: Normalizing uploaded file before OCR');
      
      // Normalize the uploaded file (no ROI bounds for uploads - use full image)
      const normalized = await normalizeCardImage(file, undefined, 'upload');
      
      // Convert normalized blob to base64 for OCR
      const reader = new FileReader();
      const normalizedImageData = await new Promise<string>((resolve, reject) => {
        reader.onloadend = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(normalized.blob);
      });
      
      // Telemetry: Log OCR input details (no images, text only)
      console.log('📊 OCR Telemetry (Upload):', {
        source: 'upload',
        normalizedSize: { width: normalized.width, height: normalized.height },
        rotationApplied: normalized.rotationApplied
      });
      
      console.log('✅ Upload file normalized, processing with OCR');
      const ocrResult = await processOCR(normalizedImageData);
      
      // Telemetry: Log OCR output details
      console.log('📊 OCR Telemetry (Results):', {
        chosenName: ocrResult.extractedData?.name || 'NOT FOUND',
        avgConf: ocrResult.confidence,
        method: ocrResult.method,
        fallbackUsed: ocrResult.fallbackUsed
      });
      
      // Show feedback if Cloud Vision was used
      if (ocrResult.fallbackUsed) {
        toast({
          title: "Enhanced OCR used",
          description: `Improved accuracy with cloud processing (${ocrResult.method})`,
          variant: "default"
        });
      }
      
      // Show meeting location dialog before saving
      setPendingContact({
        type: 'ocr',
        data: ocrResult
      });
      setShowMeetingDialog(true);
      setIsProcessing(false);
      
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

  const saveContact = async (ocrResult: OCRResult, meetingLocation?: string) => {
    try {
      console.log("Attempting to save contact:", {
        ...ocrResult.extractedData,
        meetingLocation: meetingLocation || undefined,
        rawOcrData: { text: ocrResult.rawText },
        ocrConfidence: ocrResult.confidence
      });

      // Optimistic UI update: add contact to cache immediately
      const optimisticContact = {
        id: Date.now(), // temporary ID
        ...ocrResult.extractedData,
        meetingLocation: meetingLocation || undefined,
        rawOcrData: { text: ocrResult.rawText },
        ocrConfidence: ocrResult.confidence,
        createdAt: new Date().toISOString(),
      };
      
      const previousContacts = queryClient.getQueryData(['/api/contacts']) as any[] | undefined;
      if (previousContacts) {
        queryClient.setQueryData(['/api/contacts'], [optimisticContact, ...previousContacts]);
      }

      const response = await apiRequest('POST', '/api/contacts', {
        ...ocrResult.extractedData,
        meetingLocation: meetingLocation || undefined,
        rawOcrData: { text: ocrResult.rawText },
        ocrConfidence: ocrResult.confidence
      });

      const savedContact = await response.json();
      
      // Force comprehensive cache refresh for production reliability - invalidate ALL contact queries
      await queryClient.invalidateQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      await queryClient.refetchQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      await queryClient.removeQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      
      await queryClient.invalidateQueries({ queryKey: ['/api/billing/balance'] });
      await queryClient.refetchQueries({ queryKey: ['/api/billing/balance'] });
      
      toast({
        title: "Contact saved!",
        description: `${savedContact.name || 'Contact'} has been added to your contacts`,
      });
      
      console.log("✅ OCR Contact saved successfully:", savedContact);
      
      // Navigate to contacts page with slight delay for toast visibility
      setTimeout(() => {
        setLocation("/contacts");
      }, 1000);
      
    } catch (error) {
      console.error("Failed to save contact:", error);
      throw error;
    }
  };

  const saveContactDirect = async (contactData: any, meetingLocation?: string) => {
    try {
      console.log("Attempting to save direct contact:", {
        ...contactData,
        meetingLocation: meetingLocation || undefined
      });

      // Optimistic UI update: add contact to cache immediately
      const optimisticContact = {
        id: Date.now(), // temporary ID
        ...contactData,
        meetingLocation: meetingLocation || undefined,
        createdAt: new Date().toISOString(),
      };
      
      const previousContacts = queryClient.getQueryData(['/api/contacts']) as any[] | undefined;
      if (previousContacts) {
        queryClient.setQueryData(['/api/contacts'], [optimisticContact, ...previousContacts]);
      }

      const response = await apiRequest('POST', '/api/contacts', {
        ...contactData,
        meetingLocation: meetingLocation || undefined
      });

      const savedContact = await response.json();
      
      // Force comprehensive cache refresh for production reliability - invalidate ALL contact queries
      await queryClient.invalidateQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      await queryClient.refetchQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      await queryClient.removeQueries({ 
        predicate: (query) => query.queryKey[0] === '/api/contacts'
      });
      
      await queryClient.invalidateQueries({ queryKey: ['/api/billing/balance'] });
      await queryClient.refetchQueries({ queryKey: ['/api/billing/balance'] });
      
      toast({
        title: "Contact saved!",
        description: `${savedContact.name || 'Contact'} has been added to your contacts`,
      });
      
      console.log("✅ Direct Contact saved successfully:", savedContact);
      
      return savedContact;
      
    } catch (error) {
      console.error("Failed to save contact:", error);
      throw error;
    }
  };

  const handleMeetingLocationSubmit = async (meetingLocation: string) => {
    if (!pendingContact) {
      console.log("❌ No pendingContact, returning early");
      return;
    }

    setIsProcessing(true);
    
    try {
      if (pendingContact.type === 'offline') {
        // Store offline contact
        const offlineId = offlineContactManager.storeOfflineContact(
          pendingContact.data,
          pendingContact.imageData,
          meetingLocation
        );
        
        toast({
          title: "Contact saved offline",
          description: "Your card will sync and get enhanced data when you're back online.",
        });

        // Navigate to contacts page
        setTimeout(() => {
          setLocation("/contacts");
        }, 1500);
      } else if (pendingContact.type === 'ocr') {
        await saveContact(pendingContact.data, meetingLocation);
      } else if (pendingContact.type === 'qr' || pendingContact.type === 'qr_url') {
        await saveContactDirect(pendingContact.data, meetingLocation);
        
        const contactData = pendingContact.data;
        const hasFullData = contactData.email || contactData.phone || contactData.company;
        
        toast({
          title: "Contact saved!",
          description: hasFullData 
            ? `${contactData.name} added with contact details`
            : `${contactData.name} added - you can edit to add more details`,
        });
        
        // Navigate to contacts page
        setTimeout(() => {
          setLocation("/contacts");
        }, 1500);
      }
    } catch (error) {
      console.error("Failed to save contact:", error);
      toast({
        title: "Save failed",
        description: "Unable to save contact. Please try again.",
        variant: "destructive"
      });
    } finally {
      setIsProcessing(false);
      setPendingContact(null);
      setShowMeetingDialog(false);
    }
  };

  // Show no credits state
  if (balance && balance.balance <= 0) {
    return (
      <div className="fixed inset-0 bg-black flex flex-col items-center justify-center">
        <div className="text-center p-8 max-w-sm">
          <div className="w-20 h-20 mx-auto mb-6 bg-gray-800 rounded-full flex items-center justify-center">
            <CreditCard className="h-10 w-10 text-gray-400" />
          </div>
          <h2 className="text-white text-xl font-bold mb-2">No Credits Remaining</h2>
          <p className="text-gray-300 text-sm mb-6">
            Purchase credit packs to continue scanning business cards
          </p>
          <div className="space-y-3">
            <Button
              onClick={() => setLocation("/billing")}
              className="w-full bg-primary hover:bg-primary/80"
            >
              <CreditCard className="mr-2 h-4 w-4" />
              Buy Credit Packs
            </Button>
            <Button
              variant="outline"
              onClick={() => setLocation("/contacts")}
              className="w-full bg-white/10 text-white border-white/20 hover:bg-white/20"
            >
              View My Contacts
            </Button>
          </div>
        </div>
      </div>
    );
  }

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

      {/* Low Credit Warning Banner */}
      {balance && balance.balance > 0 && balance.balance <= 3 && (
        <div className="absolute top-0 left-0 right-0 z-20 bg-orange-500 text-white p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-4 w-4" />
              <span className="text-sm font-medium">
                Only {balance.balance} {balance.balance === 1 ? 'scan' : 'scans'} remaining
              </span>
            </div>
            <Button
              size="sm"
              onClick={() => setLocation("/billing")}
              className="bg-white text-orange-500 hover:bg-gray-100 h-6 px-2 text-xs"
            >
              Buy More
            </Button>
          </div>
        </div>
      )}

      {/* Camera Interface */}
      <CameraInterface 
        onCapture={handleCapture} 
        onQRDetected={handleQRDetected} 
        onUpload={() => fileInputRef.current?.click()}
      />

      {/* Top Controls */}
      <div className={`absolute left-4 right-4 flex justify-between items-center z-10 ${
        balance && balance.balance <= 3 ? 'top-16' : 'top-4'
      }`}>
        <Button
          variant="ghost"
          size="sm"
          className="bg-black/50 text-white hover:bg-black/70 p-3 rounded-full"
          onClick={() => setLocation("/contacts")}
        >
          <X className="h-5 w-5" />
        </Button>
        
        <div className="text-white text-sm bg-black/50 px-3 py-1 rounded-full">
          {balance ? `${balance.balance} credits left` : `${scansRemaining} scans left`}
        </div>
      </div>



      {/* File input configured for gallery/file picker only - no camera capture */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        id="file-input"
        onChange={handleFileUpload}
        style={{ display: 'none' }}
        multiple={false}
        capture={false}
      />

      {/* Meeting Location Dialog */}
      <MeetingLocationDialog
        open={showMeetingDialog}
        onOpenChange={setShowMeetingDialog}
        onSubmit={handleMeetingLocationSubmit}
        contactName={pendingContact?.data?.extractedData?.name || pendingContact?.data?.name || "this contact"}
      />
    </div>
  );
}
