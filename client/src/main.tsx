import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

console.log("main.tsx loading...");


// Clear the loading screen immediately when this script runs
const root = document.getElementById('root');
if (root && root.innerHTML.includes('Loading JavaScript')) {
  console.log("Clearing loading screen...");
  root.innerHTML = '<div id="react-root"></div>';
}

let rootElement = document.getElementById("react-root") || document.getElementById("root");
if (!rootElement) {
  console.error("No root element found, creating one");
  rootElement = document.createElement("div");
  rootElement.id = "react-root";
  document.body.appendChild(rootElement);
}

console.log("Let's Connect app initializing...");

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

// Initialize the main app
console.log("Starting main App component...");
createRoot(rootElement).render(<App />);
console.log("Main app loaded successfully");