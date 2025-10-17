import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Share, Download, Mail, Phone } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { downloadCSV } from "@/lib/csv-export";
import ProfileAvatar from "@/components/profile-avatar";
import type { Contact } from "@/types/contact";

interface ContactCardProps {
  contact: Contact;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelection?: () => void;
}

export default function ContactCard({ contact, selectionMode = false, isSelected = false, onToggleSelection }: ContactCardProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();

  const handleShare = async () => {
    const shareData = {
      title: contact.name || 'Contact',
      text: `${contact.name}${contact.company ? ` - ${contact.company}` : ''}`,
      url: window.location.href + `contact/${contact.id}`
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (error) {
        // User cancelled or error occurred
      }
    } else {
      navigator.clipboard.writeText(`${shareData.title}\n${shareData.text}`);
      toast({ title: "Contact info copied to clipboard" });
    }
  };

  const handleExport = () => {
    try {
      const filename = `${contact.name?.replace(/[^a-zA-Z0-9]/g, '_') || 'contact'}.csv`;
      downloadCSV([contact], filename);
      toast({ title: "Contact exported to CSV successfully!" });
    } catch (error) {
      toast({ 
        title: "Export failed", 
        description: "Failed to export contact to CSV",
        variant: "destructive" 
      });
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now.getTime() - date.getTime());
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    if (diffDays === 1) return 'Today';
    if (diffDays === 2) return 'Yesterday';
    if (diffDays <= 7) return `${diffDays - 1} days ago`;
    if (diffDays <= 30) return `${Math.ceil(diffDays / 7)} weeks ago`;
    return date.toLocaleDateString();
  };

  return (
    <div className={`bg-white rounded-xl shadow-md hover:shadow-lg transition-shadow p-4 border ${isSelected ? 'border-primary border-2' : 'border-gray-100'}`}>
      <div className="flex items-start justify-between">
        {selectionMode && (
          <div className="mr-3 pt-1">
            <Checkbox
              checked={isSelected}
              onCheckedChange={onToggleSelection}
              data-testid={`checkbox-contact-${contact.id}`}
            />
          </div>
        )}
        
        <div 
          className="flex items-start space-x-3 flex-1 cursor-pointer"
          onClick={() => selectionMode ? onToggleSelection?.() : setLocation(`/contact/${contact.id}`)}
        >
          <ProfileAvatar 
            name={contact.name}
            profileImage={contact.profileImage}
            size="md"
          />
          <div className="flex-1">
            <h3 className="font-oswald text-lg font-semibold text-gray-900">
              {contact.name || 'Unknown Contact'}
            </h3>
            {contact.title && (
              <p className="text-gray-700 text-sm">{contact.title}</p>
            )}
            {contact.company && (
              <p className="text-gray-700 text-sm font-medium">{contact.company}</p>
            )}
            <div className="mt-2 space-y-1">
              {contact.email && (
                <p className="text-gray-600 text-sm flex items-center">
                  <Mail className="mr-2 w-4 h-4" />
                  <span>{contact.email}</span>
                </p>
              )}
              {contact.phone && (
                <p className="text-gray-600 text-sm flex items-center">
                  <Phone className="mr-2 w-4 h-4" />
                  <span>{contact.phone}</span>
                </p>
              )}
            </div>
          </div>
        </div>
        
        {/* Contact Actions - hide in selection mode */}
        {!selectionMode && (
          <div className="flex flex-col space-y-2 ml-4">
            <Button
              size="sm"
              variant="outline"
              className="p-2 h-8 w-8"
              onClick={handleShare}
            >
              <Share className="h-3 w-3" />
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="p-2 h-8 w-8"
              onClick={handleExport}
            >
              <Download className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>

      {/* Contact Meta */}
      <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
        <span className="text-gray-500">Scanned {formatDate(contact.scanDate)}</span>
        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
          contact.isVerified 
            ? 'bg-green-100 text-green-800' 
            : 'bg-orange-100 text-orange-800'
        }`}>
          {contact.isVerified ? 'Verified' : 'Pending'}
        </span>
      </div>
    </div>
  );
}