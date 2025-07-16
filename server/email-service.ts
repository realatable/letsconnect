import { google } from 'googleapis';
import { storage } from './storage';
import type { EmailAccount } from '@shared/schema';

interface EmailContent {
  subject: string;
  body: string;
  to: string;
  attachments?: Array<{
    filename: string;
    content: string;
    path?: string;
  }>;
}

export class EmailService {
  // Gmail OAuth setup
  private getGmailOAuth2Client() {
    // Use production domain when available, otherwise development domain
    const baseUrl = process.env.REPLIT_DOMAINS 
      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` 
      : process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
    
    const redirectUri = `${baseUrl}/auth/google/callback`;
    
    return new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      redirectUri
    );
  }

  // Generate OAuth URLs
  async getGoogleAuthUrl(): Promise<string> {
    const oauth2Client = this.getGmailOAuth2Client();
    return oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/userinfo.email'
      ],
    });
  }

  async getMicrosoftAuthUrl(): Promise<string> {
    // Microsoft Graph OAuth URL
    const clientId = process.env.MICROSOFT_CLIENT_ID;
    
    // Use production domain when available, otherwise development domain
    const baseUrl = process.env.REPLIT_DOMAINS 
      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` 
      : process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
    
    const redirectUri = `${baseUrl}/auth/microsoft/callback`;
    const scopes = 'https://graph.microsoft.com/Mail.Send https://graph.microsoft.com/User.Read';
    
    return `https://login.microsoftonline.com/common/oauth2/v2.0/authorize?` +
      `client_id=${clientId}&` +
      `response_type=code&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `scope=${encodeURIComponent(scopes)}&` +
      `response_mode=query`;
  }

  // Handle OAuth callbacks
  async handleGoogleCallback(code: string): Promise<EmailAccount> {
    console.log('Processing Google OAuth callback with code:', code.substring(0, 20) + '...');
    const oauth2Client = this.getGmailOAuth2Client();
    
    // Debug the exact parameters being sent
    console.log('Token exchange parameters:', {
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: 'http://localhost:5000/auth/google/callback',
      grant_type: 'authorization_code',
      code_length: code.length
    });
    
    try {
      // Add a small delay to prevent race conditions
      await new Promise(resolve => setTimeout(resolve, 1000));
      const { tokens } = await oauth2Client.getToken(code);
      console.log('Successfully exchanged code for tokens');
      oauth2Client.setCredentials(tokens);
      
      // Get user info
      const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
      const { data: userInfo } = await oauth2.userinfo.get();
      console.log('Retrieved user info for:', userInfo.email);
      
      // Store in database
      const emailAccount = await storage.createEmailAccount({
        provider: 'gmail',
        email: userInfo.email!,
        accessToken: tokens.access_token!,
        refreshToken: tokens.refresh_token || null,
        tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      });
      
      console.log('Successfully stored email account:', emailAccount.email);
      return emailAccount;
    } catch (error) {
      console.error('Detailed OAuth error:', {
        error: error.message,
        code: code.substring(0, 20) + '...',
        timestamp: new Date().toISOString()
      });
      throw error;
    }
  }

  async handleMicrosoftCallback(code: string): Promise<EmailAccount> {
    // Exchange code for tokens
    const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
    
    // Use production domain when available, otherwise development domain
    const baseUrl = process.env.REPLIT_DOMAINS 
      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` 
      : process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
    
    const redirectUri = `${baseUrl}/auth/microsoft/callback`;
    
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.MICROSOFT_CLIENT_ID!,
        client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
        code,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    
    const tokens = await tokenResponse.json();
    
    // Get user info
    const userResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const userInfo = await userResponse.json();
    
    // Store in database
    const emailAccount = await storage.createEmailAccount({
      provider: 'outlook',
      email: userInfo.userPrincipalName,
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token || null,
      tokenExpiry: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
    });
    
    return emailAccount;
  }

  // Send emails via OAuth
  async sendViaGmail(emailContent: EmailContent, account: EmailAccount): Promise<boolean> {
    try {
      const oauth2Client = this.getGmailOAuth2Client();
      oauth2Client.setCredentials({
        access_token: account.accessToken,
        refresh_token: account.refreshToken,
      });

      const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
      
      const rawMessage = this.createRawMessage(emailContent, account.email);
      
      await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: rawMessage,
        },
      });
      
      return true;
    } catch (error) {
      console.error('Gmail send error:', error);
      return false;
    }
  }

  async sendViaOutlook(emailContent: EmailContent, account: EmailAccount): Promise<boolean> {
    try {
      const emailPayload: any = {
        message: {
          subject: emailContent.subject,
          body: {
            contentType: 'HTML',
            content: emailContent.body, // Don't add extra <br> tags since body already has HTML
          },
          toRecipients: [
            {
              emailAddress: {
                address: emailContent.to,
              },
            },
          ],
        },
      };

      // Add attachments if present
      if (emailContent.attachments && emailContent.attachments.length > 0) {
        emailPayload.message.attachments = emailContent.attachments.map(attachment => ({
          '@odata.type': '#microsoft.graph.fileAttachment',
          name: attachment.filename,
          contentType: 'application/pdf',
          contentBytes: attachment.content // Base64 content
        }));
      }

      const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${account.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(emailPayload),
      });

      return response.ok;
    } catch (error) {
      console.error('Outlook send error:', error);
      return false;
    }
  }

  // Create mailto URL as fallback
  generateMailtoUrl(emailContent: EmailContent): string {
    // For mailto, we need to handle links differently since HTML isn't supported
    let plainTextBody = emailContent.body
      .replace(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g, '$2: $1') // Convert links to "Text: URL"
      .replace(/<i>([^<]*)<\/i>/g, '$1') // Remove italic tags
      .replace(/<[^>]*>/g, '') // Strip remaining HTML tags
      .replace(/\n\s*\n/g, '\n\n') // Clean up multiple newlines
      .trim();

    // Don't add attachment note in email body for mailto - this will be handled by frontend notification

    // Use manual encoding to control how spaces and special characters are handled
    const encodedTo = encodeURIComponent(emailContent.to);
    const encodedSubject = encodeURIComponent(emailContent.subject);
    const encodedBody = encodeURIComponent(plainTextBody);
    
    return `mailto:?to=${encodedTo}&subject=${encodedSubject}&body=${encodedBody}`;
  }

  // Main send method
  async sendEmail(emailContent: EmailContent): Promise<{ success: boolean; method: string; url?: string }> {
    const activeAccount = await storage.getActiveEmailAccount();
    
    if (activeAccount) {
      let success = false;
      
      if (activeAccount.provider === 'gmail') {
        success = await this.sendViaGmail(emailContent, activeAccount);
      } else if (activeAccount.provider === 'outlook') {
        success = await this.sendViaOutlook(emailContent, activeAccount);
      }
      
      if (success) {
        return { success: true, method: activeAccount.provider };
      }
    }
    
    // Fallback to mailto
    const mailtoUrl = this.generateMailtoUrl(emailContent);
    return { success: true, method: 'mailto', url: mailtoUrl };
  }

  private createRawMessage(emailContent: EmailContent, fromEmail: string): string {
    const boundary = 'boundary_' + Math.random().toString(36).substring(2);
    let message = [
      `From: ${fromEmail}`,
      `To: ${emailContent.to}`,
      `Subject: ${emailContent.subject}`,
      'MIME-Version: 1.0'
    ];

    // Handle attachments if present
    if (emailContent.attachments && emailContent.attachments.length > 0) {
      message.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
      message.push('');
      
      // Email body part
      message.push(`--${boundary}`);
      message.push('Content-Type: text/html; charset=utf-8');
      message.push('');
      message.push(emailContent.body); // Don't add extra <br> tags since body already has HTML
      message.push('');
      
      // Attachment parts
      emailContent.attachments.forEach(attachment => {
        message.push(`--${boundary}`);
        message.push(`Content-Type: application/pdf; name="${attachment.filename}"`);
        message.push(`Content-Disposition: attachment; filename="${attachment.filename}"`);
        message.push('Content-Transfer-Encoding: base64');
        message.push('');
        message.push(attachment.content || ''); // Base64 content
        message.push('');
      });
      
      message.push(`--${boundary}--`);
    } else {
      message.push('Content-Type: text/html; charset=utf-8');
      message.push('');
      message.push(emailContent.body); // Don't add extra <br> tags since body already has HTML
    }
    
    return Buffer.from(message.join('\r\n')).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  }
}

export const emailService = new EmailService();