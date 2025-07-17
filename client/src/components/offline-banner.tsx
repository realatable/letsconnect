import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Wifi, WifiOff, Send, X, RotateCcw } from 'lucide-react';
import { offlineEmailManager, type QueuedEmail } from '@/lib/offline-email';

export default function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [queue, setQueue] = useState<QueuedEmail[]>([]);
  const [showQueue, setShowQueue] = useState(false);

  useEffect(() => {
    const unsubscribe = offlineEmailManager.subscribe((newQueue, online) => {
      setQueue(newQueue);
      setIsOnline(online);
      
      // Auto-show queue when there are pending/failed emails
      if (newQueue.some(email => email.status === 'pending' || email.status === 'failed')) {
        setShowQueue(true);
      }
    });

    return unsubscribe;
  }, []);

  const pendingEmails = queue.filter(email => 
    email.status === 'pending' || email.status === 'failed'
  );
  const sendingEmails = queue.filter(email => email.status === 'sending');

  // Only show banner when offline or when there's email activity
  const hasEmailActivity = pendingEmails.length > 0 || sendingEmails.length > 0;
  
  if (isOnline && !hasEmailActivity) {
    return null;
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      {/* Connectivity Status */}
      <Alert className={`rounded-none border-0 ${!isOnline ? 'border-yellow-200 bg-yellow-50' : 'border-green-200 bg-green-50'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {isOnline ? (
              <>
                <Wifi className="h-4 w-4 text-green-600" />
                <AlertDescription className="text-green-800">
                  Online
                  {sendingEmails.length > 0 && ` • Sending ${sendingEmails.length} email(s)...`}
                </AlertDescription>
              </>
            ) : (
              <>
                <WifiOff className="h-4 w-4 text-yellow-600" />
                <AlertDescription className="text-yellow-800">
                  Offline • Emails will send when you're back online
                </AlertDescription>
              </>
            )}
          </div>
          
          {hasEmailActivity && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowQueue(!showQueue)}
              className="text-xs"
            >
              {showQueue ? 'Hide' : 'Show'} Queue ({pendingEmails.length + sendingEmails.length})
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