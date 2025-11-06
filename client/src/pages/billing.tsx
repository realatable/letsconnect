import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  ArrowLeft,
  Check,
  Zap,
  Users,
  Crown,
  Star,
  CreditCard,
  Sparkles,
  X,
} from "lucide-react";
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
    icon: <Zap className="h-5 w-5" />,
  },
  {
    name: "Growth Pack",
    price: 17.99,
    scans: 250,
    perScanPrice: 0.072,
    notes: "Great value jump from Micro, ideal for moderate users",
    icon: <Star className="h-5 w-5" />,
    popular: true,
  },
];

interface CreditsBalance {
  balance: number;
}

interface BillingSettings {
  enabled: boolean;
  threshold: number;
  packId: string;
}

interface SubscriptionStatus {
  planType: string;
  subscriptionStatus: string | null;
  isProConnect: boolean;
  creditBalance: number;
  currentPeriodEnd: string | null;
  monthlyScanCount: number;
  hasPaymentMethod: boolean;
}

export default function Billing() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [autoReload, setAutoReload] = useState(false);
  const [selectedPackForAutoReload, setSelectedPackForAutoReload] =
    useState("growth");
  const [threshold, setThreshold] = useState(5); // Default threshold is 5 credits

  // Handle Stripe Checkout redirect responses
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const success = urlParams.get("success");
    const canceled = urlParams.get("canceled");

    if (success === "true") {
      toast({
        title: "Pro Connect Activated! 🎉",
        description: "Your subscription is now active with unlimited scans!",
      });
      // Clean up URL
      window.history.replaceState({}, "", "/billing");
      // Invalidate queries to refresh subscription status
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
    } else if (canceled === "true") {
      toast({
        title: "Checkout Canceled",
        description:
          "You can start Pro Connect checkout again whenever you're ready.",
        variant: "default",
      });
      // Clean up URL
      window.history.replaceState({}, "", "/billing");
    }
  }, [toast]);

  const { data: balance, isLoading } = useQuery<CreditsBalance>({
    queryKey: ["/api/billing/balance"],
  });

  const { data: billingSettings } = useQuery<BillingSettings>({
    queryKey: ["/api/billing/settings"],
  });

  const { data: subscriptionStatus } = useQuery<SubscriptionStatus>({
    queryKey: ["/api/subscription/status"],
  });

  // Update local state when billing settings load
  useEffect(() => {
    if (billingSettings) {
      setAutoReload(billingSettings.enabled);
      setSelectedPackForAutoReload(billingSettings.packId || "growth");
      setThreshold(billingSettings.threshold || 5);
    }
  }, [billingSettings]);

  const autoReloadMutation = useMutation({
    mutationFn: async (settings: {
      enabled: boolean;
      packId: string;
      threshold: number;
    }) => {
      const response = await apiRequest(
        "POST",
        "/api/billing/settings",
        settings,
      );
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/billing/settings"] });
      toast({
        title: "Auto-reload updated",
        description: autoReload
          ? "Auto-reload is now enabled"
          : "Auto-reload is now disabled",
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
          ),
        }),
      });
    },
  });

  const handleAutoReloadChange = (enabled: boolean) => {
    setAutoReload(enabled);
    autoReloadMutation.mutate({
      enabled,
      packId: selectedPackForAutoReload,
      threshold,
    });
  };

  const handlePackSelectionChange = (packId: string) => {
    setSelectedPackForAutoReload(packId);
    if (autoReload) {
      autoReloadMutation.mutate({
        enabled: true,
        packId,
        threshold,
      });
    }
  };

  const handlePurchase = (pack: CreditPack) => {
    const packId = pack.name.toLowerCase().replace(" pack", "");
    setLocation(`/checkout?pack=${packId}&autoReload=false`);
  };

  const cancelProConnectMutation = useMutation({
    mutationFn: async () => {
      const response = await apiRequest(
        "DELETE",
        "/api/subscription/pro-connect",
        {},
      );
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/subscription/status"] });
      toast({
        title: "Subscription canceled",
        description: "Your Pro Connect subscription has been canceled.",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Cancellation failed",
        description: error.message || "Failed to cancel subscription",
        variant: "destructive",
      });
    },
  });

  const handleCancelProConnect = () => {
    if (
      confirm("Are you sure you want to cancel your Pro Connect subscription?")
    ) {
      cancelProConnectMutation.mutate();
    }
  };

  const [isNavigatingToCheckout, setIsNavigatingToCheckout] = useState(false);

  const handleStartProConnect = () => {
    if (isNavigatingToCheckout) return; // Prevent double-click
    setIsNavigatingToCheckout(true);
    setLocation("/pro-connect-checkout");
  };

  const isProConnectActive = subscriptionStatus?.isProConnect;
  const isProConnectIncomplete =
    subscriptionStatus?.planType === "pro_connect" &&
    (subscriptionStatus?.subscriptionStatus === "incomplete" ||
      subscriptionStatus?.subscriptionStatus === "past_due");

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
            data-testid="button-back"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-oswald text-xl font-bold">Billing & Plans</h1>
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

        {/* Incomplete Pro Connect Banner */}
        {isProConnectIncomplete && (
          <Card
            className="border-2 border-amber-400 bg-amber-50"
            data-testid="card-incomplete-subscription"
          >
            <CardContent className="p-6 space-y-4">
              <div className="flex items-start gap-3">
                <Sparkles className="h-6 w-6 text-amber-600 flex-shrink-0 mt-1" />
                <div className="flex-1">
                  <h3 className="font-bold text-amber-900 text-lg">
                    Almost there!
                  </h3>
                  <p className="text-amber-800 mt-1">
                    Finish your payment to activate Pro Connect and start
                    enjoying unlimited scans.
                  </p>
                </div>
              </div>
              <Button
                onClick={handleStartProConnect}
                disabled={isNavigatingToCheckout}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white"
                data-testid="button-complete-setup"
              >
                {isNavigatingToCheckout ? "Loading..." : "Complete Setup"}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Pro Connect Hero Card (shown to non-subscribers) */}
        {!isProConnectActive && !isProConnectIncomplete && (
          <Card
            className="relative overflow-hidden border-2 border-amber-400 shadow-xl"
            data-testid="card-pro-connect"
          >
            {/* Gradient Background */}
            <div className="absolute inset-0 bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 opacity-60" />

            <CardContent className="relative p-6 space-y-4">
              {/* Limited-Time Offer Badge */}
              <div className="flex justify-center">
                <Badge className="bg-gradient-to-r from-amber-500 to-orange-500 text-white px-4 py-1 text-sm">
                  <Sparkles className="h-3 w-3 mr-1" />
                  Limited-Time Offer
                </Badge>
              </div>

              {/* Hero Content */}
              <div className="text-center space-y-3">
                <h2 className="font-oswald text-3xl font-bold text-gray-900">
                  Pro Connect
                </h2>
                <p className="text-lg text-gray-700 font-medium">
                  Unlimited scans, zero limits - connect without counting
                  credits
                </p>

                {/* Price */}
                <div className="flex items-baseline justify-center gap-2">
                  <span className="text-5xl font-bold text-primary">$7.99</span>
                  <span className="text-xl text-gray-600">/month</span>
                </div>

                {/* Benefits */}
                <div className="pt-4 space-y-2">
                  <div className="flex items-center justify-center gap-2">
                    <Check className="h-5 w-5 text-green-600" />
                    <span className="text-gray-800">
                      Unlimited scans for active networkers
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <Check className="h-5 w-5 text-green-600" />
                    <span className="text-gray-800">
                      No credit counting or top-ups
                    </span>
                  </div>
                  <div className="flex items-center justify-center gap-2">
                    <Check className="h-5 w-5 text-green-600" />
                    <span className="text-gray-800">Cancel anytime</span>
                  </div>
                </div>

                {/* CTA Button */}
                <Button
                  onClick={handleStartProConnect}
                  disabled={isNavigatingToCheckout}
                  size="lg"
                  className="w-full bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white font-bold text-lg shadow-lg disabled:opacity-50"
                  data-testid="button-start-pro-connect"
                >
                  {isNavigatingToCheckout ? "Loading..." : "Start Pro Connect"}
                </Button>

                {/* iOS Popup Note */}
                <p className="text-center text-sm text-gray-600 mt-2">
                  💡 Turn off Safari pop-up blocker (iOS)
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Subscription Management Card (shown to Pro Connect subscribers) */}
        {isProConnectActive && subscriptionStatus && (
          <Card
            className="border-amber-400"
            data-testid="card-subscription-management"
          >
            <CardHeader className="bg-gradient-to-r from-amber-50 to-orange-50">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Crown className="h-5 w-5 text-amber-600" />
                  Pro Connect
                </CardTitle>
                <Badge className="bg-green-600 text-white">Active</Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-gray-600">Plan</p>
                  <p className="font-semibold">Pro Connect</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Status</p>
                  <p className="font-semibold capitalize">
                    {subscriptionStatus.subscriptionStatus || "Active"}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Monthly Scans</p>
                  <p className="font-semibold">
                    {subscriptionStatus.monthlyScanCount || 0} scans
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Renews On</p>
                  <p className="font-semibold">
                    {subscriptionStatus.currentPeriodEnd
                      ? new Date(
                          subscriptionStatus.currentPeriodEnd,
                        ).toLocaleDateString()
                      : "N/A"}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={handleCancelProConnect}
                  disabled={cancelProConnectMutation.isPending}
                  className="w-full text-red-600 border-red-300 hover:bg-red-50"
                  data-testid="button-cancel-subscription"
                >
                  {cancelProConnectMutation.isPending
                    ? "Canceling..."
                    : "Cancel Subscription"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Auto-Reload Settings (hidden for Pro Connect users) */}
        {!isProConnectActive && (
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
                    <p className="font-medium text-blue-900">
                      Never run out of credits
                    </p>
                    <p className="text-sm text-blue-700">
                      Automatically charges your saved payment method when you
                      have {threshold} or fewer credits
                    </p>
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
                        onChange={(e) =>
                          handlePackSelectionChange(e.target.value)
                        }
                        className="w-full p-2 border border-blue-300 rounded-md bg-white"
                        data-testid="select-autoreload-pack"
                      >
                        <option value="micro">
                          Micro Pack - $4.49 (30 scans) - 10% OFF!
                        </option>
                        <option value="growth">
                          Growth Pack - $16.19 (250 scans) - 10% OFF! ⭐
                          Recommended
                        </option>
                      </select>
                    </div>
                    <div className="bg-blue-100 p-3 rounded-md">
                      <p className="text-xs text-blue-800">
                        <Zap className="h-4 w-4 inline mr-1" />
                        Your saved payment method will be charged automatically
                        at the discounted price when you reach {threshold}{" "}
                        credits or fewer. Auto-reload can be disabled anytime.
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
        )}

        {/* Credit Packs (hidden for Pro Connect users) */}
        {!isProConnectActive && (
          <div className="space-y-4" data-credit-packs>
            <h2 className="font-oswald text-xl font-semibold text-[#ffffff]">
              Pay-as-you-go Credit Packs
            </h2>
            <p className="text-sm text-[#ffffff]">
              Purchase scan credits that never expire. Use them whenever you
              need to scan business cards.
            </p>

            <div className="grid gap-4">
              {creditPacks.map((pack) => (
                <Card
                  key={pack.name}
                  className={`relative ${pack.popular ? "ring-2 ring-primary" : ""}`}
                >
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
                          <h3 className="font-oswald text-lg font-semibold text-gray-900">
                            {pack.name}
                          </h3>
                          <p className="text-sm text-gray-700">{pack.notes}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold text-gray-900">
                          ${pack.price}
                        </div>
                        <div className="text-sm text-gray-700">
                          {pack.scans} scans
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div className="text-sm text-gray-700">
                        ${pack.perScanPrice.toFixed(2)} per scan
                      </div>
                      <Button
                        onClick={() => handlePurchase(pack)}
                        className={
                          pack.popular ? "bg-primary hover:bg-primary/80" : ""
                        }
                        variant={pack.popular ? "default" : "outline"}
                      >
                        Purchase
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        {/* Benefits */}
        <Card>
          <CardHeader>
            <CardTitle>Why Flexible Plans?</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">
                  Choose what fits you best
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">No wasted spend</span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">
                  Seamless experience
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Check className="h-4 w-4 text-green-600" />
                <span className="text-sm text-gray-800">
                  Simple, transparent pricing
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      <BottomNavigation />
    </div>
  );
}
