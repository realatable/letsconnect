import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, Check, Zap, Users, Crown, Star, CreditCard } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";

interface CreditPack {
  name: string;
  price: number;
  scans: number;
  perScanPrice: number;
  notes: string;
  icon: React.ReactNode;
  popular?: boolean;
}

const creditPacks: CreditPack[] = [
  {
    name: "Micro Pack",
    price: 4.99,
    scans: 30,
    perScanPrice: 0.166,
    notes: "Entry pack for light/casual users",
    icon: <Zap className="h-5 w-5" />
  },
  {
    name: "Growth Pack", 
    price: 17.99,
    scans: 250,
    perScanPrice: 0.072,
    notes: "Great value jump from Micro, ideal for moderate users",
    icon: <Star className="h-5 w-5" />,
    popular: true
  },
  {
    name: "Power Pack",
    price: 59.99,
    scans: 1000,
    perScanPrice: 0.060,
    notes: "Best value per scan, great for frequent users",
    icon: <Crown className="h-5 w-5" />
  },
  {
    name: "Enterprise Pack",
    price: 129.99,
    scans: 3250,
    perScanPrice: 0.040,
    notes: "Excellent bulk discount for teams and orgs",
    icon: <Users className="h-5 w-5" />
  }
];

interface CreditsBalance {
  balance: number;
}

interface BillingSettings {
  enabled: boolean;
  threshold: number;
  packId: string;
}

export default function Billing() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [autoReload, setAutoReload] = useState(false);
  const [selectedPackForAutoReload, setSelectedPackForAutoReload] = useState('growth');
  const [threshold, setThreshold] = useState(5); // Default threshold is 5 credits

  const { data: balance, isLoading } = useQuery<CreditsBalance>({
    queryKey: ['/api/billing/balance'],
  });

  const { data: billingSettings } = useQuery<BillingSettings>({
    queryKey: ['/api/billing/settings'],
  });

  // Update local state when billing settings load
  useEffect(() => {
    if (billingSettings) {
      setAutoReload(billingSettings.enabled);
      setSelectedPackForAutoReload(billingSettings.packId || 'growth');
      setThreshold(billingSettings.threshold || 5);
    }
  }, [billingSettings]);

  const autoReloadMutation = useMutation({
    mutationFn: async (settings: { enabled: boolean; packId: string; threshold: number }) => {
      const response = await apiRequest('POST', '/api/billing/settings', settings);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/billing/settings'] });
      toast({
        title: "Auto-reload updated",
        description: autoReload ? "Auto-reload is now enabled" : "Auto-reload is now disabled"
      });
    },
    onError: async (error: any) => {
      // Try to extract the actual error message from the response
      let errorMessage = "Failed to update auto-reload settings";
      
      if (error?.message) {
        errorMessage = error.message;
      } else if (error?.response) {
        try {
          const errorData = await error.response.json();
          errorMessage = errorData.error || errorMessage;
        } catch {
          // If parsing fails, use default message
        }
      }
      
      toast({
        title: "Auto-reload Error",
        description: errorMessage,
        variant: "destructive",
        ...(errorMessage.includes("payment method") && {
          action: (
            <Button 
              variant="outline" 
              size="sm"
              onClick={() => setLocation("/setup-payment")}
              className="text-xs"
            >
              Add Payment Method
            </Button>
          )
        })
      });
    }
  });

  const handleAutoReloadChange = (enabled: boolean) => {
    setAutoReload(enabled);
    autoReloadMutation.mutate({
      enabled,
      packId: selectedPackForAutoReload,
      threshold
    });
  };

  const handlePackSelectionChange = (packId: string) => {
    setSelectedPackForAutoReload(packId);
    if (autoReload) {
      autoReloadMutation.mutate({
        enabled: true,
        packId,
        threshold
      });
    }
  };

  const handlePurchase = (pack: CreditPack) => {
    const packId = pack.name.toLowerCase().replace(' pack', '');
    setLocation(`/checkout?pack=${packId}&autoReload=false`);
  };



  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-primary/80"
            onClick={() => setLocation("/settings")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-oswald text-xl font-bold">Billing & Credits</h1>
          <div className="w-8" />
        </div>
      </header>
      <div className="p-4 space-y-6">
        {/* Current Credits Display */}
        <Card>
          <CardHeader>
            <CardTitle className="text-center">Current Balance</CardTitle>
          </CardHeader>
          <CardContent className="text-center">
            <div className="text-3xl font-bold text-primary mb-2">
              {isLoading ? "--" : balance?.balance || 0}
            </div>
            <p className="text-gray-600">Scans remaining</p>
          </CardContent>
        </Card>


        {/* Auto-Reload Settings */}
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-blue-900">
              <Zap className="h-5 w-5" />
              Auto-Reload
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-blue-900">Never run out of credits</p>
                  <p className="text-sm text-blue-700">Automatically charges your saved payment method when you have {threshold} or fewer credits</p>
                </div>
                <Switch
                  checked={autoReload}
                  onCheckedChange={handleAutoReloadChange}
                  data-testid="switch-autoreload"
                />
              </div>
              
              {autoReload && (
                <div className="space-y-3 pt-3 border-t border-blue-200">
                  <div>
                    <label className="text-sm font-medium text-blue-900 block mb-2">
                      Auto-purchase credit pack:
                    </label>
                    <select 
                      value={selectedPackForAutoReload}
                      onChange={(e) => handlePackSelectionChange(e.target.value)}
                      className="w-full p-2 border border-blue-300 rounded-md bg-white"
                      data-testid="select-autoreload-pack"
                    >
                      <option value="micro">Micro Pack - $4.49 (30 scans) - 10% OFF!</option>
                      <option value="growth">Growth Pack - $16.19 (250 scans) - 10% OFF! ⭐ Recommended</option>
                      <option value="power">Power Pack - $53.99 (1000 scans) - 10% OFF!</option>
                    </select>
                  </div>
                  <div className="bg-blue-100 p-3 rounded-md">
                    <p className="text-xs text-blue-800">
                      <Zap className="h-4 w-4 inline mr-1" />
                      Your saved payment method will be charged automatically at the discounted price when you reach {threshold} credits or fewer. 
                      Auto-reload can be disabled anytime.
                    </p>
                    <p className="text-xs text-green-700 mt-1 font-medium">
                      💰 Auto-reload saves 10% - no checkout required!
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>


        {/* Credit Packs */}
        <div className="space-y-4" data-credit-packs>
          <h2 className="font-oswald text-xl font-semibold text-[#ffffff]">
            Pay-as-you-go Credit Packs
          </h2>
          <p className="text-sm text-[#ffffff]">
            Purchase scan credits that never expire. Use them whenever you need to scan business cards.
          </p>

          <div className="grid gap-4">
            {creditPacks.map((pack) => (
              <Card key={pack.name} className={`relative ${pack.popular ? 'ring-2 ring-primary' : ''}`}>
                {pack.popular && (
                  <Badge className="absolute -top-2 left-4 bg-primary text-primary-foreground">
                    Most Popular
                  </Badge>
                )}
                <CardContent className="p-6">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="p-2 bg-primary/10 rounded-lg text-primary">
                        {pack.icon}
                      </div>
                      <div>
                        <h3 className="font-oswald text-lg font-semibold text-gray-900">{pack.name}</h3>
                        <p className="text-sm text-gray-700">{pack.notes}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-2xl font-bold text-gray-900">${pack.price}</div>
                      <div className="text-sm text-gray-700">{pack.scans} scans</div>
                    </div>
                  </div>
                  
                  <div className="flex items-center justify-between">
                    <div className="text-sm text-gray-700">
                      ${pack.perScanPrice.toFixed(2)} per scan
                    </div>
                    <Button 
                      onClick={() => handlePurchase(pack)}
                      className={pack.popular ? 'bg-primary hover:bg-primary/80' : ''}
                      variant={pack.popular ? 'default' : 'outline'}
                    >
                      Purchase
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* Custom Pack */}
            <Card className="border-dashed">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-gray-100 rounded-lg text-gray-600">
                      <Users className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-oswald text-lg font-semibold text-gray-900">Custom Pack</h3>
                      <p className="text-sm text-gray-700">Tailored for high-volume needs with potential volume pricing tiers</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-semibold text-gray-900">Custom</div>
                    <div className="text-sm text-gray-700">10,000+ scans</div>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-4">
                  <div className="text-sm text-gray-700">
                    Negotiated pricing
                  </div>
                  <Button 
                    variant="outline" 
                    onClick={() => window.location.href = 'mailto:support@realatable.io?subject=Custom Credit Pack Inquiry'}
                  >
                    Contact Us
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>



        {/* Benefits */}
        <Card>
          <CardHeader>
            <CardTitle>Why Credit Packs?</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">Credits never expire</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">Pay only for what you use</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">Better pricing with larger packs</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">No monthly commitments</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">Volume discounts for teams</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <BottomNavigation />
    </div>
  );
}