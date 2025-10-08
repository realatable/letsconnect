import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { QrCode, Scan, Users, Zap } from "lucide-react";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background to-muted flex items-center justify-center p-4">
      <div className="max-w-4xl w-full space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-primary/10 mb-4">
            <QrCode className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-4xl md:text-6xl font-bold tracking-tight">
            Let's Connect
          </h1>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Transform business cards into digital contacts instantly. Scan, save, and never lose a connection again.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          <Card className="border-primary/20">
            <CardHeader>
              <Scan className="w-8 h-8 text-primary mb-2" />
              <CardTitle>Quick Scan</CardTitle>
              <CardDescription>
                Capture business cards with your camera in seconds
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="border-primary/20">
            <CardHeader>
              <Users className="w-8 h-8 text-primary mb-2" />
              <CardTitle>Smart OCR</CardTitle>
              <CardDescription>
                AI-powered text recognition for accurate contact details
              </CardDescription>
            </CardHeader>
          </Card>

          <Card className="border-primary/20">
            <CardHeader>
              <Zap className="w-8 h-8 text-primary mb-2" />
              <CardTitle>Sync Anywhere</CardTitle>
              <CardDescription>
                Access your contacts from any device, anytime
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        <div className="text-center space-y-4">
          <Button 
            size="lg" 
            onClick={handleLogin}
            className="text-lg px-8 py-6"
            data-testid="button-login"
          >
            Sign In to Get Started
          </Button>
          <p className="text-sm text-muted-foreground">
            Sign in with Google, GitHub, or email to start digitizing your network
          </p>
        </div>

        <Card className="bg-muted/50">
          <CardContent className="pt-6">
            <div className="grid md:grid-cols-2 gap-4 text-sm">
              <div>
                <h3 className="font-semibold mb-2">Free Trial Included</h3>
                <p className="text-muted-foreground">
                  Start with 20 free scans to try our service
                </p>
              </div>
              <div>
                <h3 className="font-semibold mb-2">Multi-Device Access</h3>
                <p className="text-muted-foreground">
                  Your contacts sync across all your devices
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
