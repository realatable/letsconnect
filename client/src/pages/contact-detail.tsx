import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { ArrowLeft, Mail, Download, QrCode, Copy, Phone, Globe, MapPin, Edit, Trash2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { generateVCard } from "@/lib/vcard";
import QRGenerator from "@/lib/qr-generator";
import type { Contact } from "@/types/contact";

export default function ContactDetail() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const [notes, setNotes] = useState("");
  const [showQRCode, setShowQRCode] = useState(false);
  const { toast } = useToast();

  const { data: contact, isLoading } = useQuery<Contact>({
    queryKey: ['/api/contacts', id],
  });

  const updateContactMutation = useMutation({
    mutationFn: async (updatedContact: Partial<Contact>) => {
      const response = await fetch(`/api/contacts/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedContact),
      });
      if (!response.ok) throw new Error('Failed to update contact');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
      toast({ title: "Contact updated successfully" });
    },
    onError: () => {
      toast({ title: "Failed to update contact", variant: "destructive" });
    }
  });

  const deleteContactMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/contacts/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete contact');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
      toast({ title: "Contact deleted successfully" });
      setLocation("/contacts");
    },
    onError: () => {
      toast({ title: "Failed to delete contact", variant: "destructive" });
    }
  });

  const sendEmailMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/contacts/${id}/email`, {
        method: 'POST',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to send email');
      }
      return response.json();
    },
    onSuccess: (data) => {
      if (data.method === 'mailto') {
        // Open mailto link
        window.open(data.url, '_self');
        const description = data.hasAttachments 
          ? "A pre-composed email has been opened. Don't forget to manually attach the PDF resource file before sending!"
          : "A pre-composed email has been opened in your default email application.";
        toast({
          title: "Opening your email client",
          description: description
        });
      } else {
        toast({
          title: "Email sent successfully!",
          description: `Email sent via ${data.method}. Your personalized message has been delivered.`
        });
      }
    },
    onError: (error) => {
      toast({ 
        title: "Failed to send email", 
        description: error.message,
        variant: "destructive" 
      });
    }
  });

  const handleExportVCard = async () => {
    try {
      const response = await fetch(`/api/contacts/${id}/vcard`);
      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = 'Failed to export vCard';
        try {
          const errorJson = JSON.parse(errorText);
          errorMessage = errorJson.error || errorMessage;
        } catch {
          errorMessage = errorText || errorMessage;
        }
        throw new Error(errorMessage);
      }
      
      const vCardText = await response.text();
      const blob = new Blob([vCardText], { type: 'text/vcard;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${contact?.name?.replace(/[^a-zA-Z0-9]/g, '_') || 'contact'}.vcf`;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      
      // Clean up
      setTimeout(() => {
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
      }, 100);
      
      toast({ title: "vCard exported successfully!" });
    } catch (error) {
      console.error('vCard export error:', error);
      toast({ 
        title: "Export failed", 
        description: error instanceof Error ? error.message : "Failed to export vCard",
        variant: "destructive" 
      });
    }
  };

  const copyToClipboard = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: `${field} copied to clipboard` });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full"></div>
      </div>
    );
  }

  if (!contact) {
    return (
      <div className="min-h-screen bg-secondary flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-oswald font-semibold mb-2">Contact not found</h2>
          <Button onClick={() => setLocation("/contacts")}>
            Back to Contacts
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <div className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground p-6">
        <div className="flex items-center justify-between mb-4">
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-white/10 p-2 rounded-full"
            onClick={() => setLocation("/contacts")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex space-x-2">
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground hover:bg-white/10 p-2 rounded-full"
              onClick={() => {
                // TODO: Implement edit functionality
                toast({ title: "Edit functionality coming soon!" });
              }}
            >
              <Edit className="h-5 w-5" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground hover:bg-white/10 p-2 rounded-full"
              onClick={() => deleteContactMutation.mutate()}
              disabled={deleteContactMutation.isPending}
            >
              <Trash2 className="h-5 w-5" />
            </Button>
          </div>
        </div>
        
        <div className="text-center">
          <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <span className="text-3xl font-bold">
              {contact.name?.[0]?.toUpperCase() || '?'}
            </span>
          </div>
          <h1 className="font-oswald text-2xl font-bold">{contact.name}</h1>
          {contact.title && (
            <p className="text-primary-foreground/80">{contact.title}</p>
          )}
          {contact.company && (
            <p className="text-primary-foreground/80 font-medium">{contact.company}</p>
          )}
        </div>
      </div>

      {/* Contact Information */}
      <div className="p-6 space-y-6">
        {/* Contact Methods */}
        <div className="space-y-4">
          {contact.email && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Mail className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-secondary-foreground/60">Email</p>
                <p className="text-secondary-foreground font-medium">{contact.email}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(contact.email!, "Email")}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}

          {contact.phone && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Phone className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-secondary-foreground/60">Phone</p>
                <p className="text-secondary-foreground font-medium">{contact.phone}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(contact.phone!, "Phone")}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}

          {contact.website && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Globe className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-secondary-foreground/60">Website</p>
                <p className="text-secondary-foreground font-medium">{contact.website}</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(contact.website!, "Website")}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}

          {contact.address && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <MapPin className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-secondary-foreground/60">Address</p>
                <p className="text-secondary-foreground font-medium whitespace-pre-line">
                  {contact.address}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => copyToClipboard(contact.address!, "Address")}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="space-y-3">
          {contact.email && (
            <Button
              className="w-full bg-primary hover:bg-primary/80"
              onClick={() => sendEmailMutation.mutate()}
              disabled={sendEmailMutation.isPending}
            >
              <Mail className="mr-2 h-4 w-4" />
              {sendEmailMutation.isPending ? "Sending..." : "Send Personalized Email"}
            </Button>
          )}
          
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={handleExportVCard}
            >
              <Download className="mr-2 h-4 w-4" />
              Export vCard
            </Button>
            <Dialog open={showQRCode} onOpenChange={setShowQRCode}>
              <DialogTrigger asChild>
                <Button variant="outline">
                  <QrCode className="mr-2 h-4 w-4" />
                  QR Code
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Contact QR Code</DialogTitle>
                  <DialogDescription>
                    Scan this QR code with your phone to save the contact information
                  </DialogDescription>
                </DialogHeader>
                <div className="flex flex-col items-center space-y-4">
                  <QRGenerator 
                    value={generateVCard(contact)}
                    size={200}
                    className="mx-auto"
                  />
                  <div className="text-center space-y-1">
                    <p className="font-medium">{contact.name}</p>
                    {contact.title && <p className="text-sm text-gray-600">{contact.title}</p>}
                    {contact.company && <p className="text-sm text-gray-600">{contact.company}</p>}
                    {contact.email && <p className="text-sm text-blue-600">{contact.email}</p>}
                    {contact.phone && <p className="text-sm text-gray-600">{contact.phone}</p>}
                    {contact.website && <p className="text-sm text-blue-600">{contact.website}</p>}
                  </div>
                  <p className="text-xs text-gray-500 text-center">
                    Scan this QR code to save contact information
                  </p>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Contact Notes */}
        <div className="border-t pt-6">
          <label className="block text-sm font-medium text-secondary-foreground mb-2">
            Notes
          </label>
          <Textarea
            value={notes || contact.notes || ""}
            onChange={(e) => setNotes(e.target.value)}
            onBlur={() => {
              if (notes !== contact.notes) {
                updateContactMutation.mutate({ notes });
              }
            }}
            rows={4}
            placeholder="Add notes about this contact..."
          />
        </div>

        {/* Scan Information */}
        <div className="bg-gray-50 p-4 rounded-lg">
          <h4 className="font-medium text-secondary-foreground mb-2">Scan Information</h4>
          <div className="text-sm text-secondary-foreground/60 space-y-1">
            <p>Scanned: {new Date(contact.scanDate).toLocaleDateString()}</p>
            {contact.ocrConfidence && (
              <p>OCR Confidence: {contact.ocrConfidence}%</p>
            )}
            <div className="flex items-center space-x-2">
              <span>Status:</span>
              <span className={`px-2 py-1 rounded-full text-xs ${
                contact.isVerified 
                  ? 'bg-primary/10 text-primary' 
                  : 'bg-accent/20 text-accent-foreground'
              }`}>
                {contact.isVerified ? 'Verified' : 'Pending'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
