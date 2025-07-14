import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Share, Download, Mail, Phone } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import type { Contact } from "@/types/contact";

interface ContactCardProps {
  contact: Contact;
}

export default function ContactCard({ contact }: ContactCardProps) {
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

  const handleExport = async () => {
    try {
      const response = await fetch(`/api/contacts/${contact.id}/vcard`);
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to export contact');
      }
      
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${contact.name || 'contact'}.vcf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      
      toast({ title: "Contact exported successfully!" });
    } catch (error) {
      toast({ 
        title: "Export failed", 
        description: error instanceof Error ? error.message : "Failed to export contact",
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
    <div className="bg-white rounded-xl shadow-md hover:shadow-lg transition-shadow p-4 border border-gray-100">
      <div className="flex items-start justify-between">
        <div 
          className="flex-1 cursor-pointer"
          onClick={() => setLocation(`/contact/${contact.id}`)}
        >
          <h3 className="font-oswald text-lg font-semibold text-secondary-foreground">
            {contact.name || 'Unknown Contact'}
          </h3>
          {contact.title && (
            <p className="text-secondary-foreground/70 text-sm">{contact.title}</p>
          )}
          {contact.company && (
            <p className="text-secondary-foreground/70 text-sm font-medium">{contact.company}</p>
          )}
          <div className="mt-2 space-y-1">
            {contact.email && (
              <p className="text-secondary-foreground/60 text-sm flex items-center">
                <Mail className="mr-2 w-4 h-4" />
                <span>{contact.email}</span>
              </p>
            )}
            {contact.phone && (
              <p className="text-secondary-foreground/60 text-sm flex items-center">
                <Phone className="mr-2 w-4 h-4" />
                <span>{contact.phone}</span>
              </p>
            )}
          </div>
        </div>
        
        {/* Contact Actions */}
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
      </div>

      {/* Contact Meta */}
      <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-secondary-foreground/50">
        <span>Scanned {formatDate(contact.scanDate)}</span>
        <span className={`px-2 py-1 rounded-full ${
          contact.isVerified 
            ? 'bg-primary/10 text-primary' 
            : 'bg-accent/20 text-accent-foreground'
        }`}>
          {contact.isVerified ? 'Verified' : 'Pending'}
        </span>
      </div>
    </div>
  );
}
