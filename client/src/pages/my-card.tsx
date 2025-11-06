import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Share, CreditCard, QrCode, Copy, Lock, Settings, Camera } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import QRGenerator from "@/lib/qr-generator";
import { generateVCard } from "@/lib/vcard";
import { useToast } from "@/hooks/use-toast";
import { useTrial } from "@/hooks/use-trial";
import { queryClient } from "@/lib/queryClient";
import ProfileAvatar from "@/components/profile-avatar";
import type { UserProfile } from "@/types/contact";
import brandLogo from "@assets/updated_logo_1762464538456.png";

interface CreditsBalance {
  remainingCredits: number;
  totalCredits: number;
  usedCredits: number;
  freeTrialCredits: number;
  purchasedCredits: number;
  isFreeTrial: boolean;
}

export default function MyCard() {
  const { toast } = useToast();
  const { isPro, isTrialActive } = useTrial();
  const [showQRDialog, setShowQRDialog] = useState(false);
  const [, setLocation] = useLocation();

  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
  });

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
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



  const vcard = profile ? generateVCard(profile) : "";

  return (
    <div className="min-h-screen bg-secondary">
      {/* Header with Let's Connect and Update Card buttons */}
      <div className="bg-primary text-primary-foreground p-4 flex items-center justify-between">
        <Button
          variant="ghost"
          onClick={() => setLocation("/")}
          className="flex items-center space-x-3 p-0 h-auto text-primary-foreground hover:bg-primary/80"
        >
          <img src={brandLogo} alt="Let's Connect" className="h-8 w-8 rounded-full" />
          <h1 className="font-oswald text-xl font-bold">Let's Connect</h1>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-primary-foreground hover:bg-primary/80"
          onClick={() => setLocation("/settings")}
          data-testid="button-update-card"
        >
          <Settings className="h-5 w-5 mr-2" />
          Update Card
        </Button>
      </div>

      <div className="p-4 pb-24">
        {/* Card Preview */}
        <div className="bg-gradient-to-br from-primary to-primary/80 rounded-2xl p-6 text-primary-foreground mb-6 shadow-lg">
          <div className="text-center">
            <div className="flex justify-center mb-4">
              <ProfileAvatar 
                name={profile?.fullName}
                profileImage={profile?.profileImage}
                size="xl"
                editable={false}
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

        {/* QR Code - Hidden when no credits */}
        {balance?.remainingCredits !== 0 && (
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
                    <DialogDescription>
                      Scan the QR code or share your contact information as text
                    </DialogDescription>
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
                    <div className="grid grid-cols-1 gap-2">
                      <Button onClick={handleShare} variant="outline" size="sm">
                        <Share className="mr-2 h-4 w-4" />
                        Share Text
                      </Button>
                    </div>
                    
                    <p className="text-xs text-gray-500 text-center">
                      Others can scan this QR code to add your contact information to their phone
                    </p>
                  </div>
                </DialogContent>
              </Dialog>

            </div>
          </div>
        )}

        {/* Zero Credits QR Code Blocked */}
        {balance?.remainingCredits === 0 && (
          <div className="bg-white rounded-2xl p-6 text-center mb-6 shadow-md">
            <div className="flex justify-center mb-4">
              <div className="w-[200px] h-[200px] bg-gray-100 rounded-lg flex items-center justify-center border-2 border-dashed border-gray-300">
                <div className="text-center">
                  <Lock className="h-12 w-12 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500 text-sm font-medium">QR Code Disabled</p>
                </div>
              </div>
            </div>
            <h3 className="font-oswald text-lg font-semibold text-gray-900 mb-2">
              No Credits Remaining
            </h3>
            <p className="text-gray-600 text-sm mb-4">
              Purchase credit packs to enable QR code sharing
            </p>
            <Button 
              className="w-full bg-orange-600 hover:bg-orange-700"
              onClick={() => setLocation("/billing")}
            >
              <CreditCard className="mr-2 h-4 w-4" />
              Buy Credit Packs
            </Button>
          </div>
        )}

        {/* Credits Banner */}
        <div className="bg-gradient-to-r from-primary to-primary/80 rounded-2xl p-6 text-primary-foreground">
          <h3 className="font-oswald text-lg font-semibold mb-2">Need More Scans?</h3>
          <p className="text-sm mb-4 opacity-90">
            Purchase credit packs that never expire. Pay only for what you use with no monthly commitments.
          </p>
          <Button
            className="bg-white text-primary hover:bg-gray-100"
            onClick={() => setLocation("/billing")}
          >
            View Credit Packs
          </Button>
        </div>


      </div>

      <BottomNavigation />
    </div>
  );
}
