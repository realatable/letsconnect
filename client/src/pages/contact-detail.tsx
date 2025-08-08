import { useParams, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Mail, Download, QrCode, Copy, Phone, Globe, MapPin, Edit, Trash2, Wifi, WifiOff, CreditCard, Lock, Calendar } from "lucide-react";
import React, { useState, useEffect } from "react";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { generateVCard } from "@/lib/vcard";
import { downloadCSV } from "@/lib/csv-export";
import QRGenerator from "@/lib/qr-generator";
import { offlineEmailManager } from "@/lib/offline-email";
import ProfileAvatar from "@/components/profile-avatar";
import type { Contact } from "@/types/contact";

interface CreditsBalance {
  remainingCredits: number;
  totalCredits: number;
  usedCredits: number;
  freeTrialCredits: number;
  purchasedCredits: number;
  isFreeTrial: boolean;
}

export default function ContactDetail() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const [notes, setNotes] = useState("");
  const [showQRCode, setShowQRCode] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<Contact>>({});
  const { toast } = useToast();

  const { data: contact, isLoading } = useQuery<Contact>({
    queryKey: ['/api/contacts', id],
  });

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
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

  const handleSendEmail = async () => {
    if (!contact?.id) return;
    
    try {
      // Send email directly for immediate mailto handling
      const response = await fetch(`/api/contacts/${contact.id}/email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      });
      
      if (response.ok) {
        const result = await response.json();
        
        if (result.method === 'mailto' && result.url) {
          // Open mailto link in default email client
          window.location.href = result.url;
          
          toast({
            title: "Opening email client",
            description: result.hasAttachments 
              ? "Note: You'll need to manually attach the file before sending"
              : "Your default email client will open with a pre-filled message"
          });
        } else {
          toast({
            title: "Email sent",
            description: `Email sent successfully via ${result.method}`
          });
        }
      } else {
        throw new Error('Failed to send email');
      }
    } catch (error) {
      console.error('Email error:', error);
      toast({
        title: "Email failed",
        description: "Could not send email. Please try again.",
        variant: "destructive"
      });
    }
  };

  const handleExportCSV = () => {
    if (!contact) return;
    
    try {
      const filename = `${contact.name?.replace(/[^a-zA-Z0-9]/g, '_') || 'contact'}.csv`;
      downloadCSV([contact], filename);
      toast({ title: "Contact exported to CSV successfully!" });
    } catch (error) {
      console.error('CSV export error:', error);
      toast({ 
        title: "Export failed", 
        description: "Failed to export contact to CSV",
        variant: "destructive" 
      });
    }
  };

  // Initialize edit data when contact loads
  useEffect(() => {
    if (contact && !isEditing) {
      setEditData({
        name: contact.name,
        title: contact.title,
        company: contact.company,
        email: contact.email,
        phone: contact.phone,
        website: contact.website,
        address: contact.address,
        meetingLocation: contact.meetingLocation,
      });
    }
  }, [contact, isEditing]);

  const handleSaveEdit = () => {
    updateContactMutation.mutate({ ...editData, isVerified: true }, {
      onSuccess: () => {
        setIsEditing(false);
        toast({ title: "Contact updated and verified successfully" });
      }
    });
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditData({
      name: contact?.name,
      title: contact?.title,
      company: contact?.company,
      email: contact?.email,
      phone: contact?.phone,
      website: contact?.website,
      address: contact?.address,
      meetingLocation: contact?.meetingLocation,
    });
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
                if (balance?.remainingCredits === 0) {
                  toast({ 
                    title: "No Credits Remaining", 
                    description: "Purchase credit packs to edit contacts",
                    variant: "destructive" 
                  });
                  return;
                }
                setIsEditing(!isEditing);
              }}
              disabled={balance?.remainingCredits === 0}
            >
              {balance?.remainingCredits === 0 ? <Lock className="h-5 w-5" /> : <Edit className="h-5 w-5" />}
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
          <div className="flex justify-center mb-4">
            <ProfileAvatar 
              name={isEditing ? editData.name : contact.name}
              profileImage={contact.profileImage}
              size="xl"
              editable={true}
              uploadEndpoint={`/api/contacts/${contact.id}/image`}
              onImageUpdate={() => {
                queryClient.invalidateQueries({ queryKey: ['/api/contacts', id] });
                queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
              }}
              className="bg-white/20 text-primary-foreground border-2 border-white/30"
            />
          </div>
          {isEditing ? (
            <div className="space-y-2">
              <Input
                value={editData.name || ''}
                onChange={(e) => setEditData({ ...editData, name: e.target.value })}
                className="text-center font-oswald text-2xl font-bold bg-white/20 border-white/30 text-white placeholder:text-white/60"
                placeholder="Contact Name"
              />
              <Input
                value={editData.title || ''}
                onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                className="text-center bg-white/20 border-white/30 text-white placeholder:text-white/60"
                placeholder="Job Title"
              />
              <Input
                value={editData.company || ''}
                onChange={(e) => setEditData({ ...editData, company: e.target.value })}
                className="text-center bg-white/20 border-white/30 text-white placeholder:text-white/60"
                placeholder="Company"
              />

            </div>
          ) : (
            <>
              <h1 className="font-oswald text-2xl font-bold">{contact.name}</h1>
              {contact.title && (
                <p className="text-primary-foreground/80">{contact.title}</p>
              )}
              {contact.company && (
                <p className="text-primary-foreground/80 font-medium">{contact.company}</p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Contact Information */}
      <div className="p-6 space-y-6">
        {/* Contact Methods */}
        <div className="space-y-4">
          {(isEditing || contact.email) && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Mail className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600 font-medium">Email</p>
                {isEditing ? (
                  <Input
                    type="email"
                    value={editData.email || ''}
                    onChange={(e) => setEditData({ ...editData, email: e.target.value })}
                    placeholder="email@example.com"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-gray-900 font-medium">{contact.email || 'No email provided'}</p>
                )}
              </div>
              {!isEditing && contact.email && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(contact.email!, "Email")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          {(isEditing || contact.phone) && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Phone className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600 font-medium">Phone</p>
                {isEditing ? (
                  <Input
                    type="tel"
                    value={editData.phone || ''}
                    onChange={(e) => setEditData({ ...editData, phone: e.target.value })}
                    placeholder="(555) 123-4567"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-gray-900 font-medium">{contact.phone || 'No phone provided'}</p>
                )}
              </div>
              {!isEditing && contact.phone && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(contact.phone!, "Phone")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          {(isEditing || contact.website) && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Globe className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600 font-medium">Website</p>
                {isEditing ? (
                  <Input
                    type="url"
                    value={editData.website || ''}
                    onChange={(e) => setEditData({ ...editData, website: e.target.value })}
                    placeholder="https://example.com"
                    className="mt-1"
                  />
                ) : (
                  <p className="text-gray-900 font-medium break-all">{contact.website || 'No website provided'}</p>
                )}
              </div>
              {!isEditing && contact.website && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(contact.website!, "Website")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          {(isEditing || contact.address) && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <MapPin className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600 font-medium">Address</p>
                {isEditing ? (
                  <Textarea
                    value={editData.address || ''}
                    onChange={(e) => setEditData({ ...editData, address: e.target.value })}
                    placeholder="123 Main St, City, State 12345"
                    className="mt-1"
                    rows={2}
                  />
                ) : (
                  <p className="text-gray-900 font-medium whitespace-pre-line">
                    {contact.address}
                  </p>
                )}
              </div>
              {!isEditing && contact.address && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(contact.address!, "Address")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}

          {(isEditing || contact.meetingLocation) && (
            <div className="flex items-center p-4 bg-white rounded-lg shadow-sm">
              <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center mr-4">
                <Calendar className="h-5 w-5 text-primary-foreground" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-600 font-medium">Meeting Location</p>
                {isEditing ? (
                  <Input
                    value={editData.meetingLocation || ''}
                    onChange={(e) => setEditData({ ...editData, meetingLocation: e.target.value })}
                    placeholder="Conference, Coffee Meeting, etc."
                    className="mt-1"
                  />
                ) : (
                  <p className="text-gray-900 font-medium">
                    {contact.meetingLocation}
                  </p>
                )}
              </div>
              {!isEditing && contact.meetingLocation && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => copyToClipboard(contact.meetingLocation!, "Meeting Location")}
                >
                  <Copy className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </div>

        {/* Edit Mode Save/Cancel Buttons */}
        {isEditing && (
          <div className="flex gap-3 pt-4 border-t">
            <Button
              className="flex-1 bg-primary hover:bg-primary/80"
              onClick={handleSaveEdit}
              disabled={updateContactMutation.isPending}
            >
              {updateContactMutation.isPending ? "Saving..." : "Save & Verify Contact"}
            </Button>
            <Button
              variant="outline"
              onClick={handleCancelEdit}
              className="flex-1"
            >
              Cancel
            </Button>
          </div>
        )}

        {/* Actions */}
        {!isEditing && (
          <div className="space-y-3">
          {balance && balance.remainingCredits <= 0 ? (
            <Button
              className="w-full bg-gray-400 hover:bg-gray-500 text-white"
              onClick={() => setLocation("/billing")}
            >
              <Lock className="mr-2 h-4 w-4" />
              No Credits - Buy Credit Packs to Email
            </Button>
          ) : (
            <Button
              className="w-full bg-primary hover:bg-primary/80"
              onClick={contact.email ? handleSendEmail : () => setIsEditing(true)}
              disabled={!contact.email && !contact.name}
            >
              {contact.email ? (
                <>
                  {offlineEmailManager.isConnected() ? (
                    <Mail className="mr-2 h-4 w-4" />
                  ) : (
                    <WifiOff className="mr-2 h-4 w-4" />
                  )}
                  {offlineEmailManager.isConnected() ? "Send Personalized Email" : "Queue Email (Offline)"}
                </>
              ) : (
                <>
                  <Edit className="mr-2 h-4 w-4" />
                  Add Email to Send Personalized Message
                </>
              )}
            </Button>
          )}
          
          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              onClick={handleExportCSV}
            >
              <Download className="mr-2 h-4 w-4" />
              Export CSV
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
        )}

        {/* Contact Notes */}
        <div className="border-t pt-6">
          <label className="block text-sm font-medium text-gray-900 mb-2">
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
          <h4 className="font-medium text-gray-900 mb-2">Scan Information</h4>
          <div className="text-sm text-gray-700 space-y-1">
            <p>Scanned: {new Date(contact.scanDate).toLocaleDateString()}</p>
            {contact.ocrConfidence && (
              <p>OCR Confidence: {contact.ocrConfidence}%</p>
            )}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="text-gray-700">Status:</span>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                  contact.isVerified 
                    ? 'bg-green-100 text-green-800' 
                    : 'bg-orange-100 text-orange-800'
                }`}>
                  {contact.isVerified ? 'Verified' : 'Pending Verification'}
                </span>
              </div>
              {!contact.isVerified && !isEditing && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => updateContactMutation.mutate({ isVerified: true })}
                  disabled={updateContactMutation.isPending}
                >
                  Mark as Verified
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
