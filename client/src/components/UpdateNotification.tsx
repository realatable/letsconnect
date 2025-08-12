import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { X, RefreshCw } from "lucide-react";

interface UpdateNotificationProps {
  onUpdate: () => void;
  onDismiss: () => void;
}

export function UpdateNotification({ onUpdate, onDismiss }: UpdateNotificationProps) {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  const handleDismiss = () => {
    console.log("Dismiss button clicked - hiding notification and marking version as dismissed");
    setIsVisible(false);
    
    // Mark current version as dismissed to prevent re-showing
    const currentVersion = localStorage.getItem('app-version');
    if (currentVersion) {
      localStorage.setItem('dismissed-version', currentVersion);
      console.log("Marked version as dismissed:", currentVersion);
    }
    
    onDismiss();
  };

  const handleUpdate = () => {
    console.log("Update button clicked - hiding notification and reloading");
    setIsVisible(false);
    
    // Ensure version is marked as handled to prevent re-showing
    const currentVersion = localStorage.getItem('app-version');
    if (currentVersion) {
      localStorage.setItem('dismissed-version', currentVersion);
      console.log("Marked version for update:", currentVersion);
    }
    
    onUpdate();
  };

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-blue-600 text-white shadow-lg">
      <div className="flex items-center justify-between p-3 max-w-md mx-auto">
        <div className="flex items-center gap-2">
          <RefreshCw className="h-4 w-4" />
          <span className="text-sm font-medium">New version available!</span>
        </div>
        
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={handleUpdate}
            className="bg-white text-blue-600 hover:bg-gray-100 h-7 px-3 text-xs"
          >
            Update
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleDismiss}
            className="text-white hover:bg-blue-700 h-7 w-7 p-0"
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// Hook to manage update notifications
export function useUpdateNotification() {
  const [showNotification, setShowNotification] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  useEffect(() => {
    // Check if service worker is supported
    if ('serviceWorker' in navigator) {
      // Listen for service worker updates
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        // A new service worker has taken control
        setUpdateAvailable(true);
        setShowNotification(true);
      });

      // Check for waiting service worker
      navigator.serviceWorker.ready.then(registration => {
        if (registration.waiting) {
          setUpdateAvailable(true);
          setShowNotification(true);
        }

        // Listen for new service worker installing
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // New service worker installed, show update notification
                setUpdateAvailable(true);
                setShowNotification(true);
              }
            });
          }
        });
      });
    }

    // Version checking mechanism
    const checkForUpdates = async () => {
      try {
        const response = await fetch('/api/version', { cache: 'no-cache' });
        if (response.ok) {
          const { version } = await response.json();
          const currentVersion = localStorage.getItem('app-version');
          
          if (currentVersion && currentVersion !== version) {
            // Only show notification if we haven't already dismissed it for this version
            const dismissedVersion = localStorage.getItem('dismissed-version');
            if (dismissedVersion !== version) {
              setUpdateAvailable(true);
              setShowNotification(true);
            }
          }
          
          localStorage.setItem('app-version', version);
        }
      } catch (error) {
        console.log('Version check failed:', error);
      }
    };

    // Only check for updates in production mode
    let interval: NodeJS.Timeout | null = null;
    if (import.meta.env.PROD) {
      // Check for updates on app start
      checkForUpdates();
      
      // Periodic version check (every 5 minutes) only in production
      interval = setInterval(checkForUpdates, 5 * 60 * 1000);
    }
    
    return () => {
      if (interval) clearInterval(interval);
    };
  }, []);

  const handleUpdate = () => {
    // Immediately hide notification to prevent re-showing
    setShowNotification(false);
    setUpdateAvailable(false);
    
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then(registration => {
        if (registration.waiting) {
          // Tell the waiting service worker to skip waiting and take control
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      });
    }
    
    // Force reload to get the latest version
    setTimeout(() => {
      window.location.reload();
    }, 100);
  };

  const handleDismiss = () => {
    setShowNotification(false);
    setUpdateAvailable(false);
    // Remember that we dismissed this version
    const currentVersion = localStorage.getItem('app-version');
    if (currentVersion) {
      localStorage.setItem('dismissed-version', currentVersion);
    }
  };

  return {
    showNotification,
    updateAvailable,
    handleUpdate,
    handleDismiss
  };
}