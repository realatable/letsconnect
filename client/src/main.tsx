import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";



// Clear the loading screen immediately when this script runs
const root = document.getElementById('root');
if (root && root.innerHTML.includes('Loading JavaScript')) {
  root.innerHTML = '<div id="react-root"></div>';
}

let rootElement = document.getElementById("react-root") || document.getElementById("root");
if (!rootElement) {
  console.error("No root element found, creating one");
  rootElement = document.createElement("div");
  rootElement.id = "react-root";
  document.body.appendChild(rootElement);
}


// Detect and warn about iframe click blocking
setTimeout(() => {
  const isInIframe = window.top !== window.self;
  
  if (isInIframe) {
    // Add warning banner for iframe click blocking
    const banner = document.createElement('div');
    banner.style.cssText = `
      position: fixed; top: 0; left: 0; right: 0; z-index: 9999;
      background: #dc2626; color: white; padding: 12px; text-align: center;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      font-size: 14px; font-weight: 600; box-shadow: 0 2px 8px rgba(0,0,0,0.2);
      border-bottom: 1px solid rgba(255,255,255,0.2);
    `;
    banner.innerHTML = '⚠️ Clicks may be blocked by iframe - Right-click and "Open in new tab" for full functionality';
    
    // Add close button
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = '✕';
    closeBtn.style.cssText = `
      position: absolute; right: 8px; top: 50%; transform: translateY(-50%);
      background: none; border: none; color: white; font-size: 18px;
      cursor: pointer; padding: 4px; line-height: 1; opacity: 0.8;
      border-radius: 2px; width: 24px; height: 24px; display: flex;
      align-items: center; justify-content: center;
    `;
    closeBtn.style.setProperty('font-family', 'monospace');
    closeBtn.onmouseover = () => closeBtn.style.opacity = '1';
    closeBtn.onmouseout = () => closeBtn.style.opacity = '0.8';
    closeBtn.onclick = () => banner.remove();
    banner.appendChild(closeBtn);
    
    document.body.appendChild(banner);
  }
}, 1000);

// Startup log to verify VITE_ENABLE_SW configuration
console.info('VITE_ENABLE_SW=', import.meta.env.VITE_ENABLE_SW);

// Startup log for client identity tracking
const STORAGE_KEY = 'letsconnect_client_id';
console.info('IDENT clientId=', localStorage.getItem(STORAGE_KEY));

// Service Worker Registration with VITE_ENABLE_SW flag
if (import.meta.env.VITE_ENABLE_SW === 'true' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = '/sw.js?v=2.1.5-' + Date.now();
    navigator.serviceWorker.register(swUrl)
      .then((registration) => {
        console.log('✅ SW v2.1.5 registered successfully:', registration);
        
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          console.log('🔄 SW v2.1.5: New service worker installing...');
          
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  console.log('🔄 SW v2.1.5: New service worker installed, will activate soon');
                } else {
                  console.log('✅ SW v2.1.5: Service worker activated for first time');
                }
              }
            });
          }
        });
      })
      .catch((error) => {
        console.warn('⚠️ SW registration failed (PWA disabled):', error);
      });
  });
}

// Cleanup old service workers and caches when SW is disabled
if (import.meta.env.VITE_ENABLE_SW !== 'true') {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(registrations => {
      registrations.forEach(registration => {
        registration.unregister().then(() => {
          console.log('🗑️ Service worker unregistered (VITE_ENABLE_SW disabled)');
        });
      });
    });
  }
  
  if ('caches' in window) {
    caches.keys().then(keys => {
      keys.forEach(key => {
        caches.delete(key).then(() => {
          console.log('🗑️ Cache deleted:', key);
        });
      });
    });
  }
}

// Initialize the main app
createRoot(rootElement).render(<App />);
