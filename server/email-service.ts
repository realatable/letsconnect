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
    return new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      `${process.env.BASE_URL || 'http://localhost:5000'}/auth/google/callback`
    );
  }

  // Generate OAuth URLs
  async getGoogleAuthUrl(): Promise<string> {
    const oauth2Client = this.getGmailOAuth2Client();
    return oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/userinfo.email'
      ],
    });
  }

  async getMicrosoftAuthUrl(): Promise<string> {
    // Microsoft Graph OAuth URL
    const clientId = process.env.MICROSOFT_CLIENT_ID;
    const redirectUri = `${process.env.BASE_URL || 'http://localhost:5000'}/auth/microsoft/callback`;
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
    const oauth2Client = this.getGmailOAuth2Client();
    const { tokens } = await oauth2Client.getToken(code);
    
    oauth2Client.setCredentials(tokens);
    
    // Get user info
    const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
    const { data: userInfo } = await oauth2.userinfo.get();
    
    // Store in database
    const emailAccount = await storage.createEmailAccount({
      provider: 'gmail',
      email: userInfo.email!,
      accessToken: tokens.access_token!,
      refreshToken: tokens.refresh_token || null,
      tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    });
    
    return emailAccount;
  }

  async handleMicrosoftCallback(code: string): Promise<EmailAccount> {
    // Exchange code for tokens
    const tokenUrl = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
    const redirectUri = `${process.env.BASE_URL || 'http://localhost:5000'}/auth/microsoft/callback`;
    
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
      const emailPayload = {
        message: {
          subject: emailContent.subject,
          body: {
            contentType: 'HTML',
            content: emailContent.body.replace(/\n/g, '<br>'),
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

    // Add note about attachment if there are attachments (since mailto can't handle them)
    if (emailContent.attachments && emailContent.attachments.length > 0) {
      plainTextBody += '\n\nNote: Please manually attach the PDF resource file to this email before sending.';
    }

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
    const message = [
      `From: ${fromEmail}`,
      `To: ${emailContent.to}`,
      `Subject: ${emailContent.subject}`,
      'Content-Type: text/html; charset=utf-8',
      '',
      emailContent.body.replace(/\n/g, '<br>'),
    ].join('\r\n');
    
    return Buffer.from(message).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
  }
}

export const emailService = new EmailService();