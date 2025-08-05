import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Camera, Upload, Search, Settings, User, Phone, Scan, Save, Users, WifiOff, Wifi } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import { offlineSimulator } from "@/lib/offline-simulator";
import { useState, useEffect } from "react";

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
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  
  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
  });

  // Check if offline simulation is currently active
  useEffect(() => {
    const checkOfflineStatus = () => {
      const isSimulating = window.fetch !== (window as any).originalFetch;
      setIsOfflineMode(isSimulating);
    };
    
    checkOfflineStatus();
    
    // Check periodically in case simulation state changes
    const interval = setInterval(checkOfflineStatus, 1000);
    return () => clearInterval(interval);
  }, []);

  const toggleOfflineMode = () => {
    offlineSimulator.toggle();
    setIsOfflineMode(!isOfflineMode);
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* Header with Settings */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center space-x-3">
            <Camera className="h-6 w-6" />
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
          {/* Brand Tagline */}
          <div className="space-y-2 mb-8">
            <h2 className="text-3xl font-bold font-oswald">Scan.</h2>
            <h2 className="text-3xl font-bold font-oswald">Save.</h2>
            <h2 className="text-3xl font-bold font-oswald">Connect.</h2>
          </div>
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

        {/* Offline Demo Button */}
        <Button
          onClick={toggleOfflineMode}
          variant="outline"
          className="w-full mb-8 border-2 border-dashed"
        >
          {isOfflineMode ? (
            <>
              <Wifi className="h-4 w-4 mr-2" />
              Go Back Online (Demo)
            </>
          ) : (
            <>
              <WifiOff className="h-4 w-4 mr-2" />
              Demo Offline Mode
            </>
          )}
        </Button>

        {/* Feature Cards */}
        <div className="space-y-4">
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center">
                <Scan className="h-6 w-6 text-primary" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">Smart Recognition</h3>
                <p className="text-gray-600 font-oswald">AI-powered business card scanning</p>
              </div>
            </div>
          </div>
          
          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-secondary/20 rounded-xl flex items-center justify-center">
                <Save className="h-6 w-6 text-secondary" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">Secure Storage</h3>
                <p className="text-gray-600 font-oswald">Keep all contacts organized</p>
              </div>
            </div>
          </div>

          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-accent/10 rounded-xl flex items-center justify-center">
                <Users className="h-6 w-6 text-accent" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">Personalized Emails</h3>
                <p className="text-gray-600 font-oswald">Send custom emails with inspirational quotes</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
}
