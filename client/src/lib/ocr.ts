import { createWorker } from 'tesseract.js';
import type { OCRResult } from '@/types/contact';

export async function processOCR(imageData: string): Promise<OCRResult> {
  let worker: any = null;
  
  try {
    // Validate image data before processing
    if (!imageData || !imageData.startsWith('data:image/')) {
      throw new Error('Invalid image data format');
    }
    
    // Create worker with better error handling
    worker = await createWorker('eng', undefined, {
      errorHandler: (err: any) => {
        console.warn('Tesseract warning:', err);
      }
    });
    
    // Add timeout to prevent indefinite hanging (60 seconds for uploaded files)
    const ocrPromise = worker.recognize(imageData);
    
    const timeoutPromise = new Promise((_, reject) => 
      setTimeout(() => reject(new Error('OCR timeout - image processing took too long')), 60000)
    );
    
    const { data: { text, confidence } } = await Promise.race([ocrPromise, timeoutPromise]);
    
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
  } catch (error) {
    console.error('OCR processing error:', error);
    console.error('Error details:', {
      message: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      type: typeof error,
      error
    });
    
    // If Tesseract fails for any reason, create a fallback result to keep the app functional
    console.warn('OCR error detected, using fallback contact data');
    
    // Provide a basic contact structure that users can edit
    return {
      extractedData: {
        name: 'Business Contact',
        title: 'Please edit this contact',
        company: 'Edit company name',
        email: '',
        phone: '',
        address: '',
        website: ''
      },
      confidence: 0,
      rawText: 'OCR processing failed - please edit contact details',
      method: 'fallback',
      fallbackUsed: true,
      tesseractConfidence: 0,
      threshold: 70
    };
  } finally {
    if (worker) {
      try {
        await worker.terminate();
      } catch (terminateError) {
        console.warn('Worker termination error:', terminateError);
      }
    }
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
