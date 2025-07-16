// Debug OAuth configuration
import { google } from 'googleapis';

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
const redirectUri = 'http://localhost:5000/auth/google/callback';

console.log('=== OAuth Configuration Debug ===');
console.log('Client ID:', clientId);
console.log('Client Secret length:', clientSecret?.length);
console.log('Client Secret prefix:', clientSecret?.substring(0, 10));
console.log('Redirect URI:', redirectUri);

const oauth2Client = new google.auth.OAuth2(clientId, clientSecret, redirectUri);

// Test auth URL generation
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  prompt: 'consent',
  scope: [
    'https://www.googleapis.com/auth/gmail.send',
    'https://www.googleapis.com/auth/userinfo.email'
  ],
});

console.log('\n=== Generated Auth URL ===');
const url = new URL(authUrl);
console.log('Base URL:', url.origin + url.pathname);
console.log('Client ID param:', url.searchParams.get('client_id'));
console.log('Redirect URI param:', url.searchParams.get('redirect_uri'));
console.log('Scope param:', url.searchParams.get('scope'));