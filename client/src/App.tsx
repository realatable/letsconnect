import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import OfflineBanner from "@/components/offline-banner";
import { InstallPrompt } from "@/components/InstallPrompt";
import { UpdateNotification, useUpdateNotification } from "@/components/UpdateNotification";
import { LoadingSpinner } from "@/components/LoadingSpinner";
import { useEffect, lazy, Suspense } from "react";
import { offlineSimulator } from "@/lib/offline-simulator";

// Lazy load components for better performance
const Home = lazy(() => import("@/pages/home"));
const Camera = lazy(() => import("@/pages/camera"));
const Contacts = lazy(() => import("@/pages/contacts"));
const ContactDetail = lazy(() => import("@/pages/contact-detail"));
const MyCard = lazy(() => import("@/pages/my-card"));
const Help = lazy(() => import("@/pages/help"));
const Settings = lazy(() => import("@/pages/settings"));
const Billing = lazy(() => import("@/pages/billing"));
const Checkout = lazy(() => import("@/pages/checkout"));
const SetupPayment = lazy(() => import("@/pages/setup-payment"));
const AdminDashboard = lazy(() => import("@/pages/admin-dashboard"));
const IconPreview = lazy(() => import("@/pages/icon-preview"));
const NotFound = lazy(() => import("@/pages/not-found"));

function Router() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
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
    </Suspense>
  );
}

function App() {
  const { showNotification, handleUpdate, handleDismiss } = useUpdateNotification();

  useEffect(() => {
    // Initialize subscription on first load
    fetch('/api/subscription').catch(console.error);
    
    // Initialize offline simulator for demo purposes
    (window as any).offlineSimulator = offlineSimulator;
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background font-oswald">
          {showNotification && (
            <UpdateNotification 
              onUpdate={handleUpdate}
              onDismiss={handleDismiss}
            />
          )}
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
