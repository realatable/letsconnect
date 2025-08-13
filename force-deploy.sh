#!/bin/bash
echo "Force rebuilding production assets..."

# Clear any existing build
rm -rf dist/

# Rebuild with cache busting
npm run build

# Check the build results
echo "Production build contents:"
ls -la dist/public/assets/

# Verify our fixes are in the build
echo "Checking for our fixes in the build..."
if grep -r "Choose Photo" dist/; then
  echo "✓ Choose Photo text found in build"
else
  echo "✗ Choose Photo text NOT found in build"
fi

if ! grep -r "capture.*environment" dist/; then
  echo "✓ No capture=environment found in build"
else
  echo "✗ capture=environment still found in build"
fi

echo "Build verification complete!"