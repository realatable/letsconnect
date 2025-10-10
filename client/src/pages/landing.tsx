import { Button } from "@/components/ui/button";
import { ScanLine, Database, RefreshCw } from "lucide-react";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero Section - Brand Teal Background */}
      <div className="bg-[#007F7F] flex flex-col items-center justify-center text-center py-6 px-4 md:py-12 md:px-8 text-[#ffffff] font-bold mt-[0px] mb-[0px] pt-[60px] pb-[60px]">
        <div className="max-w-[640px] w-full">
          <h1 className="text-3xl md:text-5xl font-bold mb-2 text-[#ffffff]">Let's Connect</h1>
          <h2 className="text-xl md:text-3xl mb-3 md:mb-4 text-[#ffffff] font-bold">Scan. Save. Connect.</h2>
          <p className="mb-5 md:mb-6 text-sm md:text-lg max-w-md mx-auto text-[#ffffff] pt-[10px] pb-[10px] font-bold">
            Transform business cards into digital contacts instantly. Access your network anywhere, anytime.
          </p>
          <Button 
            onClick={handleLogin}
            className="hover:bg-[#D4A82E] text-white px-6 py-3 rounded-lg md:mb-3 font-bold text-[20px] bg-[#e6b933] mt-[4px] mb-[4px] pl-[30px] pr-[30px] pt-[12px] pb-[12px]"
            data-testid="button-login"
          >
            Sign In to Get Started
          </Button>
          <p className="md:text-sm font-bold text-[#ffffff] pt-[10px] pb-[10px] text-[14px]">
            Start your 10 free scans today
            <br />
            Sign in with Google, GitHub, or Email
          </p>
        </div>
      </div>
      {/* Features Section - Cream Background */}
      <div className="bg-[#F7F5F0] py-8 md:py-12 px-4">
        <div className="max-w-6xl mx-auto">
          {/* Feature Cards - Horizontal Layout matching Home Page */}
          <div className="space-y-3 mb-6 md:mb-8 md:grid md:grid-cols-3 md:gap-6 md:space-y-0">
            <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-[#007F7F]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                  <ScanLine className="h-6 w-6 text-[#007F7F]" />
                </div>
                <div>
                  <h3 className="font-bold font-oswald md:text-lg text-[#037f7f] text-[18px]">Smart Recognition</h3>
                  <p className="md:text-sm font-oswald text-[#4b5563] text-[16px]">AI-powered business card scanning</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-[#007F7F]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                  <Database className="h-6 w-6 text-[#007F7F]" />
                </div>
                <div>
                  <h3 className="font-bold font-oswald md:text-lg text-[18px] text-[#037f7f]">Secure Storage</h3>
                  <p className="md:text-sm font-oswald text-[16px] text-[#4b5563]">Keep all contacts organized</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
              <div className="flex items-center space-x-4">
                <div className="w-12 h-12 bg-[#007F7F]/10 rounded-xl flex items-center justify-center flex-shrink-0">
                  <RefreshCw className="h-6 w-6 text-[#007F7F]" />
                </div>
                <div>
                  <h3 className="font-bold font-oswald md:text-lg text-[18px] text-[#037f7f]">Sync Anywhere</h3>
                  <p className="md:text-sm font-oswald text-[16px] text-[#4b5563]">Access your contacts anytime, on any device</p>
                </div>
              </div>
            </div>
          </div>

          {/* Footer Info Boxes - Side by Side on Desktop */}
          <div className="border-t border-[#DDD] md:pt-8 pt-[0px] pb-[0px]">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
              <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
                <h3 className="text-lg md:text-xl font-bold mb-1 md:mb-2 text-[#037f7f]">Free Trial</h3>
                <p className="md:text-base text-[#4b5563] text-[16px]">Start with 10 free scans to explore our service</p>
              </div>

              <div className="bg-white rounded-xl p-4 md:p-6 shadow-sm border border-[#E0E0E0]">
                <h3 className="text-lg md:text-xl font-bold mb-1 md:mb-2 text-[#037f7f]">Multi-Device Access</h3>
                <p className="md:text-base text-[#4b5563] text-[16px]">Your contacts sync securely across all devices</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
