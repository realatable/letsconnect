import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import OfflineBanner from "@/components/offline-banner";
import { InstallPrompt } from "@/components/InstallPrompt";
// import { UpdateNotification, useUpdateNotification } from "@/components/UpdateNotification";
import { useEffect } from "react";
import { offlineSimulator } from "@/lib/offline-simulator";

// Direct imports to fix mobile loading issue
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
import AdminDashboard from "@/pages/admin-dashboard";
import IconPreview from "@/pages/icon-preview";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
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
      <Route path="/admin-dashboard" component={AdminDashboard} />
      <Route path="/icon-preview" component={IconPreview} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  console.log("App component rendering...");
  
  // Disable update notifications for now to prevent initialization issues
  const showNotification = false;
  const handleUpdate = () => {};
  const handleDismiss = () => {};

  useEffect(() => {
    console.log("App component mounted");
    
    // Initialize subscription on first load with better error handling
    fetch('/api/subscription').catch(error => {
      console.warn('Subscription initialization warning (non-critical):', error);
    });
    
    // Initialize offline simulator only in development mode
    try {
      if (import.meta.env.DEV || import.meta.env.VITE_OFFLINE_SIMULATOR === 'true') {
        (window as any).offlineSimulator = offlineSimulator;
        console.log("Offline simulator initialized");
      } else {
        console.log("Offline simulator disabled in production");
      }
    } catch (error) {
      console.warn('Offline simulator initialization warning (non-critical):', error);
    }
  }, []);

  console.log("App component returning JSX...");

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
