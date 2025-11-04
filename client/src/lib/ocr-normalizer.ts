import { createWorker } from 'tesseract.js';

export interface NormalizationResult {
  blob: Blob;
  width: number;
  height: number;
  rotationApplied: number;
  source: 'camera' | 'upload';
}

/**
 * Normalizes business card images for consistent OCR quality
 * Used by both camera capture and file upload paths
 * 
 * Steps:
 * 1. Crop to ROI (teal guide if present)
 * 2. Detect and correct orientation using OSD
 * 3. Resize to ~2200px long edge (no upscaling beyond 3000px)
 * 4. Grayscale conversion
 * 5. Light denoise + contrast boost + sharpen
 */
export async function normalizeCardImage(
  input: HTMLCanvasElement | HTMLImageElement | Blob,
  roiBounds?: { x: number; y: number; width: number; height: number },
  source: 'camera' | 'upload' = 'upload'
): Promise<NormalizationResult> {
  
  console.log('🔄 Normalizing image for OCR...', { source, hasROI: !!roiBounds });
  
  // Step 1: Load input into canvas
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  
  let sourceImage: HTMLImageElement | HTMLCanvasElement;
  
  if (input instanceof Blob) {
    // Convert blob to image
    console.log('📥 Loading blob as image:', { type: input.type, size: input.size });
    const url = URL.createObjectURL(input);
    const img = new Image();
    
    try {
      await new Promise((resolve, reject) => {
        img.onload = () => {
          console.log('✅ Image loaded successfully:', { width: img.width, height: img.height });
          resolve(null);
        };
        img.onerror = (event) => {
          console.error('❌ Image load error event:', {
            type: event?.type,
            target: event?.target,
            currentTarget: event?.currentTarget,
            blobUrl: url,
            blobType: input.type,
            blobSize: input.size
          });
          reject(new Error(`Failed to load blob as image. Blob type: ${input.type}, size: ${input.size}`));
        };
        console.log('Setting img.src to blob URL:', url);
        img.src = url;
      });
      
      sourceImage = img;
    } finally {
      // Always revoke URL, even if loading failed
      URL.revokeObjectURL(url);
    }
  } else {
    console.log('📥 Using existing canvas/image element');
    sourceImage = input;
  }
  
  // Step 2: Crop to ROI if provided (camera path with teal guide)
  try {
    if (roiBounds) {
      canvas.width = roiBounds.width;
      canvas.height = roiBounds.height;
      ctx.drawImage(
        sourceImage,
        roiBounds.x, roiBounds.y, roiBounds.width, roiBounds.height,
        0, 0, roiBounds.width, roiBounds.height
      );
      console.log('✂️ Cropped to ROI:', roiBounds);
    } else {
      // No ROI - use full image
      canvas.width = sourceImage.width;
      canvas.height = sourceImage.height;
      ctx.drawImage(sourceImage, 0, 0);
    }
  } catch (error) {
    console.error('❌ Failed to draw image to canvas:', error);
    throw new Error(`Canvas drawing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
  
  // Step 3: Detect orientation using Tesseract OSD (Orientation and Script Detection)
  let rotationNeeded = 0;
  try {
    const osdWorker = await createWorker('eng');
    const osdCanvas = document.createElement('canvas');
    const osdCtx = osdCanvas.getContext('2d')!;
    
    // Use a smaller version for faster OSD
    const scaleFactor = Math.min(1, 800 / Math.max(canvas.width, canvas.height));
    osdCanvas.width = canvas.width * scaleFactor;
    osdCanvas.height = canvas.height * scaleFactor;
    osdCtx.drawImage(canvas, 0, 0, osdCanvas.width, osdCanvas.height);
    
    const { data } = await osdWorker.detect(osdCanvas);
    await osdWorker.terminate();
    
    // Tesseract returns rotation in degrees: 0, 90, 180, 270
    rotationNeeded = data.orientation_degrees || 0;
    console.log('📐 OSD detected rotation:', rotationNeeded);
  } catch (osdError) {
    console.warn('OSD detection failed, assuming 0° rotation:', osdError);
  }
  
  // Step 4: Apply rotation if needed
  if (rotationNeeded !== 0) {
    const rotatedCanvas = document.createElement('canvas');
    const rotatedCtx = rotatedCanvas.getContext('2d')!;
    
    // Calculate new dimensions after rotation
    if (rotationNeeded === 90 || rotationNeeded === 270) {
      rotatedCanvas.width = canvas.height;
      rotatedCanvas.height = canvas.width;
    } else {
      rotatedCanvas.width = canvas.width;
      rotatedCanvas.height = canvas.height;
    }
    
    // Apply rotation
    rotatedCtx.translate(rotatedCanvas.width / 2, rotatedCanvas.height / 2);
    rotatedCtx.rotate((rotationNeeded * Math.PI) / 180);
    rotatedCtx.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    
    // Replace canvas with rotated version
    canvas.width = rotatedCanvas.width;
    canvas.height = rotatedCanvas.height;
    ctx.drawImage(rotatedCanvas, 0, 0);
    
    console.log('🔄 Applied rotation:', rotationNeeded);
  }
  
  // Step 5: Resize to target dimensions (~2200px long edge, no upscaling beyond 3000px)
  const longEdge = Math.max(canvas.width, canvas.height);
  const targetLongEdge = 2200;
  const maxLongEdge = 3000;
  
  let scale = 1;
  if (longEdge > targetLongEdge) {
    scale = targetLongEdge / longEdge;
  } else if (longEdge < targetLongEdge && longEdge < maxLongEdge) {
    // Only upscale if below target and won't exceed max
    scale = Math.min(targetLongEdge / longEdge, maxLongEdge / longEdge);
  }
  
  if (scale !== 1) {
    const resizedCanvas = document.createElement('canvas');
    const resizedCtx = resizedCanvas.getContext('2d')!;
    resizedCanvas.width = Math.round(canvas.width * scale);
    resizedCanvas.height = Math.round(canvas.height * scale);
    resizedCtx.drawImage(canvas, 0, 0, resizedCanvas.width, resizedCanvas.height);
    
    canvas.width = resizedCanvas.width;
    canvas.height = resizedCanvas.height;
    ctx.drawImage(resizedCanvas, 0, 0);
    
    console.log('📏 Resized:', { from: longEdge, to: Math.max(canvas.width, canvas.height), scale });
  }
  
  // Step 6: Image enhancements - Grayscale + Denoise + Contrast + Sharpen
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  
  // 6a. Grayscale conversion
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    data[i] = data[i + 1] = data[i + 2] = gray;
  }
  
  // 6b. Light bilateral denoise (approximate with simple averaging)
  const denoised = new Uint8ClampedArray(data);
  const radius = 1;
  for (let y = radius; y < canvas.height - radius; y++) {
    for (let x = radius; x < canvas.width - radius; x++) {
      const idx = (y * canvas.width + x) * 4;
      let sum = 0;
      let count = 0;
      
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const neighborIdx = ((y + dy) * canvas.width + (x + dx)) * 4;
          sum += data[neighborIdx];
          count++;
        }
      }
      
      denoised[idx] = denoised[idx + 1] = denoised[idx + 2] = sum / count;
    }
  }
  
  // 6c. CLAHE-like adaptive contrast boost
  for (let i = 0; i < denoised.length; i += 4) {
    const value = denoised[i];
    // Simple contrast curve: increase mid-tones
    const enhanced = Math.min(255, Math.max(0, (value - 128) * 1.3 + 128));
    denoised[i] = denoised[i + 1] = denoised[i + 2] = enhanced;
  }
  
  // 6d. Light unsharp mask (sharpen)
  const sharpened = new Uint8ClampedArray(denoised);
  const sharpRadius = 1;
  const sharpAmount = 0.5;
  
  for (let y = sharpRadius; y < canvas.height - sharpRadius; y++) {
    for (let x = sharpRadius; x < canvas.width - sharpRadius; x++) {
      const idx = (y * canvas.width + x) * 4;
      let sum = 0;
      let count = 0;
      
      for (let dy = -sharpRadius; dy <= sharpRadius; dy++) {
        for (let dx = -sharpRadius; dx <= sharpRadius; dx++) {
          const neighborIdx = ((y + dy) * canvas.width + (x + dx)) * 4;
          sum += denoised[neighborIdx];
          count++;
        }
      }
      
      const blurred = sum / count;
      const original = denoised[idx];
      const sharpValue = original + sharpAmount * (original - blurred);
      sharpened[idx] = sharpened[idx + 1] = sharpened[idx + 2] = Math.min(255, Math.max(0, sharpValue));
    }
  }
  
  // Apply enhanced data back to canvas
  for (let i = 0; i < data.length; i += 4) {
    data[i] = data[i + 1] = data[i + 2] = sharpened[i];
    data[i + 3] = 255; // Alpha
  }
  ctx.putImageData(imageData, 0, 0);
  
  console.log('✨ Applied enhancements: grayscale + denoise + contrast + sharpen');
  
  // Step 7: Convert to blob (high-quality JPEG 85%)
  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob(
      (b) => resolve(b!),
      'image/jpeg',
      0.85
    );
  });
  
  console.log('✅ Normalization complete:', {
    source,
    finalSize: { width: canvas.width, height: canvas.height },
    rotation: rotationNeeded,
    blobSize: `${(blob.size / 1024).toFixed(1)}KB`
  });
  
  return {
    blob,
    width: canvas.width,
    height: canvas.height,
    rotationApplied: rotationNeeded,
    source
  };
}

/**
 * Rotates a blob image by the specified degrees
 * Used for 90° retry logic when OCR confidence is low
 */
export async function rotateImageBlob(blob: Blob, degrees: 90 | 180 | 270): Promise<Blob> {
  const img = new Image();
  const url = URL.createObjectURL(blob);
  
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });
  
  URL.revokeObjectURL(url);
  
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d')!;
  
  // Set canvas dimensions based on rotation
  if (degrees === 90 || degrees === 270) {
    canvas.width = img.height;
    canvas.height = img.width;
  } else {
    canvas.width = img.width;
    canvas.height = img.height;
  }
  
  // Apply rotation
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  
  return new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b!), 'image/jpeg', 0.85);
  });
}
