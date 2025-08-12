import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

try {
  const rootElement = document.getElementById("root");
  if (!rootElement) {
    throw new Error("Root element not found");
  }
  
  console.log("Let's Connect app initializing...");
  createRoot(rootElement).render(<App />);
  console.log("Let's Connect app rendered successfully");
} catch (error) {
  console.error("Failed to initialize Let's Connect app:", error);
  
  // Show basic error message
  document.body.innerHTML = `
    <div style="
      min-height: 100vh; 
      display: flex; 
      flex-direction: column; 
      align-items: center; 
      justify-content: center; 
      background: #f8fafc;
      font-family: system-ui, -apple-system, sans-serif;
      text-align: center;
      padding: 20px;
    ">
      <div style="
        background: white; 
        border-radius: 12px; 
        padding: 40px; 
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
        max-width: 400px;
      ">
        <h1 style="color: #0d9488; font-size: 24px; margin-bottom: 16px;">Let's Connect</h1>
        <p style="color: #64748b; font-size: 16px; margin-bottom: 24px;">
          App is loading... Please refresh the page.
        </p>
        <button 
          onclick="window.location.reload()" 
          style="
            background: #0d9488; 
            color: white; 
            border: none; 
            padding: 12px 24px; 
            border-radius: 6px; 
            font-size: 16px;
            cursor: pointer;
          "
        >
          Refresh Page
        </button>
      </div>
    </div>
  `;
}
