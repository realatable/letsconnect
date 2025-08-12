import { createRoot } from "react-dom/client";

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
      <p style={{ fontSize: '14px', opacity: 0.8 }}>Test version - React is working!</p>
      <div style={{
        marginTop: '24px',
        padding: '16px 24px',
        background: 'rgba(255,255,255,0.1)',
        borderRadius: '8px'
      }}>
        <p>✓ React loaded successfully</p>
        <p>✓ TypeScript compiled</p>
        <p>✓ CSS styles applied</p>
      </div>
    </div>
  );
}

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element not found");
}

console.log("Test app initializing...");
createRoot(rootElement).render(<TestApp />);
console.log("Test app rendered successfully");