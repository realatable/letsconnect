import { useState, useEffect } from 'react';
import { X, Download, Share, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/hooks/useAuth';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const { user } = useAuth();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showPrompt, setShowPrompt] = useState(true); // Default to true, hide only if installed
  const [isIOS, setIsIOS] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if running as installed PWA
    const isRunningStandalone = window.matchMedia('(display-mode: standalone)').matches || 
                               (window.navigator as any).standalone;
    
    if (isRunningStandalone) {
      setIsInstalled(true);
      setShowPrompt(false); // Hide if already installed
      return;
    }

    // Check if iOS
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(iOS);

    // Handle PWA install prompt
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstall = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setDeferredPrompt(null);
        setShowPrompt(false);
      }
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    // Don't show again for 24 hours
    localStorage.setItem('installPromptDismissed', Date.now().toString());
  };

  // Don't show if dismissed recently (but don't check during development)
  useEffect(() => {
    const dismissed = localStorage.getItem('installPromptDismissed');
    if (dismissed && import.meta.env.PROD) {
      const dismissedTime = parseInt(dismissed);
      const dayInMs = 24 * 60 * 60 * 1000;
      if (Date.now() - dismissedTime < dayInMs) {
        setShowPrompt(false);
      }
    }
  }, []);

  // Only show if user is authenticated, prompt is enabled, and app is not installed
  if (!user || !showPrompt || isInstalled) {
    return null;
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-gradient-to-r from-teal-600 to-teal-700 text-white shadow-lg pt-safe-area-inset-top" data-testid="install-banner">
      <div className="max-w-sm mx-auto px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0">
            <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
              <Download className="w-4 h-4 text-white" />
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-white text-sm">
              Install Let's Connect - Keep Your Data Safe
            </h3>
            <p className="text-xs text-teal-100 mt-0.5">
              {isIOS 
                ? 'Add to Home Screen to securely save all contacts & business cards'
                : 'Install to securely save all contacts & business cards'
              }
            </p>
            <div className="flex gap-2 mt-2">
              {isIOS ? (
                <div className="flex items-center gap-1 text-xs text-teal-100">
                  <Share className="w-3 h-3" />
                  <span>→</span>
                  <Plus className="w-3 h-3" />
                  <span>Add to Home</span>
                </div>
              ) : deferredPrompt ? (
                <Button 
                  onClick={handleInstall} 
                  size="sm" 
                  className="bg-white text-teal-700 hover:bg-teal-50 h-7 text-xs font-medium"
                  data-testid="button-install-app"
                >
                  Install App
                </Button>
              ) : (
                <div className="text-xs text-teal-100">
                  Install via browser menu
                </div>
              )}
              <Button 
                onClick={handleDismiss} 
                variant="ghost" 
                size="sm" 
                className="text-teal-100 hover:text-white hover:bg-white/10 h-7 text-xs"
                data-testid="button-maybe-later"
              >
                Later
              </Button>
            </div>
          </div>
          <Button
            onClick={handleDismiss}
            variant="ghost"
            size="sm"
            className="flex-shrink-0 p-1 text-teal-100 hover:text-white hover:bg-white/10"
            data-testid="button-close-banner"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}