import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Share, Download, CreditCard, QrCode, Copy } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import QRGenerator from "@/lib/qr-generator";
import { generateVCard } from "@/lib/vcard";
import { useToast } from "@/hooks/use-toast";
import { useTrial } from "@/hooks/use-trial";
import { queryClient } from "@/lib/queryClient";
import ProfileAvatar from "@/components/profile-avatar";
import type { UserProfile } from "@/types/contact";

export default function MyCard() {
  const { toast } = useToast();
  const { isPro, isTrialActive } = useTrial();
  const [showQRDialog, setShowQRDialog] = useState(false);

  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
  });

  const handleShare = async () => {
    if (!profile) return;
    
    // Create a simple text version instead of vCard format
    const contactText = `${profile.fullName || 'Contact'}
${profile.title ? `${profile.title}` : ''}
${profile.company ? `${profile.company}` : ''}
${profile.email ? `📧 ${profile.email}` : ''}
${profile.phone ? `📱 ${profile.phone}` : ''}
${profile.website ? `🌐 ${profile.website}` : ''}
${profile.linkedin ? `💼 ${profile.linkedin}` : ''}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Contact Information',
          text: contactText
        });
      } catch (error) {
        // Fallback to clipboard
        await navigator.clipboard.writeText(contactText);
        toast({ title: "Contact info copied to clipboard" });
      }
    } else {
      await navigator.clipboard.writeText(contactText);
      toast({ title: "Contact info copied to clipboard" });
    }
  };

  const handleCopyVCard = async () => {
    if (!profile) return;
    
    const vcard = generateVCard(profile);
    await navigator.clipboard.writeText(vcard);
    toast({ title: "vCard data copied to clipboard" });
  };

  const handleDownloadPDF = () => {
    if (!isPro && !isTrialActive) {
      toast({
        title: "Pro feature",
        description: "Upgrade to Pro to download PDF business cards",
        variant: "destructive"
      });
      return;
    }
    
    toast({
      title: "Feature coming soon",
      description: "PDF export will be available in the next update"
    });
  };

  const vcard = profile ? generateVCard(profile) : "";

  return (
    <div className="min-h-screen bg-secondary">
      <div className="p-4 pb-24">
        {/* Card Preview */}
        <div className="bg-gradient-to-br from-primary to-primary/80 rounded-2xl p-6 text-primary-foreground mb-6 shadow-lg">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <ProfileAvatar 
                name={profile?.fullName}
                profileImage={profile?.profileImage}
                size="xl"
                editable={true}
                uploadEndpoint="/api/profile/image"
                onImageUpdate={() => {
                  queryClient.invalidateQueries({ queryKey: ['/api/profile'] });
                }}
                className="bg-white/20 text-primary-foreground border-2 border-white/30"
              />
            </div>
            <h2 className="font-oswald text-2xl font-bold mb-1">
              {profile?.fullName || 'Your Name'}
            </h2>
            {profile?.title && (
              <p className="text-primary-foreground/80 mb-1">{profile.title}</p>
            )}
            {profile?.company && (
              <p className="text-primary-foreground/80 text-sm">{profile.company}</p>
            )}
          </div>
          
          <div className="mt-6 space-y-2 text-sm">
            {profile?.email && (
              <div className="flex items-center">
                <CreditCard className="mr-3 w-4 h-4" />
                <span>{profile.email}</span>
              </div>
            )}
            {profile?.phone && (
              <div className="flex items-center">
                <CreditCard className="mr-3 w-4 h-4" />
                <span>{profile.phone}</span>
              </div>
            )}
            {profile?.website && (
              <div className="flex items-center">
                <CreditCard className="mr-3 w-4 h-4" />
                <span>{profile.website}</span>
              </div>
            )}
          </div>
        </div>

        {/* QR Code */}
        <div className="bg-white rounded-2xl p-6 text-center mb-6 shadow-md">
          <h3 className="font-oswald text-lg font-semibold text-gray-900 mb-4">
            Share Your Contact
          </h3>
          <div className="flex justify-center mb-4">
            <QRGenerator value={vcard} size={200} />
          </div>
          <p className="text-gray-600 text-sm mb-4">
            Others can scan this code to add your contact information
          </p>
          
          <div className="space-y-3">
            <Dialog open={showQRDialog} onOpenChange={setShowQRDialog}>
              <DialogTrigger asChild>
                <Button className="w-full bg-primary hover:bg-primary/80">
                  <QrCode className="mr-2 h-4 w-4" />
                  Share QR Code
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Share Your Contact</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {/* QR Code Display */}
                  <div className="flex justify-center">
                    <QRGenerator 
                      value={vcard} 
                      size={200}
                      className="border border-gray-200 rounded-lg p-4"
                    />
                  </div>
                  
                  {/* Contact Preview */}
                  <div className="bg-gray-50 p-4 rounded-lg text-sm">
                    <h4 className="font-medium mb-2">Contact Information:</h4>
                    <div className="space-y-1">
                      <p><strong>{profile?.fullName || 'Name'}</strong></p>
                      {profile?.title && <p>{profile.title}</p>}
                      {profile?.company && <p>{profile.company}</p>}
                      {profile?.email && <p>📧 {profile.email}</p>}
                      {profile?.phone && <p>📱 {profile.phone}</p>}
                      {profile?.website && <p>🌐 {profile.website}</p>}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <Button onClick={handleShare} variant="outline" size="sm">
                      <Share className="mr-2 h-4 w-4" />
                      Share Text
                    </Button>
                    <Button onClick={handleCopyVCard} variant="outline" size="sm">
                      <Copy className="mr-2 h-4 w-4" />
                      Copy vCard
                    </Button>
                  </div>
                  
                  <p className="text-xs text-gray-500 text-center">
                    Others can scan this QR code to add your contact information to their phone
                  </p>
                </div>
              </DialogContent>
            </Dialog>
            <Button
              variant="outline"
              className="w-full"
              onClick={handleDownloadPDF}
            >
              <Download className="mr-2 h-4 w-4" />
              Download PDF Card
              {!isPro && !isTrialActive && (
                <span className="ml-2 text-xs bg-accent text-accent-foreground px-2 py-1 rounded-full">
                  PRO
                </span>
              )}
            </Button>
          </div>
        </div>

        {/* Pro Features Banner */}
        {!isPro && (
          <div className="bg-gradient-to-r from-accent to-accent/80 rounded-2xl p-6 text-accent-foreground">
            <h3 className="font-oswald text-lg font-semibold mb-2">Upgrade to Pro</h3>
            <ul className="text-sm space-y-1 mb-4">
              <li>• Custom card branding</li>
              <li>• Analytics & scan tracking</li>
              <li>• Unlimited exports</li>
              <li>• PDF business cards</li>
            </ul>
            <Button
              className="bg-secondary-foreground text-primary-foreground hover:bg-secondary-foreground/80"
            >
              Upgrade for $12.99
            </Button>
          </div>
        )}

        {profile && (
          <div className="mt-6 bg-white rounded-2xl p-6 shadow-md">
            <h3 className="font-oswald text-lg font-semibold text-gray-900 mb-4">
              Analytics
            </h3>
            <div className="grid grid-cols-2 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-primary">--</div>
                <div className="text-sm text-gray-600">QR Scans</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-primary">--</div>
                <div className="text-sm text-gray-600">Card Views</div>
              </div>
            </div>
            {!isPro && !isTrialActive && (
              <p className="text-xs text-gray-600 text-center mt-2">
                Upgrade to Pro to view detailed analytics
              </p>
            )}
          </div>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
}
