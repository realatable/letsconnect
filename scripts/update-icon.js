import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function processIcon() {
  const inputPath = join(__dirname, '../attached_assets/LetsConnectUpdated_1761068559544.png');
  const output192 = join(__dirname, '../client/public/icon-192.png');
  const output512 = join(__dirname, '../client/public/icon-512.png');

  try {
    // Create 192x192 version
    await sharp(inputPath)
      .resize(192, 192, {
        fit: 'cover',
        position: 'center'
      })
      .png()
      .toFile(output192);
    
    console.log('✓ Created icon-192.png');

    // Create 512x512 version
    await sharp(inputPath)
      .resize(512, 512, {
        fit: 'cover',
        position: 'center'
      })
      .png()
      .toFile(output512);
    
    console.log('✓ Created icon-512.png');
    
    console.log('\nIcon processing complete!');
  } catch (error) {
    console.error('Error processing icon:', error);
    process.exit(1);
  }
}

processIcon();
