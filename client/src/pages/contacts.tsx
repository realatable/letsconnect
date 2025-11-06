import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Camera, Settings, Plus, Download, AlertTriangle, CreditCard, Star, X, Mail, CheckSquare, Square } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import ContactCard from "@/components/contact-card";
import GroupEmailDialog from "@/components/group-email-dialog";
import { downloadAllContactsCSV } from "@/lib/csv-export";
import { useToast } from "@/hooks/use-toast";
import { api } from "@/lib/api";
import type { Contact } from "@/types/contact";
import brandLogo from "@assets/updated_logo_1762464538456.png";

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
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedContacts, setSelectedContacts] = useState<Set<number>>(new Set());
  const [showGroupEmailDialog, setShowGroupEmailDialog] = useState(false);
  const { toast } = useToast();

  // Initialize search query from sessionStorage on mount
  useEffect(() => {
    const savedSearch = sessionStorage.getItem('contactsSearchQuery');
    if (savedSearch) {
      setSearchQuery(savedSearch);
    }
  }, []);

  // Save search query to sessionStorage when it changes
  useEffect(() => {
    if (searchQuery) {
      sessionStorage.setItem('contactsSearchQuery', searchQuery);
    } else {
      sessionStorage.removeItem('contactsSearchQuery');
    }
  }, [searchQuery]);

  const clearSearch = () => {
    setSearchQuery("");
  };

  const toggleSelectionMode = () => {
    setSelectionMode(!selectionMode);
    setSelectedContacts(new Set());
  };

  const toggleContactSelection = (contactId: number) => {
    const newSelected = new Set(selectedContacts);
    if (newSelected.has(contactId)) {
      newSelected.delete(contactId);
    } else {
      newSelected.add(contactId);
    }
    setSelectedContacts(newSelected);
  };

  const selectAll = () => {
    const allIds = new Set(contacts.map(c => c.id));
    setSelectedContacts(allIds);
  };

  const deselectAll = () => {
    setSelectedContacts(new Set());
  };

  const { data: contacts = [], isLoading } = useQuery<Contact[]>({
    queryKey: ['/api/contacts', searchQuery],
    queryFn: async () => {
      const url = searchQuery 
        ? `/api/contacts?search=${encodeURIComponent(searchQuery)}`
        : '/api/contacts';
      const response = await api(url, {
        credentials: 'include',
      });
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
            <img src={brandLogo} alt="Let's Connect" className="h-8 w-8 rounded-full" />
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

      {/* Search Bar and Actions */}
      <div className="sticky top-0 bg-secondary z-10 p-4 border-b border-gray-200">
        <div className="space-y-3">
          <div className="relative">
            <Input
              type="text"
              placeholder="Search contacts by name, location, company..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-10"
              data-testid="input-search-contacts"
            />
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            {searchQuery && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSearch}
                className="absolute right-1 top-1/2 transform -translate-y-1/2 h-8 w-8 p-0 hover:bg-gray-100"
                data-testid="button-clear-search"
              >
                <X className="h-4 w-4 text-gray-400" />
              </Button>
            )}
          </div>
          
          {/* Action Buttons */}
          {contacts.length > 0 && !selectionMode && (
            <div className="flex gap-2">
              <Button
                onClick={() => {
                  downloadAllContactsCSV(contacts);
                  toast({
                    title: "Export Complete",
                    description: `${contacts.length} contacts exported to CSV file`
                  });
                }}
                className="flex-1"
                variant="outline"
                data-testid="button-export-all"
              >
                <Download className="h-4 w-4 mr-2" />
                Export All
              </Button>
              <Button
                onClick={toggleSelectionMode}
                className="flex-1"
                variant="outline"
                data-testid="button-select-mode"
              >
                <CheckSquare className="h-4 w-4 mr-2" />
                Select
              </Button>
            </div>
          )}

          {/* Selection Mode Actions */}
          {selectionMode && (
            <div className="space-y-2">
              <div className="flex gap-2">
                <Button
                  onClick={selectAll}
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  data-testid="button-select-all"
                >
                  Select All
                </Button>
                <Button
                  onClick={deselectAll}
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  data-testid="button-deselect-all"
                >
                  Deselect All
                </Button>
                <Button
                  onClick={toggleSelectionMode}
                  variant="outline"
                  size="sm"
                  data-testid="button-cancel-selection"
                >
                  Cancel
                </Button>
              </div>
              <Button
                onClick={() => {
                  if (selectedContacts.size === 0) {
                    toast({
                      title: "No contacts selected",
                      description: "Please select at least one contact to send email",
                      variant: "destructive"
                    });
                    return;
                  }
                  setShowGroupEmailDialog(true);
                }}
                className="w-full bg-primary hover:bg-primary/80"
                disabled={selectedContacts.size === 0}
                data-testid="button-send-group-email"
              >
                <Mail className="h-4 w-4 mr-2" />
                Send Group Email ({selectedContacts.size})
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Contact List */}
      <main className="p-4 pb-24">

        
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
              <ContactCard 
                key={contact.id} 
                contact={contact}
                selectionMode={selectionMode}
                isSelected={selectedContacts.has(contact.id)}
                onToggleSelection={() => toggleContactSelection(contact.id)}
              />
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

      {/* Group Email Dialog */}
      <GroupEmailDialog
        open={showGroupEmailDialog}
        onOpenChange={setShowGroupEmailDialog}
        selectedContactIds={Array.from(selectedContacts)}
        onSuccess={() => {
          setSelectionMode(false);
          setSelectedContacts(new Set());
        }}
      />
    </div>
  );
}
