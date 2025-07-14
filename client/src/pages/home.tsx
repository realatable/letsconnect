import { useEffect } from "react";
import { useLocation } from "wouter";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera, Users, CreditCard, Settings } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import { useTrial } from "@/hooks/use-trial";

export default function Home() {
  const [, setLocation] = useLocation();
  const { hasFullAccess, isTrialActive, scansRemaining } = useTrial();

  useEffect(() => {
    // Redirect to contacts if user has scanned cards before
    setLocation("/contacts");
  }, [setLocation]);

  return (
    <div className="min-h-screen bg-secondary">
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center space-x-3">
            <CreditCard className="h-8 w-8" />
            <h1 className="font-oswald text-xl font-bold">Let's Connect</h1>
          </div>
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground hover:bg-primary/80"
              onClick={() => setLocation("/settings")}
            >
              <Settings className="h-5 w-5" />
            </Button>
            {hasFullAccess && (
              <div className="bg-accent text-accent-foreground px-2 py-1 rounded-full text-xs font-bold">
                {isTrialActive ? "TRIAL" : "PRO"}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="p-4 pb-24">
        <div className="text-center mb-8">
          <h2 className="font-oswald text-2xl font-bold text-secondary-foreground mb-2">
            Welcome to Let's Connect
          </h2>
          <p className="text-secondary-foreground/70">
            Scan business cards and build your professional network
          </p>
        </div>

        <div className="space-y-4 max-w-md mx-auto">
          <Card>
            <CardContent className="p-6 text-center">
              <Camera className="h-12 w-12 text-primary mx-auto mb-4" />
              <h3 className="font-oswald text-lg font-semibold mb-2">Scan Business Cards</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Use your camera to instantly capture contact information
              </p>
              <Button 
                className="w-full bg-primary hover:bg-primary/80"
                onClick={() => setLocation("/camera")}
              >
                Start Scanning
              </Button>
              {!hasFullAccess && (
                <p className="text-xs text-muted-foreground mt-2">
                  {scansRemaining} free scans remaining
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 text-center">
              <Users className="h-12 w-12 text-primary mx-auto mb-4" />
              <h3 className="font-oswald text-lg font-semibold mb-2">Manage Contacts</h3>
              <p className="text-sm text-muted-foreground mb-4">
                View, edit, and organize your scanned contacts
              </p>
              <Button 
                variant="outline" 
                className="w-full"
                onClick={() => setLocation("/contacts")}
              >
                View Contacts
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-6 text-center">
              <CreditCard className="h-12 w-12 text-primary mx-auto mb-4" />
              <h3 className="font-oswald text-lg font-semibold mb-2">My Digital Card</h3>
              <p className="text-sm text-muted-foreground mb-4">
                Share your contact information with QR codes
              </p>
              <Button 
                variant="outline" 
                className="w-full"
                onClick={() => setLocation("/my-card")}
              >
                View My Card
              </Button>
            </CardContent>
          </Card>
        </div>
      </main>

      <BottomNavigation />
    </div>
  );
}
