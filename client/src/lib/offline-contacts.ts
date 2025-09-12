import { apiRequest, queryClient } from '@/lib/queryClient';
import { processOCR } from '@/lib/ocr';

export interface OfflineContact {
  id: string;
  imageData?: string;
  basicData: {
    name: string;
    title: string;
    company: string;
    email: string;
    phone: string;
    address: string;
    website: string;
  };
  enhancedData?: any;
  meetingLocation?: string;
  timestamp: number;
  status: 'offline' | 'enhancing' | 'enhanced' | 'saved' | 'failed';
  retryCount: number;
  error?: string;
}

class OfflineContactManager {
  private contacts: OfflineContact[] = [];
  private isOnline: boolean = true; // FORCE ONLINE: navigator.onLine unreliable in production
  private syncInProgress: boolean = false;
  private listeners: ((contacts: OfflineContact[], isOnline: boolean) => void)[] = [];

  constructor() {
    this.loadContacts();
    this.setupConnectivityListeners();
    this.startPeriodicSync();
  }

  private loadContacts(): void {
    try {
      const stored = localStorage.getItem('offline-contacts');
      if (stored) {
        this.contacts = JSON.parse(stored);
      }
    } catch (error) {
      console.error('Failed to load offline contacts:', error);
      this.contacts = [];
    }
  }

  private saveContacts(): void {
    try {
      localStorage.setItem('offline-contacts', JSON.stringify(this.contacts));
      this.notifyListeners();
    } catch (error) {
      console.error('Failed to save offline contacts:', error);
    }
  }

  private setupConnectivityListeners(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.notifyListeners();
      this.syncContacts();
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
        this.syncContacts();
      }
    }, 30000);
  }

  public storeOfflineContact(
    basicData: OfflineContact['basicData'], 
    imageData?: string, 
    meetingLocation?: string
  ): string {
    const contactId = `offline_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const offlineContact: OfflineContact = {
      id: contactId,
      imageData,
      basicData,
      meetingLocation,
      timestamp: Date.now(),
      status: 'offline',
      retryCount: 0
    };

    this.contacts.push(offlineContact);
    this.saveContacts();

    // Try to enhance and save immediately if online
    if (this.isOnline) {
      this.syncContacts();
    }

    return contactId;
  }

  public async syncContacts(): Promise<void> {
    if (this.syncInProgress || !this.isOnline) {
      return;
    }

    this.syncInProgress = true;
    const pendingContacts = this.contacts.filter(contact => 
      contact.status === 'offline' || contact.status === 'failed'
    );

    for (const contact of pendingContacts) {
      try {
        // Step 1: Enhance contact data if we have image data
        if (contact.imageData && !contact.enhancedData) {
          contact.status = 'enhancing';
          this.saveContacts();

          try {
            const enhancedResult = await processOCR(contact.imageData);
            contact.enhancedData = enhancedResult.extractedData;
            
            // Merge enhanced data with basic data, preferring enhanced where available
            const mergedData = {
              ...contact.basicData,
              ...contact.enhancedData,
              // Keep basic data if enhanced field is empty
              name: contact.enhancedData.name || contact.basicData.name,
              email: contact.enhancedData.email || contact.basicData.email,
              phone: contact.enhancedData.phone || contact.basicData.phone,
            };
            contact.enhancedData = mergedData;
            contact.status = 'enhanced';
            this.saveContacts();
          } catch (enhanceError) {
            console.warn('Failed to enhance contact, using basic data:', enhanceError);
            // Continue with basic data if enhancement fails
            contact.enhancedData = contact.basicData;
            contact.status = 'enhanced';
          }
        }

        // Step 2: Save to server
        const dataToSave = contact.enhancedData || contact.basicData;
        const contactPayload = {
          ...dataToSave,
          meetingLocation: contact.meetingLocation,
          rawOcrData: contact.enhancedData ? { 
            basicExtraction: contact.basicData,
            enhancedExtraction: contact.enhancedData 
          } : { basicExtraction: contact.basicData },
          ocrConfidence: 85 // Default confidence for offline scans
        };

        const response = await apiRequest('POST', '/api/contacts', contactPayload);

        if (response.ok) {
          contact.status = 'saved';
          contact.error = undefined;
        } else {
          throw new Error(`HTTP ${response.status}`);
        }
      } catch (error) {
        contact.status = 'failed';
        contact.retryCount++;
        contact.error = error instanceof Error ? error.message : 'Unknown error';
        
        // Remove from queue after 3 failed attempts
        if (contact.retryCount >= 3) {
          this.contacts = this.contacts.filter(c => c.id !== contact.id);
        }
      }
    }

    // Remove successfully saved contacts from offline storage
    this.contacts = this.contacts.filter(contact => contact.status !== 'saved');
    this.saveContacts();
    
    // Invalidate contacts cache to refresh the UI
    queryClient.invalidateQueries({ queryKey: ['/api/contacts'] });
    queryClient.invalidateQueries({ queryKey: ['/api/subscription/balance'] });
    
    this.syncInProgress = false;
  }

  public retryContact(contactId: string): void {
    const contact = this.contacts.find(c => c.id === contactId);
    if (contact) {
      contact.status = 'offline';
      contact.retryCount = 0;
      contact.error = undefined;
      this.saveContacts();
      
      if (this.isOnline) {
        this.syncContacts();
      }
    }
  }

  public removeContact(contactId: string): void {
    this.contacts = this.contacts.filter(c => c.id !== contactId);
    this.saveContacts();
  }

  public getContacts(): OfflineContact[] {
    return [...this.contacts];
  }

  public isConnected(): boolean {
    return this.isOnline;
  }

  public getPendingCount(): number {
    return this.contacts.filter(c => 
      c.status === 'offline' || c.status === 'enhancing' || c.status === 'enhanced'
    ).length;
  }

  public subscribe(listener: (contacts: OfflineContact[], isOnline: boolean) => void): () => void {
    this.listeners.push(listener);
    // Call immediately with current state
    listener(this.getContacts(), this.isOnline);
    
    // Return unsubscribe function
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notifyListeners(): void {
    this.listeners.forEach(listener => {
      listener(this.getContacts(), this.isOnline);
    });
  }
}

export const offlineContactManager = new OfflineContactManager();