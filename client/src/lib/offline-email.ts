import { apiRequest } from '@/lib/queryClient';

export interface QueuedEmail {
  id: string;
  contactId: number;
  timestamp: number;
  status: 'pending' | 'sending' | 'sent' | 'failed';
  retryCount: number;
  error?: string;
}

class OfflineEmailManager {
  private queue: QueuedEmail[] = [];
  private isOnline: boolean = navigator.onLine;
  private syncInProgress: boolean = false;
  private listeners: ((queue: QueuedEmail[], isOnline: boolean) => void)[] = [];

  constructor() {
    this.loadQueue();
    this.setupConnectivityListeners();
    this.startPeriodicSync();
  }

  private loadQueue(): void {
    try {
      const stored = localStorage.getItem('email-queue');
      if (stored) {
        this.queue = JSON.parse(stored);
      }
    } catch (error) {
      console.error('Failed to load email queue:', error);
      this.queue = [];
    }
  }

  private saveQueue(): void {
    try {
      localStorage.setItem('email-queue', JSON.stringify(this.queue));
      this.notifyListeners();
    } catch (error) {
      console.error('Failed to save email queue:', error);
    }
  }

  private setupConnectivityListeners(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyListeners();
      this.syncQueue();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.notifyListeners();
    });
  }

  private startPeriodicSync(): void {
    // Try to sync every 30 seconds when online
    setInterval(() => {
      if (this.isOnline && !this.syncInProgress) {
        this.syncQueue();
      }
    }, 30000);
  }

  public queueEmail(contactId: number): string {
    const emailId = `email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const queuedEmail: QueuedEmail = {
      id: emailId,
      contactId,
      timestamp: Date.now(),
      status: 'pending',
      retryCount: 0
    };

    this.queue.push(queuedEmail);
    this.saveQueue();

    // Try to send immediately if online
    if (this.isOnline) {
      this.syncQueue();
    }

    return emailId;
  }

  public async syncQueue(): Promise<void> {
    if (this.syncInProgress || !this.isOnline) {
      return;
    }

    this.syncInProgress = true;
    const pendingEmails = this.queue.filter(email => 
      email.status === 'pending' || email.status === 'failed'
    );

    for (const email of pendingEmails) {
      try {
        // Update status to sending
        email.status = 'sending';
        this.saveQueue();

        // Try to send the email
        const response = await apiRequest('POST', `/api/contacts/${email.contactId}/email`, {});

        if (response.ok) {
          const result = await response.json();
          
          // Handle mailto response
          if (result.method === 'mailto' && result.url) {
            // Open mailto link in default email client
            window.location.href = result.url;
            
            // Show notification about attachment if needed
            if (result.hasAttachments) {
              // Could add toast notification here if needed
            }
          }
          
          email.status = 'sent';
          email.error = undefined;
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error) {
        email.status = 'failed';
        email.retryCount++;
        email.error = error instanceof Error ? error.message : 'Unknown error';
        
        // Remove from queue after 3 failed attempts
        if (email.retryCount >= 3) {
          this.queue = this.queue.filter(e => e.id !== email.id);
        }
      }
    }

    // Remove sent emails from queue
    this.queue = this.queue.filter(email => email.status !== 'sent');
    this.saveQueue();
    this.syncInProgress = false;
  }

  public retryEmail(emailId: string): void {
    const email = this.queue.find(e => e.id === emailId);
    if (email) {
      email.status = 'pending';
      email.retryCount = 0;
      email.error = undefined;
      this.saveQueue();
      
      if (this.isOnline) {
        this.syncQueue();
      }
    }
  }

  public removeEmail(emailId: string): void {
    this.queue = this.queue.filter(e => e.id !== emailId);
    this.saveQueue();
  }

  public getQueue(): QueuedEmail[] {
    return [...this.queue];
  }

  public isConnected(): boolean {
    return this.isOnline;
  }

  public subscribe(listener: (queue: QueuedEmail[], isOnline: boolean) => void): () => void {
    this.listeners.push(listener);
    // Call immediately with current state
    listener(this.getQueue(), this.isOnline);
    
    // Return unsubscribe function
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      listener(this.getQueue(), this.isOnline);
    });
  }
}

export const offlineEmailManager = new OfflineEmailManager();