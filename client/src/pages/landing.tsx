import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScanLine, Database, RefreshCw } from "lucide-react";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero Section - Teal Background */}
      <div className="bg-primary text-primary-foreground py-16 px-4 flex-1 flex items-center justify-center">
        <div className="max-w-3xl w-full text-center space-y-8">
          <div className="space-y-4">
            <h1 className="font-oswald text-5xl md:text-7xl font-bold tracking-tight">
              Let's Connect.
            </h1>
            <h2 className="font-oswald text-3xl md:text-5xl font-bold tracking-tight">
              Scan. Save. Connect.
            </h2>
            <p className="text-lg md:text-xl text-primary-foreground/90 max-w-2xl mx-auto pt-4">
              Transform business cards into digital contacts instantly.
              <br />
              Access your network anywhere, anytime.
            </p>
          </div>

          <div className="space-y-4">
            <Button 
              size="lg" 
              onClick={handleLogin}
              className="bg-accent hover:bg-accent/90 text-accent-foreground font-oswald text-xl px-12 py-7 rounded-full"
              data-testid="button-login"
            >
              Sign In to Get Started
            </Button>
            <div className="space-y-1">
              <p className="text-primary-foreground/90 font-medium">
                Start your 10 free scans today
              </p>
              <p className="text-primary-foreground/80 text-sm">
                Sign in with Google, Github, or email
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Features Section - Cream Background */}
      <div className="bg-background py-12 px-4">
        <div className="max-w-6xl mx-auto">
          {/* Feature Cards */}
          <div className="grid md:grid-cols-3 gap-6 mb-8">
            <Card className="bg-white border-border">
              <CardHeader className="text-center pb-4">
                <div className="mx-auto mb-3 w-16 h-16 rounded-lg border-2 border-primary flex items-center justify-center">
                  <ScanLine className="w-8 h-8 text-primary" />
                </div>
                <CardTitle className="font-oswald text-xl text-primary">Smart Recognition</CardTitle>
                <CardDescription className="text-base">
                  AI-powered business card scanning
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="bg-white border-border">
              <CardHeader className="text-center pb-4">
                <div className="mx-auto mb-3 w-16 h-16 rounded-lg border-2 border-primary flex items-center justify-center">
                  <Database className="w-8 h-8 text-primary" />
                </div>
                <CardTitle className="font-oswald text-xl text-primary">Secure Storage</CardTitle>
                <CardDescription className="text-base">
                  Keep all contacts organized
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="bg-white border-border">
              <CardHeader className="text-center pb-4">
                <div className="mx-auto mb-3 w-16 h-16 rounded-lg border-2 border-primary flex items-center justify-center">
                  <RefreshCw className="w-8 h-8 text-primary" />
                </div>
                <CardTitle className="font-oswald text-xl text-primary">Sync Anywhere</CardTitle>
                <CardDescription className="text-base">
                  Access your contacts anytime, on any device
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          {/* Info Boxes */}
          <div className="grid md:grid-cols-2 gap-6">
            <Card className="bg-white border-border">
              <CardContent className="pt-6">
                <h3 className="font-oswald text-2xl font-semibold text-primary mb-2">Free Trial</h3>
                <p className="text-muted-foreground">
                  Start with 10 free scans to explore our service
                </p>
              </CardContent>
            </Card>

            <Card className="bg-white border-border">
              <CardContent className="pt-6">
                <h3 className="font-oswald text-2xl font-semibold text-primary mb-2">Multi-Device Access</h3>
                <p className="text-muted-foreground">
                  Your contacts sync securely across all devices
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
