import { ImageAnnotatorClient } from '@google-cloud/vision';

// Initialize Google Vision client
let visionClient: ImageAnnotatorClient | null = null;

try {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    visionClient = new ImageAnnotatorClient();
    console.log('Google Vision API initialized successfully');
  }
} catch (error) {
  console.warn('Google Vision API initialization failed:', error);
  visionClient = null;
}

export interface VisionOCRResult {
  text: string;
  confidence: number;
  method: 'google-vision';
}

export async function processWithGoogleVision(imageData: string): Promise<VisionOCRResult | null> {
  if (!visionClient) {
    console.warn('Google Vision client not available - falling back to Tesseract');
    return null;
  }

  try {
    // Convert base64 data to buffer
    const base64Data = imageData.replace(/^data:image\/[a-z]+;base64,/, '');
    const imageBuffer = Buffer.from(base64Data, 'base64');

    // Call Google Vision API with timeout
    const [result] = await Promise.race([
      visionClient.textDetection({
        image: { content: imageBuffer }
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Vision API timeout')), 10000)
      )
    ]) as any;

    const detections = result.textAnnotations || [];
    if (detections.length === 0) {
      console.warn('No text detected by Google Vision');
      return null;
    }

    // Get the full text (first detection contains all text)
    const fullText = detections[0]?.description || '';
    
    // Calculate confidence based on detection quality
    let confidence = 90; // Default high confidence for Google Vision
    
    // Adjust confidence based on text quality indicators
    if (fullText.length < 20) confidence -= 10;
    if (!/[a-zA-Z]{3,}/.test(fullText)) confidence -= 15;
    if (fullText.includes('?') || fullText.includes('�')) confidence -= 20;

    console.log('Google Vision OCR result:', {
      textLength: fullText.length,
      confidence,
      preview: fullText.substring(0, 100)
    });

    return {
      text: fullText,
      confidence: Math.max(50, confidence),
      method: 'google-vision'
    };

  } catch (error) {
    console.error('Google Vision OCR error:', error);
    return null;
  }
}

export function isGoogleVisionAvailable(): boolean {
  return visionClient !== null;
}