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

function TestApp() {
  return (
    <div style={{
      minHeight: '100vh',
      background: '#0d9488',
      color: 'white',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      textAlign: 'center',
      padding: '20px'
    }}>
      <h1 style={{ fontSize: '32px', marginBottom: '16px' }}>Let's Connect</h1>
      <p style={{ fontSize: '18px', marginBottom: '24px' }}>Business Card Scanner</p>
      <p style={{ fontSize: '14px', opacity: 0.8 }}>React is working! Now testing main App...</p>
      <button 
        onClick={() => {
          console.log("Switching to main App...");
          // Switch to the real App component
          const rootElement = document.getElementById("root");
          if (rootElement) {
            createRoot(rootElement).render(<App />);
          }
        }}
        style={{
          marginTop: '24px',
          padding: '16px 24px',
          background: 'rgba(255,255,255,0.1)',
          border: '2px solid white',
          borderRadius: '8px',
          color: 'white',
          fontSize: '16px',
          cursor: 'pointer'
        }}
      >
        Load Main App
      </button>
    </div>
  );
}

let rootElement = document.getElementById("react-root") || document.getElementById("root");
if (!rootElement) {
  console.error("No root element found, creating one");
  rootElement = document.createElement("div");
  rootElement.id = "react-root";
  document.body.appendChild(rootElement);
}

console.log("Let's Connect app initializing...");

// React is confirmed working, load main app directly
try {
  console.log("Loading main App component...");
  createRoot(rootElement).render(<App />);
  console.log("Main app rendered successfully");
} catch (error) {
  console.error("Main app failed:", error);
  // Fallback to test app for debugging
  createRoot(rootElement).render(<TestApp />);
}
