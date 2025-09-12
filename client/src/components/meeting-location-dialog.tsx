import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MapPin, Coffee, Users, Globe, Building, Plus } from "lucide-react";

interface MeetingLocationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (location: string) => void;
  contactName: string;
}

const PRESET_LOCATIONS = [
  { icon: Building, label: "Conference", value: "a conference" },
  { icon: Coffee, label: "Coffee Meeting", value: "a coffee meeting" },
  { icon: Users, label: "Networking Event", value: "a networking event" },
  { icon: Globe, label: "Online Meeting", value: "an online meeting" },
  { icon: Building, label: "Office Visit", value: "an office visit" },
];

export default function MeetingLocationDialog({ 
  open, 
  onOpenChange, 
  onSubmit, 
  contactName 
}: MeetingLocationDialogProps) {
  const [customLocation, setCustomLocation] = useState("");
  const [selectedPreset, setSelectedPreset] = useState("");

  const handlePresetSelect = (preset: string) => {
    setSelectedPreset(preset);
    setCustomLocation("");
  };

  const handleSubmit = () => {
    const location = selectedPreset || customLocation;
    if (location.trim()) {
      onSubmit(location.trim());
    } else {
      // If no location provided, submit empty string (will use default email template)
      onSubmit("");
    }
    handleReset();
  };

  const handleSkip = () => {
    onSubmit("");
    handleReset();
  };

  const handleReset = () => {
    setCustomLocation("");
    setSelectedPreset("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Where did you meet {contactName}?</DialogTitle>
          <DialogDescription>
            This helps personalize your follow-up emails. You can skip this step if you prefer.
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-4">
          {/* Preset Options */}
          <div>
            <Label className="text-sm font-medium text-gray-900 mb-3 block">
              Quick Options
            </Label>
            <div className="grid grid-cols-2 gap-2">
              {PRESET_LOCATIONS.map((preset) => {
                const Icon = preset.icon;
                return (
                  <Button
                    key={preset.value}
                    variant={selectedPreset === preset.value ? "default" : "outline"}
                    size="sm"
                    onClick={() => handlePresetSelect(preset.value)}
                    className="justify-start h-auto p-3"
                  >
                    <Icon className="h-4 w-4 mr-2" />
                    <span className="text-xs">{preset.label}</span>
                  </Button>
                );
              })}
            </div>
          </div>

          {/* Custom Location */}
          <div>
            <Label htmlFor="customLocation" className="text-sm font-medium text-gray-900">Or specify a custom location and/or date</Label>
            <Input
              id="customLocation"
              value={customLocation}
              onChange={(e) => {
                setCustomLocation(e.target.value);
                setSelectedPreset("");
              }}
              placeholder="e.g., Tech Summit 2025, Starbucks on Main St..."
              className="mt-1"
            />
          </div>

          {/* Preview */}
          {(selectedPreset || customLocation) && (
            <div className="bg-gray-50 p-3 rounded-lg">
              <p className="text-sm text-gray-600 mb-1">Email preview:</p>
              <p className="text-sm font-medium">
                "It was a pleasure connecting with you at {selectedPreset || customLocation}!"
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex space-x-2 pt-2">
            <Button 
              variant="outline" 
              onClick={handleSkip}
              className="flex-1"
            >
              Skip
            </Button>
            <Button 
              type="button"
              onClick={(e) => {
                console.log("🔥 DIALOG SAVE CLICKED!");
                console.log("🔥 DIALOG EVENT:", e);
                e.preventDefault();
                e.stopPropagation();
                handleSubmit();
              }}
              className="flex-1 bg-primary hover:bg-primary/80"
            >
              <MapPin className="mr-2 h-4 w-4" />
              Save Contact
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}