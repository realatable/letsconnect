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

// DIRECT CLICK TEST & FORCE CLEAR OVERLAYS
setTimeout(() => {
  console.log('🛠️ RUNNING DIRECT CLICK TEST...');
  
  // Test 1: Simple click test
  const testClick = () => {
    console.log('✅ CLICK TEST SUCCESSFUL!');
  };
  document.body.addEventListener('click', testClick, { capture: true, once: true });
  
  // Test 2: Check for suspicious elements (simplified)
  const highZElements = Array.from(document.querySelectorAll('*')).filter(el => {
    const zIndex = window.getComputedStyle(el).zIndex;
    return zIndex !== 'auto' && parseInt(zIndex) > 40;
  });
  
  console.log(`🔍 FOUND ${highZElements.length} HIGH Z-INDEX ELEMENTS`);
  highZElements.forEach((el, i) => {
    const style = window.getComputedStyle(el);
    console.log(`${i + 1}. ${el.tagName} z-index:${style.zIndex} position:${style.position} display:${style.display}`);
  });
  
  // Test 3: FORCE REMOVE any potential blocking overlays
  const overlaySelectors = [
    '[data-radix-dialog-overlay]',
    '[data-radix-alert-dialog-overlay]', 
    '[data-radix-sheet-overlay]',
    '.fixed.inset-0.z-50'
  ];
  
  let removedCount = 0;
  overlaySelectors.forEach(selector => {
    const elements = document.querySelectorAll(selector);
    elements.forEach(el => {
      console.log(`🗑️ REMOVING OVERLAY: ${el.tagName} ${el.className}`);
      el.remove();
      removedCount++;
    });
  });
  
  if (removedCount > 0) {
    console.log(`✨ REMOVED ${removedCount} POTENTIAL BLOCKING OVERLAYS - TRY CLICKING NOW!`);
  } else {
    console.log('🤔 NO OBVIOUS OVERLAYS FOUND TO REMOVE');
  }
  
  // Test 4: Check pointer-events on key elements
  console.log('🔍 POINTER EVENTS STATUS:');
  console.log('Body:', window.getComputedStyle(document.body).pointerEvents);
  console.log('HTML:', window.getComputedStyle(document.documentElement).pointerEvents);
  
}, 2000);

// Initialize the main app
console.log("Starting main App component...");
createRoot(rootElement).render(<App />);
console.log("Main app loaded successfully");