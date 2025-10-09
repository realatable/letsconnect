import { Button } from "@/components/ui/button";
import { ScanLine, Database, RefreshCw } from "lucide-react";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero Section - Brand Teal Background */}
      <div className="bg-[#007F7F] text-[#FFFDF8] flex flex-col items-center justify-center text-center py-6 px-4 md:py-12 md:px-8">
        <div className="max-w-[640px] w-full">
          <h1 className="text-3xl md:text-5xl font-bold mb-2">Let's Connect</h1>
          <h2 className="text-xl md:text-3xl font-semibold mb-3 md:mb-4">Scan. Save. Connect.</h2>
          <p className="mb-5 md:mb-6 text-sm md:text-lg max-w-md mx-auto">
            Transform business cards into digital contacts instantly. Access your network anywhere, anytime.
          </p>
          <Button 
            onClick={handleLogin}
            className="bg-[#E6B933] hover:bg-[#D4A82E] text-white font-semibold px-6 py-3 rounded-lg mb-2 md:mb-3 text-base"
            data-testid="button-login"
          >
            Sign In to Get Started
          </Button>
          <p className="text-xs md:text-sm">
            Start your 10 free scans today
            <br />
            Sign in with Google, GitHub, or Email
          </p>
        </div>
      </div>

      {/* Features Section - Cream Background */}
      <div className="bg-[#F7F5F0] py-8 md:py-12 px-4">
        <div className="max-w-6xl mx-auto">
          {/* Feature Cards - 3 Column Grid on Desktop */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 mb-6 md:mb-8">
            <div className="bg-white rounded-xl p-4 md:p-6 shadow-md border border-[#E0E0E0]">
              <div className="flex flex-col items-center text-center">
                <div className="mb-3 md:mb-4 w-12 h-12 md:w-16 md:h-16 rounded-lg border-2 border-[#007F7F] flex items-center justify-center">
                  <ScanLine className="w-6 h-6 md:w-8 md:h-8 text-[#007F7F]" />
                </div>
                <h3 className="text-base md:text-lg font-bold text-[#003A42] mb-1 md:mb-2">Smart Recognition</h3>
                <p className="text-xs md:text-sm text-[#003A42]/80">AI-powered business card scanning</p>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 md:p-6 shadow-md border border-[#E0E0E0]">
              <div className="flex flex-col items-center text-center">
                <div className="mb-3 md:mb-4 w-12 h-12 md:w-16 md:h-16 rounded-lg border-2 border-[#007F7F] flex items-center justify-center">
                  <Database className="w-6 h-6 md:w-8 md:h-8 text-[#007F7F]" />
                </div>
                <h3 className="text-base md:text-lg font-bold text-[#003A42] mb-1 md:mb-2">Secure Storage</h3>
                <p className="text-xs md:text-sm text-[#003A42]/80">Keep all contacts organized</p>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 md:p-6 shadow-md border border-[#E0E0E0]">
              <div className="flex flex-col items-center text-center">
                <div className="mb-3 md:mb-4 w-12 h-12 md:w-16 md:h-16 rounded-lg border-2 border-[#007F7F] flex items-center justify-center">
                  <RefreshCw className="w-6 h-6 md:w-8 md:h-8 text-[#007F7F]" />
                </div>
                <h3 className="text-base md:text-lg font-bold text-[#003A42] mb-1 md:mb-2">Sync Anywhere</h3>
                <p className="text-xs md:text-sm text-[#003A42]/80">Access your contacts anytime, on any device</p>
              </div>
            </div>
          </div>

          {/* Footer Info Boxes - Side by Side on Desktop */}
          <div className="border-t border-[#DDD] pt-6 md:pt-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
                <h3 className="text-lg md:text-xl font-bold text-[#003A42] mb-1 md:mb-2">Free Trial</h3>
                <p className="text-sm md:text-base text-[#003A42]/80">Start with 10 free scans to explore our service</p>
              </div>

              <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
                <h3 className="text-lg md:text-xl font-bold text-[#003A42] mb-1 md:mb-2">Multi-Device Access</h3>
                <p className="text-sm md:text-base text-[#003A42]/80">Your contacts sync securely across all devices</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
