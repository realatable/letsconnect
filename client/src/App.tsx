import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import OfflineBanner from "@/components/offline-banner";
import { InstallPrompt } from "@/components/InstallPrompt";
import { useAuth } from "@/hooks/useAuth";
// import { UpdateNotification, useUpdateNotification } from "@/components/UpdateNotification";
import { useEffect } from "react";
// import { offlineSimulator } from "@/lib/offline-simulator"; // Disabled for production

// Direct imports to fix mobile loading issue
import Landing from "@/pages/landing";
import Home from "@/pages/home";
import Camera from "@/pages/camera";
import Contacts from "@/pages/contacts";
import ContactDetail from "@/pages/contact-detail";
import MyCard from "@/pages/my-card";
import Help from "@/pages/help";
import Settings from "@/pages/settings";
import Billing from "@/pages/billing";
import Checkout from "@/pages/checkout";
import SetupPayment from "@/pages/setup-payment";
import ProConnectCheckout from "@/pages/pro-connect-checkout";
import AdminDashboard from "@/pages/admin-dashboard";
import IconPreview from "@/pages/icon-preview";
import NotFound from "@/pages/not-found";

function Router() {
  // Reference: blueprint:javascript_log_in_with_replit
  const { isAuthenticated, isLoading } = useAuth();

  return (
    <Switch>
      {isLoading || !isAuthenticated ? (
        <Route path="/" component={Landing} />
      ) : (
        <>
          <Route path="/" component={Home} />
          <Route path="/camera" component={Camera} />
          <Route path="/contacts" component={Contacts} />
          <Route path="/contact/:id" component={ContactDetail} />
          <Route path="/my-card" component={MyCard} />
          <Route path="/help" component={Help} />
          <Route path="/settings" component={Settings} />
          <Route path="/billing" component={Billing} />
          <Route path="/checkout" component={Checkout} />
          <Route path="/setup-payment" component={SetupPayment} />
          <Route path="/pro-connect-checkout" component={ProConnectCheckout} />
          <Route path="/admin-dashboard" component={AdminDashboard} />
          <Route path="/icon-preview" component={IconPreview} />
        </>
      )}
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  
  // Disable update notifications for now to prevent initialization issues
  const showNotification = false;
  const handleUpdate = () => {};
  const handleDismiss = () => {};

  useEffect(() => {
    
    // Initialize subscription on first load with better error handling
    fetch('/api/subscription').catch(error => {
      console.warn('Subscription initialization warning (non-critical):', error);
    });
    
    // Offline simulator completely disabled
  }, []);


  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background font-oswald">
          <OfflineBanner />
          <Toaster />
          <Router />
          <InstallPrompt />
        </div>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
