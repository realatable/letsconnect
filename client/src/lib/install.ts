let deferredPrompt: any = null;

export function setupInstallPromptHooks(showCTA: () => void) {
  window.addEventListener('beforeinstallprompt', (e: any) => {
    e.preventDefault();
    deferredPrompt = e;
    showCTA();
  });
}

export async function triggerInstall(): Promise<'accepted' | 'dismissed' | 'manual'> {
  if (deferredPrompt) {
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    return outcome;
  }
  return 'manual';
}

export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function getPlatformInstructions(): { platform: string; steps: string[] } {
  const userAgent = navigator.userAgent.toLowerCase();
  const isIOS = /iphone|ipad|ipod/.test(userAgent);
  const isAndroid = /android/.test(userAgent);
  const isChrome = /chrome/.test(userAgent) && !/edg/.test(userAgent);
  const isSafari = /safari/.test(userAgent) && !/chrome/.test(userAgent);

  if (isIOS && isSafari) {
    return {
      platform: 'iOS Safari',
      steps: [
        'Tap the Share button at the bottom of the screen',
        'Scroll down and tap "Add to Home Screen"',
        'Tap "Add" in the top right corner'
      ]
    };
  }

  if (isAndroid && isChrome) {
    return {
      platform: 'Android Chrome',
      steps: [
        'Tap the three-dot menu (⋮) in the top right',
        'Select "Install app" or "Add to Home screen"',
        'Follow the prompts to install'
      ]
    };
  }

  if (isChrome) {
    return {
      platform: 'Chrome Desktop',
      steps: [
        'Click the install icon (⊕) in the address bar',
        'Or click the three-dot menu and select "Install Let\'s Connect"',
        'Click "Install" to confirm'
      ]
    };
  }

  return {
    platform: 'Browser',
    steps: [
      'Look for an install option in your browser menu',
      'Or check your browser\'s settings for "Install app" or "Add to Home screen"'
    ]
  };
}
