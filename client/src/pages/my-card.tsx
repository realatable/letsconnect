import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Share, Download, CreditCard } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import QRGenerator from "@/lib/qr-generator";
import { generateVCard } from "@/lib/vcard";
import { useToast } from "@/hooks/use-toast";
import { useTrial } from "@/hooks/use-trial";
import type { UserProfile } from "@/types/contact";

export default function MyCard() {
  const { toast } = useToast();
  const { isPro, isTrialActive } = useTrial();

  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
  });

  const handleShare = async () => {
    if (!profile) return;
    
    const vcard = generateVCard(profile);
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'My Contact Information',
          text: `Connect with ${profile.fullName || 'me'}`,
          url: `data:text/vcard;charset=utf-8,${encodeURIComponent(vcard)}`
        });
      } catch (error) {
        // Fallback to clipboard
        await navigator.clipboard.writeText(vcard);
        toast({ title: "Contact info copied to clipboard" });
      }
    } else {
      await navigator.clipboard.writeText(vcard);
      toast({ title: "Contact info copied to clipboard" });
    }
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
            <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-3xl font-bold">
                {profile?.fullName?.[0]?.toUpperCase() || 'Y'}
              </span>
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
          <h3 className="font-oswald text-lg font-semibold text-secondary-foreground mb-4">
            Share Your Contact
          </h3>
          <div className="flex justify-center mb-4">
            <QRGenerator value={vcard} size={200} />
          </div>
          <p className="text-secondary-foreground/60 text-sm mb-4">
            Others can scan this code to add your contact information
          </p>
          
          <div className="space-y-3">
            <Button
              className="w-full bg-primary hover:bg-primary/80"
              onClick={handleShare}
            >
              <Share className="mr-2 h-4 w-4" />
              Share QR Code
            </Button>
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
            <h3 className="font-oswald text-lg font-semibold text-secondary-foreground mb-4">
              Analytics
            </h3>
            <div className="grid grid-cols-2 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-primary">--</div>
                <div className="text-sm text-secondary-foreground/60">QR Scans</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-primary">--</div>
                <div className="text-sm text-secondary-foreground/60">Card Views</div>
              </div>
            </div>
            {!isPro && !isTrialActive && (
              <p className="text-xs text-secondary-foreground/60 text-center mt-2">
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
