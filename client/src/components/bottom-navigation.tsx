import React from "react";
import { useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Camera, Users, CreditCard, Home, HelpCircle, BarChart3 } from "lucide-react";

export default function BottomNavigation() {
  const [location, setLocation] = useLocation();

  // Check subscription status to determine if admin tab should show
  const { data: subscription } = useQuery({
    queryKey: ['/api/subscription'],
  });

  // Show admin tab only for Enterprise Pack customers
  const showAdminTab = (subscription as any)?.plan === 'Enterprise Pack' || 
                      (subscription as any)?.isEnterprise;

  const baseNavItems = [
    { path: "/", icon: Home, label: "Home" },
    { path: "/contacts", icon: Users, label: "Contacts" },
    { path: "/camera", icon: Camera, label: "Scan" },
    { path: "/my-card", icon: CreditCard, label: "Business Card" },
    { path: "/help", icon: HelpCircle, label: "Help" },
  ];

  // Only add admin tab for Enterprise Pack users in production
  const navItems = showAdminTab 
    ? [...baseNavItems, { path: "/admin-dashboard", icon: BarChart3, label: "Admin" }]
    : baseNavItems;

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-40">
      <div className="flex items-center justify-around py-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location === item.path;
          const isScanButton = item.path === "/camera";

          if (isScanButton) {
            return (
              <Button
                key={item.path}
                onClick={() => setLocation(item.path)}
                className="flex flex-col items-center p-3 bg-accent text-accent-foreground rounded-2xl mt-0 shadow-lg hover:bg-accent/80"
              >
                <Icon className="h-6 w-6 mb-1" />
                <span className="text-xs font-oswald">{item.label}</span>
              </Button>
            );
          }

          return (
            <Button
              key={item.path}
              variant="ghost"
              onClick={() => setLocation(item.path)}
              className={`flex flex-col items-center p-3 ${
                isActive 
                  ? "text-primary" 
                  : "text-secondary-foreground/60 hover:text-secondary-foreground"
              }`}
            >
              <Icon className="h-5 w-5 mb-1" />
              <span className="text-xs font-oswald">{item.label}</span>
            </Button>
          );
        })}
      </div>
    </nav>
  );
}
