import React, { useEffect } from "react";

// Test with minimal imports first
function TestComponent() {
  return <div className="p-4">
    <h1 className="text-2xl font-bold">Test App</h1>
    <p>If you can see this, React is working.</p>
    <button className="bg-blue-500 text-white px-4 py-2 rounded">Test Button</button>
  </div>;
}

function App() {
  return <TestComponent />;
}

export default App;
