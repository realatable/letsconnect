import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function processIcon() {
  const inputPath = 'attached_assets/LetsConnect_1761009175157.jpeg';
  const outputDir = 'client/public';
  
  console.log('Processing icon...');
  
  try {
    // Create 192x192 version
    await sharp(inputPath)
      .resize(192, 192, {
        fit: 'cover',
        position: 'center'
      })
      .png()
      .toFile(path.join(outputDir, 'icon-192.png'));
    
    console.log('✓ Created icon-192.png');
    
    // Create 512x512 version
    await sharp(inputPath)
      .resize(512, 512, {
        fit: 'cover',
        position: 'center'
      })
      .png()
      .toFile(path.join(outputDir, 'icon-512.png'));
    
    console.log('✓ Created icon-512.png');
    
    console.log('\n✅ Icon processing complete!');
  } catch (error) {
    console.error('Error processing icon:', error);
    process.exit(1);
  }
}

processIcon();
