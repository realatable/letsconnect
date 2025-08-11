export interface Contact {
  id: number;
  name: string;
  title?: string;
  company?: string;
  email?: string;
  phone?: string;
  address?: string;
  website?: string;
  notes?: string;
  meetingLocation?: string;
  scanDate: string;
  isVerified?: boolean;
  rawOcrData?: any;
  ocrConfidence?: number;
  profileImage?: string;
}

export interface UserProfile {
  id?: number;
  fullName?: string;
  email?: string;
  title?: string;
  company?: string;
  phone?: string;
  website?: string;
  linkedin?: string;
  leadMagnetUrl?: string;
  leadMagnetFile?: string;
  bookMeetingUrl?: string;
  profileImage?: string;
}

export interface Subscription {
  id: number;
  isPro: boolean;
  trialStartDate?: string;
  trialEndDate?: string;
  purchaseDate?: string;
  scanCount: number;
  exportCount: number;
}

export interface OCRResult {
  extractedData: Partial<Contact>;
  confidence: number;
  rawText: string;
  method?: string;
  fallbackUsed?: boolean;
  tesseractConfidence?: number;
  threshold?: number;
}
