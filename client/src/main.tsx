import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

console.log("main.tsx loading...");

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found");
}

console.log("Let's Connect app initializing...");
createRoot(rootElement).render(<App />);
console.log("Let's Connect app rendered successfully");
