// Quick deployment verification script
const https = require('https');

console.log('Checking production deployment status...');

const options = {
  hostname: 'letsconnect.replit.app',
  port: 443,
  path: '/',
  method: 'HEAD',
  headers: {
    'User-Agent': 'Mozilla/5.0 (compatible; DeployCheck/1.0)'
  }
};

const req = https.request(options, (res) => {
  console.log(`Production status: ${res.statusCode}`);
  console.log('Headers:', res.headers);
  
  if (res.statusCode === 200) {
    console.log('✓ Production site is responding');
  } else {
    console.log('⚠ Production deployment may need manual trigger');
  }
});

req.on('error', (e) => {
  console.error('Production check failed:', e.message);
});

req.end();