// QR Code data parsing utilities
import type { Contact } from "@shared/schema";

interface ParsedQRData {
  name?: string;
  title?: string;
  company?: string;
  email?: string;
  phone?: string;
  website?: string;
  address?: string;
  notes?: string;
}

/**
 * Parse QR code data and extract contact information
 * Supports various formats: vCard, JSON, plain text with patterns
 */
export function parseQRData(qrData: string): ParsedQRData {
  // Remove whitespace and normalize
  const data = qrData.trim();
  
  // Try vCard format first (most common for business cards)
  if (data.startsWith('BEGIN:VCARD') || data.includes('VCARD')) {
    return parseVCard(data);
  }
  
  // Try JSON format
  if (data.startsWith('{') && data.endsWith('}')) {
    try {
      const parsed = JSON.parse(data);
      return normalizeContactData(parsed);
    } catch (error) {
      console.warn('Failed to parse JSON QR data:', error);
    }
  }
  
  // Try URL format (contact sharing links or business card URLs)
  if (data.startsWith('http')) {
    return parseContactURL(data);
  }
  
  // Try plain text with patterns
  return parseTextPatterns(data);
}

/**
 * Parse vCard format (RFC 6350)
 * Common format: BEGIN:VCARD\nVERSION:3.0\nFN:John Doe\n...
 */
function parseVCard(vcard: string): ParsedQRData {
  const lines = vcard.split(/\r?\n/);
  const result: ParsedQRData = {};
  
  for (const line of lines) {
    const [property, value] = line.split(':');
    if (!property || !value) continue;
    
    const prop = property.trim().toUpperCase();
    const val = value.trim();
    
    switch (prop) {
      case 'FN': // Full Name
      case 'N': // Name (sometimes formatted as Last;First)
        if (!result.name) {
          result.name = val.includes(';') ? val.split(';').reverse().join(' ').trim() : val;
        }
        break;
      case 'TITLE':
        result.title = val;
        break;
      case 'ORG': // Organization
        result.company = val;
        break;
      case 'EMAIL':
        if (!result.email) {
          result.email = val;
        }
        break;
      case 'TEL': // Telephone
        if (!result.phone) {
          result.phone = val;
        }
        break;
      case 'URL':
        if (!result.website) {
          result.website = val;
        }
        break;
      case 'ADR': // Address
        if (!result.address) {
          // vCard address format: PO Box;Extended;Street;City;State;Postal;Country
          result.address = val.split(';').filter(Boolean).join(', ');
        }
        break;
      case 'NOTE':
        result.notes = val;
        break;
    }
  }
  
  return result;
}

/**
 * Parse JSON contact data and normalize field names
 */
function normalizeContactData(data: any): ParsedQRData {
  const result: ParsedQRData = {};
  
  // Common field mappings
  const fieldMap = {
    // Name variations
    name: ['name', 'fullName', 'full_name', 'displayName', 'fn'],
    // Title variations  
    title: ['title', 'jobTitle', 'job_title', 'position', 'role'],
    // Company variations
    company: ['company', 'organization', 'org', 'employer', 'business'],
    // Email variations
    email: ['email', 'emailAddress', 'email_address', 'mail'],
    // Phone variations
    phone: ['phone', 'phoneNumber', 'phone_number', 'tel', 'mobile', 'cell'],
    // Website variations
    website: ['website', 'url', 'homepage', 'web', 'site'],
    // Address variations
    address: ['address', 'addr', 'location', 'street'],
    // Notes variations
    notes: ['notes', 'note', 'description', 'bio', 'about']
  };
  
  for (const [field, variations] of Object.entries(fieldMap)) {
    for (const variation of variations) {
      if (data[variation] && !result[field as keyof ParsedQRData]) {
        result[field as keyof ParsedQRData] = String(data[variation]);
        break;
      }
    }
  }
  
  return result;
}

/**
 * Parse contact sharing URLs that might contain contact data
 */
function parseContactURL(url: string): ParsedQRData {
  const result: ParsedQRData = {};
  
  try {
    const urlObj = new URL(url);
    const params = urlObj.searchParams;
    
    // Common URL parameter mappings
    result.name = params.get('name') || params.get('fn') || undefined;
    result.email = params.get('email') || params.get('mail') || undefined;
    result.phone = params.get('phone') || params.get('tel') || undefined;
    result.company = params.get('company') || params.get('org') || undefined;
    result.title = params.get('title') || params.get('job') || undefined;
    result.website = params.get('website') || params.get('url') || url; // Use the URL itself as website
    
    // Try to extract name from domain or path for better contact naming
    if (!result.name) {
      const hostname = urlObj.hostname.toLowerCase();
      const pathSegments = urlObj.pathname.split('/').filter(Boolean);
      
      // Extract from common business card URL patterns
      if (hostname.includes('realatable')) {
        result.name = 'Realatable Contact';
        result.company = 'Realatable';
      } else if (pathSegments.length > 0) {
        // Use last path segment as potential name
        const lastSegment = pathSegments[pathSegments.length - 1];
        if (lastSegment && lastSegment.length > 2) {
          result.name = lastSegment.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
        }
      }
    }
    
    // If still no name, use domain
    if (!result.name) {
      const domain = urlObj.hostname.replace('www.', '').split('.')[0];
      result.name = domain.charAt(0).toUpperCase() + domain.slice(1) + ' Contact';
    }
    
  } catch (error) {
    console.warn('Failed to parse contact URL:', error);
    // If URL parsing fails, still save the URL
    result.website = url;
    result.name = 'QR Contact';
  }
  
  return result;
}

/**
 * Parse plain text using common patterns and heuristics
 */
function parseTextPatterns(text: string): ParsedQRData {
  const result: ParsedQRData = {};
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  
  for (const line of lines) {
    // Email pattern
    if (!result.email && /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/.test(line)) {
      const emailMatch = line.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/);
      if (emailMatch) {
        result.email = emailMatch[0];
      }
    }
    
    // Phone pattern
    if (!result.phone && /[\+]?[\d\s\-\(\)]{10,}/.test(line)) {
      const phoneMatch = line.match(/[\+]?[\d\s\-\(\)]{10,}/);
      if (phoneMatch) {
        result.phone = phoneMatch[0];
      }
    }
    
    // Website pattern
    if (!result.website && /https?:\/\/[^\s]+/.test(line)) {
      const urlMatch = line.match(/https?:\/\/[^\s]+/);
      if (urlMatch) {
        result.website = urlMatch[0];
      }
    }
    
    // Name pattern (first line that's not email/phone/url, likely a name)
    if (!result.name && !line.includes('@') && !line.includes('http') && !/^\+?[\d\s\-\(\)]+$/.test(line)) {
      result.name = line;
    }
  }
  
  return result;
}

/**
 * Convert parsed QR data to contact format for database insertion
 */
export function qrDataToContact(qrData: string): Partial<Contact> {
  console.log("Converting QR data to contact:", qrData);
  console.log("QR data type:", typeof qrData);
  console.log("QR data length:", qrData?.length);
  
  const parsed = parseQRData(qrData);
  console.log("Parsed QR data result:", parsed);
  
  return {
    name: parsed.name || 'Unknown Contact',
    title: parsed.title || undefined,
    company: parsed.company || undefined,
    email: parsed.email || undefined,
    phone: parsed.phone || undefined,
    website: parsed.website || undefined,
    address: parsed.address || undefined,
    notes: parsed.notes ? `QR Code Data: ${parsed.notes}` : 'Imported from QR Code',
    isVerified: true, // QR codes are typically accurate
    rawOcrData: { qrCode: qrData }, // Store original QR data
    ocrConfidence: 100 // QR codes are 100% accurate when decoded
  };
}