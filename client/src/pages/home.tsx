import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Camera, Upload, Search, Settings, User, Phone, Scan, Save, Users } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import { useTrial } from "@/hooks/use-trial";

export default function Home() {
  const [, setLocation] = useLocation();
  const { hasFullAccess, scansRemaining } = useTrial();

  return (
    <div className="min-h-screen bg-background pb-20">
      {/* OSWALD Hero Section - matching design mockup */}
      <div className="bg-primary text-primary-foreground px-6 py-12">
        <div className="max-w-md mx-auto text-center">
          {/* OSWALD Brand */}
          <h1 className="text-5xl font-bold font-oswald mb-4 tracking-wider">OSWALD</h1>
          
          {/* Brand Tagline */}
          <div className="space-y-2 mb-8">
            <h2 className="text-2xl font-bold font-oswald">Scan.</h2>
            <h2 className="text-2xl font-bold font-oswald">Save.</h2>
            <h2 className="text-2xl font-bold font-oswald">Connect.</h2>
          </div>
          
          {/* Scan Status */}
          <div className="bg-primary-foreground/10 rounded-xl p-4 mb-6 border border-primary-foreground/20">
            <div className="flex items-center justify-between">
              <span className="font-medium font-oswald">Scans Available</span>
              <span className="text-2xl font-bold font-oswald">
                {hasFullAccess ? "∞" : scansRemaining}
              </span>
            </div>
            {!hasFullAccess && scansRemaining <= 2 && (
              <p className="text-sm text-primary-foreground/70 mt-2 font-oswald">
                Upgrade to Pro for unlimited scanning
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Main Action */}
      <div className="px-6 py-8">
        <Button
          onClick={() => setLocation("/camera")}
          className="w-full h-20 bg-accent hover:bg-accent/90 text-accent-foreground text-xl font-oswald font-bold rounded-xl shadow-xl mb-8"
          disabled={!hasFullAccess && scansRemaining <= 0}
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
                <h3 className="font-bold font-oswald text-lg text-foreground">Smart Recognition</h3>
                <p className="text-muted-foreground font-oswald">AI-powered business card scanning</p>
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
                <p className="text-muted-foreground font-oswald">Keep all contacts organized</p>
              </div>
            </div>
          </div>

          <div className="bg-card p-6 rounded-xl border border-border shadow-sm">
            <div className="flex items-center space-x-4">
              <div className="w-12 h-12 bg-accent/10 rounded-xl flex items-center justify-center">
                <Users className="h-6 w-6 text-accent" />
              </div>
              <div>
                <h3 className="font-bold font-oswald text-lg text-foreground">Easy Sharing</h3>
                <p className="text-muted-foreground font-oswald">Export and connect instantly</p>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Access */}
        <div className="mt-8 grid grid-cols-2 gap-4">
          <Button
            onClick={() => setLocation("/contacts")}
            variant="outline"
            className="h-16 flex-col space-y-1 font-oswald"
          >
            <Phone className="h-5 w-5" />
            <span>Contacts</span>
          </Button>
          
          <Button
            onClick={() => setLocation("/settings")}
            variant="outline"
            className="h-16 flex-col space-y-1 font-oswald"
          >
            <Settings className="h-5 w-5" />
            <span>Settings</span>
          </Button>
        </div>
      </div>

      <BottomNavigation />
    </div>
  );
}
