import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Camera, Upload, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

interface ProfileAvatarProps {
  name?: string;
  profileImage?: string;
  size?: "sm" | "md" | "lg" | "xl";
  editable?: boolean;
  onImageUpdate?: (filename: string) => void;
  uploadEndpoint?: string;
  className?: string;
}

const sizeClasses = {
  sm: "w-8 h-8 text-sm",
  md: "w-12 h-12 text-base", 
  lg: "w-16 h-16 text-lg",
  xl: "w-20 h-20 text-3xl"
};

export default function ProfileAvatar({ 
  name, 
  profileImage, 
  size = "lg", 
  editable = false,
  onImageUpdate,
  uploadEndpoint,
  className = ""
}: ProfileAvatarProps) {
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  const getInitials = (name?: string) => {
    if (!name) return '?';
    const words = name.split(' ');
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return name[0].toUpperCase();
  };

  const handleFileUpload = async (file: File) => {
    if (!uploadEndpoint) return;
    
    setIsUploading(true);
    try {
      // Step 1: Get presigned URL from backend
      const uploadUrlResponse = await api('/api/objects/upload', {
        method: 'POST',
      });

      if (!uploadUrlResponse.ok) {
        throw new Error('Failed to get upload URL');
      }

      const { uploadURL } = await uploadUrlResponse.json();

      // Step 2: Upload file directly to object storage
      const uploadResponse = await fetch(uploadURL, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      });

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload to storage');
      }

      // Step 3: Update backend with uploaded image URL
      const updateResponse = await api(uploadEndpoint, {
        method: 'PUT',
        body: JSON.stringify({ imageURL: uploadURL }),
      });

      if (!updateResponse.ok) {
        const errorData = await updateResponse.json();
        throw new Error(errorData.error || 'Upload failed');
      }

      const result = await updateResponse.json();
      
      toast({
        title: "Image uploaded successfully!",
        description: "Your profile photo has been updated."
      });

      onImageUpdate?.(result.objectPath);
      setShowUploadDialog(false);
    } catch (error) {
      console.error('Upload error:', error);
      toast({
        title: "Upload failed",
        description: error instanceof Error ? error.message : "Failed to upload image",
        variant: "destructive"
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please choose an image smaller than 5MB",
          variant: "destructive"
        });
        return;
      }

      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast({
          title: "Invalid file type",
          description: "Please choose an image file",
          variant: "destructive"
        });
        return;
      }

      handleFileUpload(file);
    }
  };

  const handleCameraCapture = () => {
    // For now, just trigger file input
    // Could be enhanced with actual camera API in the future
    document.getElementById('camera-input')?.click();
  };

  const imageUrl = profileImage ? profileImage : undefined;

  const AvatarComponent = (
    <Avatar className={`${sizeClasses[size]} ${className} relative group`}>
      <AvatarImage src={imageUrl} alt={name || "Profile"} />
      <AvatarFallback className="bg-primary text-primary-foreground font-bold">
        {getInitials(name)}
      </AvatarFallback>
      {editable && (
        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-full flex items-center justify-center cursor-pointer">
          <Camera className="h-4 w-4 text-white" />
        </div>
      )}
    </Avatar>
  );

  if (!editable) {
    return AvatarComponent;
  }

  return (
    <Dialog open={showUploadDialog} onOpenChange={setShowUploadDialog}>
      <DialogTrigger asChild>
        {AvatarComponent}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Update Profile Photo</DialogTitle>
          <DialogDescription>
            Choose a new photo from your camera or upload an existing image.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="text-center">
            <Avatar className="w-24 h-24 mx-auto mb-4">
              <AvatarImage src={imageUrl} alt={name || "Profile"} />
              <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                {getInitials(name)}
              </AvatarFallback>
            </Avatar>
          </div>
          
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={handleCameraCapture}
              disabled={isUploading}
              className="flex items-center gap-2"
              data-testid="button-camera-upload"
            >
              <Camera className="h-4 w-4" />
              Camera
            </Button>
            
            <Button
              variant="outline"
              onClick={() => document.getElementById('file-input')?.click()}
              disabled={isUploading}
              className="flex items-center gap-2"
              data-testid="button-file-upload"
            >
              <Upload className="h-4 w-4" />
              Upload
            </Button>
          </div>
          
          {isUploading && (
            <div className="text-center text-sm text-muted-foreground">
              Uploading image...
            </div>
          )}
        </div>
        
        <input
          id="file-input"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
          disabled={isUploading}
        />
        
        <input
          id="camera-input"
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handleFileSelect}
          disabled={isUploading}
        />
      </DialogContent>
    </Dialog>
  );
}