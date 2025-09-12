import { createWorker } from 'tesseract.js';
import type { OCRResult } from '@/types/contact';

export async function processOCR(imageData: string): Promise<OCRResult> {
  const worker = await createWorker('eng');
  
  try {
    // Use basic OCR configuration to avoid WebAssembly errors
    const { data: { text, confidence } } = await worker.recognize(imageData);
    
    // Clean up common OCR errors that affect email detection
    const cleanedText = text
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
    
    // Send Tesseract result to backend for contact field extraction
    const response = await fetch('/api/ocr/process', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ 
        imageData, 
        tesseractResult: { text: cleanedText, confidence } 
      }),
      credentials: 'include', // CRITICAL: Include session cookie for authentication
    });
    
    if (!response.ok) {
      throw new Error('Failed to process OCR data');
    }
    
    const result = await response.json();
    
    return {
      extractedData: result.extractedData,
      confidence: result.confidence,
      rawText: result.rawText,
      method: result.method || 'tesseract',
      fallbackUsed: result.fallbackUsed || false,
      tesseractConfidence: result.tesseractConfidence,
      threshold: result.threshold
    };
  } finally {
    await worker.terminate();
  }
}

export function extractContactFields(text: string) {
  const lines = text.split('\n').map(line => line.trim()).filter(line => line);
  
  const extracted = {
    name: '',
    title: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    website: ''
  };

  // Email extraction
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/;
  const emailMatch = text.match(emailRegex);
  if (emailMatch) {
    extracted.email = emailMatch[0];
  }

  // Phone extraction - multiple formats
  const phoneRegex = /(\+?1?[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/;
  const phoneMatch = text.match(phoneRegex);
  if (phoneMatch) {
    extracted.phone = phoneMatch[0];
  }

  // Website extraction
  const websiteRegex = /(https?:\/\/)?(www\.)?[a-zA-Z0-9-]+\.[a-zA-Z]{2,}/;
  const websiteMatch = text.match(websiteRegex);
  if (websiteMatch) {
    extracted.website = websiteMatch[0];
  }

  // Name is typically the first line or largest text
  if (lines.length > 0) {
    extracted.name = lines[0];
  }

  // Title and company heuristics
  for (let i = 1; i < Math.min(lines.length, 4); i++) {
    const line = lines[i];
    if (line && !line.includes('@') && !phoneRegex.test(line) && !websiteRegex.test(line)) {
      if (!extracted.title) {
        extracted.title = line;
      } else if (!extracted.company) {
        extracted.company = line;
      }
    }
  }

  return extracted;
}
