import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Wifi, WifiOff, Send, X, RotateCcw, Loader2, Cloud } from 'lucide-react';
import { offlineEmailManager, type QueuedEmail } from '@/lib/offline-email';
import { offlineContactManager, type OfflineContact } from '@/lib/offline-contacts';
import { cn } from '@/lib/utils';

export default function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [emailQueue, setEmailQueue] = useState<QueuedEmail[]>([]);
  const [offlineContacts, setOfflineContacts] = useState<OfflineContact[]>([]);
  const [showQueue, setShowQueue] = useState(false);

  useEffect(() => {
    // Subscribe to offline email manager
    const unsubscribeEmails = offlineEmailManager.subscribe((newQueue, online) => {
      setEmailQueue(newQueue);
      setIsOnline(online);
      
      // Auto-show queue when there are pending/failed emails
      if (newQueue.some(email => email.status === 'pending' || email.status === 'failed')) {
        setShowQueue(true);
      }
    });

    // Subscribe to offline contact manager
    const unsubscribeContacts = offlineContactManager.subscribe((contacts, online) => {
      setOfflineContacts(contacts);
      setIsOnline(online);
    });

    return () => {
      unsubscribeEmails();
      unsubscribeContacts();
    };
  }, []);

  const pendingEmails = emailQueue.filter(email => 
    email.status === 'pending' || email.status === 'failed'
  );
  const sendingEmails = emailQueue.filter(email => email.status === 'sending');

  const pendingContacts = offlineContacts.filter(c => 
    c.status === 'offline' || c.status === 'enhancing' || c.status === 'enhanced'
  );
  const syncingContacts = offlineContacts.filter(c => 
    c.status === 'enhancing' || c.status === 'enhanced'
  );

  // Only show banner when offline or when there's activity
  const hasEmailActivity = pendingEmails.length > 0 || sendingEmails.length > 0;
  const hasContactActivity = pendingContacts.length > 0;
  
  if (isOnline && !hasEmailActivity && !hasContactActivity) {
    return null;
  }

  const getStatusMessage = () => {
    if (!isOnline) {
      const totalPending = pendingContacts.length + pendingEmails.length;
      if (totalPending === 0) {
        return "You're offline. Scanned cards will be saved when connection returns.";
      }
      return `You're offline. ${totalPending} item${totalPending !== 1 ? 's' : ''} waiting to sync.`;
    }

    if (syncingContacts.length > 0) {
      return `Enhancing ${syncingContacts.length} scanned card${syncingContacts.length !== 1 ? 's' : ''} with improved data...`;
    }

    if (pendingContacts.length > 0 || pendingEmails.length > 0) {
      const total = pendingContacts.length + pendingEmails.length;
      return `Syncing ${total} item${total !== 1 ? 's' : ''}...`;
    }

    return "Online";
  };

  const getIcon = () => {
    if (!isOnline) {
      return <WifiOff className="h-4 w-4 text-yellow-600" />;
    }
    if (syncingContacts.length > 0 || pendingContacts.length > 0 || pendingEmails.length > 0) {
      return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />;
    }
    return <Wifi className="h-4 w-4 text-green-600" />;
  };

  const getBannerClass = () => {
    if (!isOnline) {
      return "border-yellow-200 bg-yellow-50";
    }
    if (syncingContacts.length > 0 || pendingContacts.length > 0 || pendingEmails.length > 0) {
      return "border-blue-200 bg-blue-50";
    }
    return "border-green-200 bg-green-50";
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      {/* Connectivity Status */}
      <Alert className={cn("rounded-none border-0", getBannerClass())}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {getIcon()}
            <AlertDescription className={!isOnline ? "text-yellow-800" : syncingContacts.length > 0 || hasContactActivity || hasEmailActivity ? "text-blue-800" : "text-green-800"}>
              {getStatusMessage()}
              {(hasContactActivity || hasEmailActivity) && (
                <span className="ml-2 text-xs opacity-75">
                  ({pendingContacts.length} contacts, {pendingEmails.length} emails)
                </span>
              )}
            </AlertDescription>
          </div>
          
          {(hasEmailActivity || hasContactActivity) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowQueue(!showQueue)}
              className="text-xs"
            >
              {showQueue ? 'Hide' : 'Show'} Queue ({pendingContacts.length + pendingEmails.length + sendingEmails.length})
            </Button>
          )}
        </div>
      </Alert>

      {/* Email Queue */}
      {showQueue && hasEmailActivity && (
        <div className="border-t bg-background p-3 max-h-40 overflow-y-auto">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium">Email Queue</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowQueue(false)}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          
          <div className="space-y-2">
            {[...sendingEmails, ...pendingEmails].map((email) => (
              <div key={email.id} className="flex items-center justify-between text-xs bg-gray-50 p-2 rounded">
                <div className="flex items-center space-x-2">
                  <Send className={`h-3 w-3 ${
                    email.status === 'sending' ? 'text-blue-500 animate-pulse' :
                    email.status === 'failed' ? 'text-red-500' : 'text-gray-500'
                  }`} />
                  <span>
                    Contact #{email.contactId} • {
                      email.status === 'sending' ? 'Sending...' :
                      email.status === 'failed' ? `Failed (${email.retryCount}/3)` :
                      'Pending'
                    }
                  </span>
                  {email.error && (
                    <span className="text-red-500">({email.error})</span>
                  )}
                </div>
                
                {email.status === 'failed' && (
                  <div className="flex space-x-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => offlineEmailManager.retryEmail(email.id)}
                      className="h-6 px-2"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => offlineEmailManager.removeEmail(email.id)}
                      className="h-6 px-2 text-red-500"
                    >
                      <X className="h-3 w-3" />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
          
          {isOnline && pendingEmails.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => offlineEmailManager.syncQueue()}
              className="w-full mt-2"
            >
              <Send className="h-3 w-3 mr-1" />
              Retry All
            </Button>
          )}
        </div>
      )}
    </div>
  );
}