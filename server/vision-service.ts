import { ImageAnnotatorClient } from '@google-cloud/vision';

interface VisionOCRResult {
  text: string;
  confidence: number;
  boundingBoxes?: any[];
}

export class VisionService {
  private client: ImageAnnotatorClient | null = null;
  
  constructor() {
    this.initializeClient();
  }

  private initializeClient() {
    try {
      // Check if Google Cloud credentials are available
      const googleCredentials = process.env.GOOGLE_APPLICATION_CREDENTIALS;
      const visionKey = process.env.GOOGLE_CLOUD_VISION_KEY;
      
      if (!googleCredentials && !visionKey) {
        console.log('Google Cloud Vision API credentials not found. Vision API will be unavailable.');
        return;
      }

      // Initialize client with credentials
      if (visionKey) {
        // Use API key if provided
        this.client = new ImageAnnotatorClient({
          apiKey: visionKey
        });
      } else if (googleCredentials) {
        // Check if credentials are JSON string or file path
        if (googleCredentials.startsWith('{')) {
          // JSON string - parse and use directly
          const credentials = JSON.parse(googleCredentials);
          this.client = new ImageAnnotatorClient({
            credentials: credentials,
            projectId: credentials.project_id
          });
        } else {
          // File path - use directly with keyFilename
          this.client = new ImageAnnotatorClient({
            keyFilename: './google-credentials.json'
          });
        }
      }
      
      // Google Cloud Vision API removed - using QR + Tesseract only
    } catch (error) {
      console.error('Failed to initialize Google Cloud Vision API:', error);
      this.client = null;
    }
  }

  async processImage(imageData: string): Promise<VisionOCRResult | null> {
    if (!this.client) {
      console.log('Google Cloud Vision API not available');
      return null;
    }

    try {
      // Convert base64 image data to buffer
      const imageBuffer = this.base64ToBuffer(imageData);
      
      // Perform text detection
      const [result] = await this.client.textDetection({
        image: {
          content: imageBuffer
        }
      });

      const detections = result.textAnnotations;
      
      if (!detections || detections.length === 0) {
        return {
          text: '',
          confidence: 0
        };
      }

      // First annotation contains the full detected text
      const fullText = detections[0].description || '';
      
      // Calculate average confidence from all word-level detections
      let totalConfidence = 0;
      let confidenceCount = 0;
      
      // Skip the first detection (full text) and process individual words
      for (let i = 1; i < detections.length; i++) {
        const detection = detections[i];
        if (detection.confidence !== undefined && detection.confidence !== null) {
          totalConfidence += detection.confidence;
          confidenceCount++;
        }
      }
      
      const averageConfidence = confidenceCount > 0 ? 
        Math.round((totalConfidence / confidenceCount) * 100) : 85;

      return {
        text: fullText,
        confidence: averageConfidence,
        boundingBoxes: detections.slice(1) // Word-level detections
      };

    } catch (error: any) {
      console.error('Google Cloud Vision API error:', error);
      return null;
    }
  }

  private base64ToBuffer(base64Data: string): Buffer {
    // Remove data URL prefix if present (e.g., "data:image/jpeg;base64,")
    const base64String = base64Data.replace(/^data:image\/[a-z]+;base64,/, '');
    return Buffer.from(base64String, 'base64');
  }

  isAvailable(): boolean {
    // Check if credentials are actually configured for billing
    const hasCredentials = this.client !== null;
    const hasApiKey = !!process.env.GOOGLE_CLOUD_VISION_KEY;
    const hasServiceAccount = !!process.env.GOOGLE_APPLICATION_CREDENTIALS;
    
    // Vision API requires billing to be enabled, so we're more conservative
    return hasCredentials && (hasApiKey || hasServiceAccount);
  }

  async testConnection(): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    try {
      // Create a simple test image (1x1 white pixel)
      const testImage = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64');
      
      await this.client.textDetection({
        image: {
          content: testImage
        }
      });
      
      return true;
    } catch (error: any) {
      // Check if it's a billing error specifically
      if (error.message && error.message.includes('billing')) {
        console.log('Google Cloud Vision API requires billing to be enabled. Using Tesseract-only mode.');
      } else {
        console.error('Google Cloud Vision API test failed:', error);
      }
      return false;
    }
  }
}

export const visionService = new VisionService();