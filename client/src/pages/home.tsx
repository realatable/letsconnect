import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Camera,
  Upload,
  Search,
  Settings,
  User,
  Phone,
  Scan,
  Save,
  Users,
} from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import QRGenerator from "@/lib/qr-generator";
import { generateVCard } from "@/lib/vcard";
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

export default function Home() {
  const [, setLocation] = useLocation();

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ["/api/subscription/balance"],
  });

  const {
    data: profile,
    isLoading: profileLoading,
    isError: profileError,
  } = useQuery<UserProfile>({
    queryKey: ["/api/profile"],
  });

  // Check if user has a meaningful profile (at least name, email, or phone)
  const hasProfile =
    profile && (profile.fullName || profile.email || profile.phone);

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header with Settings */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center space-x-3">
            <img src={brandLogo} alt="Let's Connect" className="h-8 w-8 rounded-full" />
            <h1 className="font-oswald text-xl font-bold">Let's Connect</h1>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-primary/80"
            onClick={() => setLocation("/settings")}
          >
            <Settings className="h-5 w-5" />
          </Button>
        </div>
        {/* Header divider line */}
        <hr className="border-0 h-px bg-white/50 mx-0" />
      </header>

      {/* Hero Section */}
      <div className="bg-primary text-primary-foreground px-6 py-8">
        <div className="max-w-md mx-auto text-center">
          {/* Show QR Code if profile exists, loading state, or brand tagline */}
          {profileLoading ? (
            <div className="space-y-4">
              <div className="h-8 w-48 bg-white/20 rounded mx-auto animate-pulse" />
              <div className="flex justify-center">
                <div className="w-[232px] h-[232px] bg-white/20 rounded-lg animate-pulse" />
              </div>
              <div className="h-4 w-40 bg-white/20 rounded mx-auto animate-pulse" />
            </div>
          ) : profileError ? (
            <div className="space-y-2 mb-8">
              <h2 className="text-3xl font-bold font-oswald">Scan.</h2>
              <h2 className="text-3xl font-bold font-oswald">Save.</h2>
              <h2 className="text-3xl font-bold font-oswald">Connect.</h2>
            </div>
          ) : hasProfile ? (
            <div className="space-y-4">
              <h2 className="text-2xl font-bold font-oswald">
                My Business Card
              </h2>
              <div className="flex justify-center">
                <div className="bg-white p-4 rounded-lg">
                  <QRGenerator
                    value={generateVCard(profile!)}
                    size={200}
                    data-testid="qr-code-hero"
                  />
                </div>
              </div>
              <p className="text-sm opacity-90">Share your contact instantly</p>
            </div>
          ) : (
            <div className="space-y-2 mb-8">
              <h2 className="text-3xl font-bold font-oswald">Scan.</h2>
              <h2 className="text-3xl font-bold font-oswald">Save.</h2>
              <h2 className="text-3xl font-bold font-oswald">Connect.</h2>
            </div>
          )}
        </div>
      </div>

      {/* Main Action */}
      <div className="px-6 py-8">
        <Button
          onClick={() => setLocation("/camera")}
          className="w-full h-20 bg-accent hover:bg-accent/90 text-accent-foreground text-xl font-oswald font-bold rounded-xl shadow-xl mb-6"
          disabled={balance ? balance.remainingCredits <= 0 : false}
        >
          <Camera className="h-8 w-8 mr-3" />
          Start Scanning
        </Button>

        {/* Feature Cards */}
        <div className="space-y-4">
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                <Scan className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">
                  Smart Recognition
                </h3>
                <p className="text-gray-600 font-oswald">
                  AI-powered business card scanning
                </p>
              </div>
            </div>
          </div>

          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-secondary/20 rounded-xl flex items-center justify-center">
                <Save className="h-6 w-6 text-secondary" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">
                  Secure Storage
                </h3>
                <p className="text-gray-600 font-oswald">
                  Keep all contacts organized
                </p>
              </div>
            </div>
          </div>

          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-accent/10 rounded-xl flex items-center justify-center">
                <Users className="h-6 w-6 text-accent" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">
                  Personalized Emails
                </h3>
                <p className="text-gray-600 font-oswald">
                  Send custom emails with inspirational quotes
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
}
