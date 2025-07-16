// Quick OAuth test to isolate the issue
const { google } = require('googleapis');

async function testOAuth() {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    'http://localhost:5000/auth/google/callback'
  );

  console.log('Testing OAuth configuration...');
  console.log('Client ID:', process.env.GOOGLE_CLIENT_ID);
  console.log('Client Secret length:', process.env.GOOGLE_CLIENT_SECRET?.length);
  console.log('Client Secret starts with:', process.env.GOOGLE_CLIENT_SECRET?.substring(0, 6));

  // Test with a dummy code to see exact error
  try {
    await oauth2Client.getToken('dummy_code');
  } catch (error) {
    console.log('Error details:', {
      message: error.message,
      status: error.status,
      code: error.code
    });
  }
}

testOAuth();