// Temporary offline simulator for demonstration
export class OfflineSimulator {
  private originalFetch: typeof fetch;
  private isSimulatingOffline = false;

  constructor() {
    this.originalFetch = window.fetch;
    // Store original fetch on window for reference
    (window as any).originalFetch = window.fetch;
  }

  startOfflineSimulation() {
    if (this.isSimulatingOffline) return;
    
    this.isSimulatingOffline = true;
    
    // Override fetch to simulate network failures (but allow some CDN requests)
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : 
                  input instanceof Request ? input.url : 
                  input.toString();
      
      // Allow only specific CDN requests that are absolutely necessary
      if (url.includes('cdn.jsdelivr.net/npm/tesseract.js') || 
          url.includes('tesseract-core.wasm.js') ||
          url.includes('tesseract-core.wasm')) {
        return this.originalFetch(input, init);
      }
      
      throw new Error('Network request failed - simulating offline mode');
    };

    // Dispatch offline event
    window.dispatchEvent(new Event('offline'));
    
    console.log('🔴 Offline simulation started');
  }

  stopOfflineSimulation() {
    if (!this.isSimulatingOffline) return;
    
    this.isSimulatingOffline = false;
    
    // Restore original fetch
    window.fetch = this.originalFetch;
    
    // Dispatch online event
    window.dispatchEvent(new Event('online'));
    
    console.log('🟢 Offline simulation stopped');
  }

  toggle() {
    if (this.isSimulatingOffline) {
      this.stopOfflineSimulation();
    } else {
      this.startOfflineSimulation();
    }
  }

  isOffline() {
    return this.isSimulatingOffline;
  }
}

export const offlineSimulator = new OfflineSimulator();

// Add to window for easy testing
(window as any).offlineSimulator = offlineSimulator;