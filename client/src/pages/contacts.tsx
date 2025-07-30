import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Camera, Settings, Plus, Download, AlertTriangle, CreditCard, Star } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import ContactCard from "@/components/contact-card";
import { downloadAllContactsCSV } from "@/lib/csv-export";
import { useToast } from "@/hooks/use-toast";
import type { Contact } from "@/types/contact";

interface CreditsBalance {
  remainingCredits: number;
  totalCredits: number;
  usedCredits: number;
  freeTrialCredits: number;
  purchasedCredits: number;
  isFreeTrial: boolean;
}

export default function Contacts() {
  const [, setLocation] = useLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const { toast } = useToast();

  const { data: contacts = [], isLoading } = useQuery<Contact[]>({
    queryKey: ['/api/contacts', searchQuery],
    queryFn: async () => {
      const url = searchQuery 
        ? `/api/contacts?search=${encodeURIComponent(searchQuery)}`
        : '/api/contacts';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to fetch contacts');
      return response.json();
    }
  });

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
  });

  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <Button
            variant="ghost"
            onClick={() => setLocation("/")}
            className="flex items-center space-x-3 p-0 h-auto text-primary-foreground hover:bg-primary/80"
          >
            <Camera className="h-6 w-6" />
            <h1 className="font-oswald text-xl font-bold">Let's Connect</h1>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-primary/80"
            onClick={() => setLocation("/settings")}
          >
            <Settings className="h-5 w-5" />
          </Button>
        </div>
      </header>

      {/* Warning Banners */}
      {balance && balance.remainingCredits <= 0 && (
        <div className="bg-red-500 text-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5" />
              <div>
                <p className="font-medium">No Credits Remaining</p>
                <p className="text-sm opacity-90">Scanning disabled. You can still view and export contacts.</p>
              </div>
            </div>
            <Button
              onClick={() => setLocation("/billing")}
              className="bg-white text-red-500 hover:bg-gray-100 font-medium"
            >
              <CreditCard className="mr-2 h-4 w-4" />
              Buy Credits
            </Button>
          </div>
        </div>
      )}

      {balance && balance.remainingCredits > 0 && balance.remainingCredits <= 3 && (
        <div className="bg-orange-500 text-white p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertTriangle className="h-5 w-5" />
              <div>
                <p className="font-medium">Low Credits Warning</p>
                <p className="text-sm opacity-90">Only {balance.remainingCredits} {balance.remainingCredits === 1 ? 'scan' : 'scans'} remaining</p>
              </div>
            </div>
            <Button
              onClick={() => setLocation("/billing")}
              className="bg-white text-orange-500 hover:bg-gray-100 font-medium"
            >
              <Star className="mr-2 h-4 w-4" />
              Get More
            </Button>
          </div>
        </div>
      )}

      {/* Search Bar and Export */}
      <div className="sticky top-0 bg-secondary z-10 p-4 border-b border-gray-200">
        <div className="space-y-3">
          <div className="relative">
            <Input
              type="text"
              placeholder="Search contacts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
          </div>
          
          {/* Export All Button */}
          {contacts.length > 0 && (
            <Button
              onClick={() => {
                downloadAllContactsCSV(contacts);
                toast({
                  title: "Export Complete",
                  description: `${contacts.length} contacts exported to CSV file`
                });
              }}
              className="w-full"
              variant="outline"
            >
              <Download className="h-4 w-4 mr-2" />
              Export All Contacts ({contacts.length})
            </Button>
          )}
        </div>
      </div>

      {/* Contact List */}
      <main className="p-4 pb-24">
        {/* Promotional Credit Pack Card - Show when 1-3 credits remain */}
        {balance && balance.remainingCredits > 0 && balance.remainingCredits <= 3 && (
          <div className="mb-6 bg-gradient-to-r from-orange-500 to-orange-600 rounded-xl p-6 text-white shadow-lg">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center space-x-2 mb-2">
                  <Star className="h-5 w-5" />
                  <span className="font-bold text-lg">Running Low on Credits!</span>
                </div>
                <p className="text-sm opacity-90 mb-4">
                  Only {balance.remainingCredits} {balance.remainingCredits === 1 ? 'scan' : 'scans'} left. 
                  Stock up now with our Growth Pack - 250 scans for just $17.97! 
                  <span className="font-semibold">💡 Enable auto-reload to never run out again!</span>
                </p>
                <div className="flex space-x-3">
                  <Button
                    onClick={() => setLocation("/billing")}
                    className="bg-white text-orange-600 hover:bg-gray-100 font-semibold px-6"
                  >
                    <CreditCard className="mr-2 h-4 w-4" />
                    Get Growth Pack
                  </Button>
                  <Button
                    onClick={() => setLocation("/billing")}
                    variant="outline"
                    className="border-white text-white hover:bg-white/10 px-4"
                  >
                    View All
                  </Button>
                </div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-bold">$17.97</div>
                <div className="text-sm opacity-75">250 scans</div>
                <div className="text-xs opacity-75">$0.07/scan</div>
              </div>
            </div>
          </div>
        )}
        
        {isLoading ? (
          <div className="space-y-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="bg-white rounded-xl p-4 animate-pulse">
                <div className="h-6 bg-gray-200 rounded mb-2"></div>
                <div className="h-4 bg-gray-200 rounded mb-2 w-3/4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            ))}
          </div>
        ) : contacts.length > 0 ? (
          <div className="space-y-4">
            {contacts.map((contact) => (
              <ContactCard key={contact.id} contact={contact} />
            ))}
          </div>
        ) : (
          /* Empty State */
          <div className="text-center py-12">
            <Camera className="h-16 w-16 text-gray-300 mx-auto mb-4" />
            <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-2">
              {searchQuery ? "No contacts found" : "No contacts yet"}
            </h3>
            <p className="text-secondary-foreground/60 mb-6">
              {searchQuery 
                ? "Try adjusting your search terms"
                : "Start scanning business cards to build your network"
              }
            </p>
            {!searchQuery && balance && balance.remainingCredits > 0 && (
              <Button
                className="bg-primary hover:bg-primary/80"
                onClick={() => setLocation("/camera")}
              >
                <Camera className="mr-2 h-4 w-4" />
                Scan First Card
              </Button>
            )}
            {!searchQuery && balance && balance.remainingCredits <= 0 && (
              <div className="space-y-3">
                <p className="text-red-600 text-sm font-medium">No credits remaining for scanning</p>
                <Button onClick={() => setLocation("/billing")} className="bg-primary hover:bg-primary/80">
                  <CreditCard className="mr-2 h-4 w-4" />
                  Buy Credit Packs
                </Button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating Action Button */}
      <div className="fixed bottom-24 right-4 z-30">
        {balance && balance.remainingCredits > 0 ? (
          <Button
            size="lg"
            className="bg-primary hover:bg-primary/80 rounded-full w-14 h-14 shadow-lg"
            onClick={() => setLocation("/camera")}
          >
            <Plus className="h-6 w-6" />
          </Button>
        ) : (
          <Button
            size="lg"
            className="bg-red-500 hover:bg-red-600 rounded-full w-14 h-14 shadow-lg"
            onClick={() => setLocation("/billing")}
            title="No credits - Buy more to scan"
          >
            <CreditCard className="h-6 w-6" />
          </Button>
        )}
      </div>

      <BottomNavigation />
    </div>
  );
}
