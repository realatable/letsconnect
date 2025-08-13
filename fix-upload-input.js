// Script to fix the upload input issue that shows camera options
const fs = require('fs');

// Read the camera page file
let cameraContent = fs.readFileSync('client/src/pages/camera.tsx', 'utf8');

// Replace the problematic input element
const newInput = `      {/* File input that forces gallery/file picker only */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        id="file-input"
        onChange={handleFileUpload}
        className="hidden"
        style={{ display: 'none' }}
      />`;

// Replace the existing input
cameraContent = cameraContent.replace(
  /\s*{\/\* Hidden file input[^}]*\*\/}\s*<input[^>]*>[^<]*<\/input>/g,
  '\n' + newInput
);

// Write the fixed content back
fs.writeFileSync('client/src/pages/camera.tsx', cameraContent);
console.log('Fixed camera upload input');
