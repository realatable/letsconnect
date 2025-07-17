import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Camera, Settings, Plus, Download } from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";
import ContactCard from "@/components/contact-card";
import { downloadAllContactsCSV } from "@/lib/csv-export";
import { useToast } from "@/hooks/use-toast";
import type { Contact } from "@/types/contact";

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
            {!searchQuery && (
              <Button
                className="bg-primary hover:bg-primary/80"
                onClick={() => setLocation("/camera")}
              >
                <Camera className="mr-2 h-4 w-4" />
                Scan First Card
              </Button>
            )}
          </div>
        )}
      </main>

      {/* Floating Action Button */}
      <div className="fixed bottom-24 right-4 z-30">
        <Button
          size="lg"
          className="bg-primary hover:bg-primary/80 rounded-full w-14 h-14 shadow-lg"
          onClick={() => setLocation("/camera")}
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>

      <BottomNavigation />
    </div>
  );
}
