import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

console.log("main.tsx loading...");

// DEBUG: Add fetch logger to track all API calls
const originalFetch = window.fetch;
window.fetch = function(...args) {
  const [url, options] = args;
  const method = options?.method || 'GET';
  console.log(`🔍 FETCH DEBUG: ${method} ${url}`, options);
  
  return originalFetch.apply(this, args).then(response => {
    console.log(`✅ FETCH RESPONSE: ${method} ${url} -> ${response.status}`);
    return response;
  }).catch(error => {
    console.error(`❌ FETCH ERROR: ${method} ${url}`, error);
    throw error;
  });
};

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

// DEBUG: Add comprehensive click diagnostics
document.addEventListener('click', (e) => {
  console.log('🟢 NATIVE CLICK CAPTURED (capture):', e.target, e.type);
  
  // Check for overlay elements that might be blocking clicks
  const elementsAtPoint = document.elementsFromPoint(e.clientX, e.clientY);
  console.log('📍 ELEMENTS AT CLICK POINT:', elementsAtPoint.map(el => ({
    tag: el.tagName,
    classes: el.className,
    id: el.id,
    zIndex: window.getComputedStyle(el).zIndex
  })));
  
  // Check for any high z-index elements that might be overlays
  const allElements = document.querySelectorAll('*');
  const highZIndexElements = Array.from(allElements).filter(el => {
    const zIndex = window.getComputedStyle(el).zIndex;
    return zIndex !== 'auto' && parseInt(zIndex) > 40;
  });
  
  if (highZIndexElements.length > 0) {
    console.log('🔺 HIGH Z-INDEX ELEMENTS FOUND:', highZIndexElements.map(el => ({
      tag: el.tagName,
      classes: el.className,
      id: el.id,
      zIndex: window.getComputedStyle(el).zIndex,
      position: window.getComputedStyle(el).position,
      display: window.getComputedStyle(el).display
    })));
  }
}, true); // Capture phase - runs before React

document.addEventListener('click', (e) => {
  console.log('🔵 NATIVE CLICK CAPTURED (bubble):', e.target, e.type);
}, false); // Bubble phase - runs after React

// AGGRESSIVE FIX: Remove the blocking OL element
setTimeout(() => {
  console.log('🚨 REMOVING BLOCKING ELEMENT...');
  
  // Find and remove the specific blocking OL element
  const allElements = Array.from(document.querySelectorAll('*'));
  const blockingElements = allElements.filter(el => {
    const style = window.getComputedStyle(el);
    return (
      el.tagName === 'OL' && 
      style.position === 'fixed' &&
      parseInt(style.zIndex) >= 100
    );
  });
  
  blockingElements.forEach(el => {
    console.log(`🗑️ REMOVING BLOCKING OL: z-index:${window.getComputedStyle(el).zIndex}`);
    el.remove();
  });
  
  // Also remove any other suspicious fixed-position high z-index elements
  const suspiciousElements = allElements.filter(el => {
    const style = window.getComputedStyle(el);
    return (
      style.position === 'fixed' &&
      parseInt(style.zIndex) >= 100 &&
      style.display !== 'none'
    );
  });
  
  suspiciousElements.forEach(el => {
    console.log(`🗑️ REMOVING SUSPICIOUS ELEMENT: ${el.tagName} z-index:${window.getComputedStyle(el).zIndex}`);
    el.remove();
  });
  
  console.log(`✨ REMOVED ${blockingElements.length + suspiciousElements.length} BLOCKING ELEMENTS`);
  
  // Test if clicks work now
  const testClick = () => {
    console.log('🎉 CLICKS ARE WORKING AGAIN!');
  };
  document.body.addEventListener('click', testClick, { capture: true, once: true });
  
  console.log('🧪 Try clicking anywhere now - you should see "CLICKS ARE WORKING AGAIN!" message');
  
}, 2000);

// Initialize the main app
console.log("Starting main App component...");
createRoot(rootElement).render(<App />);
console.log("Main app loaded successfully");