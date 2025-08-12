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

// Load main app directly - no test screen
try {
  console.log("Starting main App component...");
  createRoot(rootElement).render(<App />);
  console.log("Main app loaded successfully");
} catch (error) {
  console.error("Critical error loading main app:", error);
  const errorMessage = error instanceof Error ? error.message : String(error);
  rootElement.innerHTML = `<div style="color: red; padding: 20px;">Error: ${errorMessage}</div>`;
}
