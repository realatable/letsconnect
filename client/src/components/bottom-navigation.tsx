import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Camera, Users, CreditCard, Home } from "lucide-react";

export default function BottomNavigation() {
  const [location, setLocation] = useLocation();

  const navItems = [
    { path: "/", icon: Home, label: "Home" },
    { path: "/contacts", icon: Users, label: "Contacts" },
    { path: "/camera", icon: Camera, label: "Scan" },
    { path: "/my-card", icon: CreditCard, label: "My Card" },
  ];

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
                className="flex flex-col items-center p-3 bg-primary text-primary-foreground rounded-2xl -mt-4 shadow-lg hover:bg-primary/80"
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
