import { Button } from "@/components/ui/button";
import { ScanLine, Database, RefreshCw } from "lucide-react";
import bannerBg from "@assets/Realatable Lets Connect Banner (Website) (1)_1762202079855.png";

export default function Landing() {
  const handleLogin = () => {
    window.location.href = "/api/login";
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hero Section - Banner Background */}
      <div 
        className="relative flex items-center py-12 px-4 md:py-16 md:px-8 text-[#ffffff] font-bold min-h-[500px] md:min-h-[600px] bg-black"
        style={{
          backgroundImage: `url(${bannerBg})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat'
        }}
      >
        <div className="max-w-7xl w-full mx-auto">
          <div className="max-w-[600px]">
            <h1 className="text-3xl md:text-5xl font-bold mb-3 text-[#ffffff]">Let's Connect</h1>
            <h2 className="text-xl md:text-3xl mb-4 md:mb-5 text-[#ffffff] font-bold">Scan, Save, Connect.</h2>
            <p className="mb-6 md:mb-8 text-sm md:text-lg text-[#ffffff] font-bold">
              Turn every business card into a genuine relationship.<br />
              All in one simple, human-centered app
            </p>
            <Button 
              onClick={handleLogin}
              className="bg-[#e6b933] hover:bg-[#D4A82E] text-white font-bold text-[18px] md:text-[20px] rounded-lg px-[24px] md:px-[30px] py-[20px] md:py-[24px] mb-4"
              data-testid="button-login"
            >
              Sign In to Get Started
            </Button>
            <p className="text-sm md:text-base font-bold text-[#ffffff]">
              Start your 10 free scans today
            </p>
          </div>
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
