import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Mail, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";

interface GroupEmailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedContactIds: number[];
  onSuccess: () => void;
}

export default function GroupEmailDialog({ open, onOpenChange, selectedContactIds, onSuccess }: GroupEmailDialogProps) {
  const [templateType, setTemplateType] = useState<'initial' | 'groupVisit' | 'custom'>('groupVisit');
  const [visitLocation, setVisitLocation] = useState('');
  const [visitDate, setVisitDate] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [customBody, setCustomBody] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { toast } = useToast();

  const handleSend = async () => {
    // Validation
    if (templateType === 'groupVisit' && (!visitLocation || !visitDate)) {
      toast({
        title: "Missing information",
        description: "Please enter both visit location and date",
        variant: "destructive"
      });
      return;
    }

    if (templateType === 'custom' && (!customSubject || !customBody)) {
      toast({
        title: "Missing information",
        description: "Please enter both subject and message",
        variant: "destructive"
      });
      return;
    }

    setIsSending(true);

    try {
      const response = await api('/api/contacts/group-email', {
        method: 'POST',
        body: JSON.stringify({
          contactIds: selectedContactIds,
          templateType,
          visitLocation: templateType === 'groupVisit' ? visitLocation : undefined,
          visitDate: templateType === 'groupVisit' ? visitDate : undefined,
          customSubject: templateType === 'custom' ? customSubject : undefined,
          customBody: templateType === 'custom' ? customBody : undefined,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to send group email');
      }

      const result = await response.json();

      // Open mailto link
      if (result.url) {
        window.location.href = result.url;
      }

      toast({
        title: "Email ready",
        description: `Group email prepared for ${result.recipientCount} contacts`,
      });

      // Clear form
      setVisitLocation('');
      setVisitDate('');
      setCustomSubject('');
      setCustomBody('');
      setTemplateType('groupVisit');
      
      onSuccess();
      onOpenChange(false);
    } catch (error) {
      console.error('Group email error:', error);
      toast({
        title: "Failed to send",
        description: error instanceof Error ? error.message : "Failed to prepare group email",
        variant: "destructive"
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Send Group Email</DialogTitle>
          <DialogDescription>
            Compose an email to {selectedContactIds.length} selected contact{selectedContactIds.length > 1 ? 's' : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          <div className="space-y-3">
            <Label>Email Template</Label>
            <RadioGroup value={templateType} onValueChange={(value) => setTemplateType(value as any)}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="initial" id="initial" data-testid="radio-template-initial" />
                <Label htmlFor="initial" className="font-normal cursor-pointer">
                  Initial Intro - Standard follow-up email
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="groupVisit" id="groupVisit" data-testid="radio-template-group-visit" />
                <Label htmlFor="groupVisit" className="font-normal cursor-pointer">
                  Group Visit - Visiting a location
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="custom" id="custom" data-testid="radio-template-custom" />
                <Label htmlFor="custom" className="font-normal cursor-pointer">
                  Custom Email - Write your own message
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Group Visit Template Fields */}
          {templateType === 'groupVisit' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="visitLocation">Visit Location</Label>
                <Input
                  id="visitLocation"
                  placeholder="e.g., San Francisco, CA"
                  value={visitLocation}
                  onChange={(e) => setVisitLocation(e.target.value)}
                  data-testid="input-visit-location"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="visitDate">Visit Date</Label>
                <Input
                  id="visitDate"
                  placeholder="e.g., November 10"
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  data-testid="input-visit-date"
                />
              </div>
              <div className="bg-muted p-3 rounded-md text-sm">
                <p className="font-medium mb-1">Preview:</p>
                <p className="text-muted-foreground">
                  "Hi everyone, I hope you're doing well. I'll be in {visitLocation || '[location]'} on {visitDate || '[date]'} and would love to meet in person if you're available..."
                </p>
              </div>
            </div>
          )}

          {/* Custom Email Template Fields */}
          {templateType === 'custom' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="customSubject">Subject</Label>
                <Input
                  id="customSubject"
                  placeholder="Email subject"
                  value={customSubject}
                  onChange={(e) => setCustomSubject(e.target.value)}
                  data-testid="input-custom-subject"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="customBody">Message</Label>
                <Textarea
                  id="customBody"
                  placeholder="Write your message here..."
                  value={customBody}
                  onChange={(e) => setCustomBody(e.target.value)}
                  rows={6}
                  data-testid="textarea-custom-body"
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Your signature with AI quote will be automatically added at the end.
              </p>
            </div>
          )}

          {/* Initial Template Info */}
          {templateType === 'initial' && (
            <div className="bg-muted p-3 rounded-md text-sm">
              <p className="font-medium mb-1">Standard Follow-up Template</p>
              <p className="text-muted-foreground">
                Uses your default follow-up email template with personalized greeting and AI-generated quote.
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-3 justify-end">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
            data-testid="button-cancel-group-email"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSend}
            disabled={isSending}
            data-testid="button-send-group-email"
          >
            {isSending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Preparing...
              </>
            ) : (
              <>
                <Mail className="mr-2 h-4 w-4" />
                Send via Email Client
              </>
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
