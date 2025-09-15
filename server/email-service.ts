import { google } from 'googleapis';
import { storage } from './storage';
import { db } from './db';
import { emailAccounts } from '@shared/schema';
import { eq } from 'drizzle-orm';
import type { EmailAccount } from '@shared/schema';

interface EmailContent {
  subject: string;
  body: string;
  plainTextBody?: string;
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
    
    // Debug: Log the redirect URI being used
    const baseUrl = process.env.REPLIT_DOMAINS 
      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` 
      : process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
    const redirectUri = `${baseUrl}/auth/google/callback`;
    console.log('🔍 Gmail OAuth - Redirect URI being used:', redirectUri);
    
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: [
        'https://www.googleapis.com/auth/gmail.send',
        'https://www.googleapis.com/auth/userinfo.email'
      ],
    });
    
    console.log('🔍 Gmail OAuth - Generated auth URL:', authUrl);
    return authUrl;
  }



  // Handle OAuth callbacks
  async handleGoogleCallback(code: string, userId: number): Promise<EmailAccount> {
    console.log('Processing Google OAuth callback with code:', code.substring(0, 20) + '...');
    const oauth2Client = this.getGmailOAuth2Client();
    
    // Debug the exact parameters being sent
    const baseUrl = process.env.REPLIT_DOMAINS 
      ? `https://${process.env.REPLIT_DOMAINS.split(',')[0]}` 
      : process.env.REPLIT_DEV_DOMAIN 
        ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
        : 'http://localhost:5000';
    const actualRedirectUri = `${baseUrl}/auth/google/callback`;
    console.log('Token exchange parameters:', {
      client_id: process.env.GOOGLE_CLIENT_ID,
      redirect_uri: actualRedirectUri,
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
        userId,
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
        error: error instanceof Error ? error.message : String(error),
        code: code.substring(0, 20) + '...',
        timestamp: new Date().toISOString()
      });
      throw error;
    }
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
      
      const result = await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: rawMessage,
        },
      });
      
      return result.data.id ? true : false;
    } catch (error) {
      console.error('Gmail send error:', error);
      return false;
    }
  }



  // Create mailto URL as fallback
  generateMailtoUrl(emailContent: EmailContent): string {
    // Use provided plain text body, or fall back to stripping HTML from body
    let plainTextBody = emailContent.plainTextBody || emailContent.body
      .replace(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g, '$2: $1') // Convert links to "Text: URL"
      .replace(/<i>([^<]*)<\/i>/g, '$1') // Remove italic tags
      .replace(/<[^>]*>/g, '') // Strip remaining HTML tags
      .replace(/\n\s*\n/g, '\n\n') // Clean up multiple newlines
      .trim();

    // Use manual encoding to control how spaces and special characters are handled
    const encodedTo = encodeURIComponent(emailContent.to);
    const encodedSubject = encodeURIComponent(emailContent.subject);
    const encodedBody = encodeURIComponent(plainTextBody);
    
    return `mailto:${encodedTo}?subject=${encodedSubject}&body=${encodedBody}`;
  }

  // Main send method
  async sendEmail(emailContent: EmailContent, userId: number): Promise<{ success: boolean; method: string; url?: string }> {
    const activeAccount = await storage.getActiveEmailAccount(userId);
    
    if (activeAccount && activeAccount.provider === 'gmail') {
      const success = await this.sendViaGmail(emailContent, activeAccount);
      
      if (success) {
        return { success: true, method: 'gmail' };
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
        
        // Determine content type based on filename
        const filename = attachment.filename || 'attachment';
        let contentType = 'application/octet-stream';
        if (filename.match(/\.(jpg|jpeg)$/i)) {
          contentType = 'image/jpeg';
        } else if (filename.match(/\.png$/i)) {
          contentType = 'image/png';
        } else if (filename.match(/\.gif$/i)) {
          contentType = 'image/gif';
        } else if (filename.match(/\.pdf$/i)) {
          contentType = 'application/pdf';
        }
        
        message.push(`Content-Type: ${contentType}; name="${filename}"`);
        message.push(`Content-Disposition: attachment; filename="${filename}"`);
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

  // Send support email using connected Gmail account
  async sendSupportEmail(params: {
    to: string;
    subject: string;
    content: string;
    attachmentPath?: string;
  }): Promise<void> {
    try {
      // Always log the support request first
      console.log('=== SUPPORT REQUEST ===');
      console.log(`To: ${params.to}`);
      console.log(`Subject: ${params.subject}`);
      console.log(`Content: \n${params.content}`);
      if (params.attachmentPath) {
        console.log(`Attachment: ${params.attachmentPath}`);
      }
      console.log('========================');

      // Try to send via dedicated support Gmail account first, then fallback to any connected account
      const allAccounts = await this.findConnectedGmailAccounts();
      
      if (allAccounts && allAccounts.length > 0) {
        const supportAccount = allAccounts[0];
        
        if (supportAccount.email === 'ri@realatable.io') {
          console.log(`✓ Using business support Gmail account: ${supportAccount.email}`);
        } else {
          console.log(`⚠ Using fallback Gmail account for support: ${supportAccount.email} (business ri@realatable.io not connected)`);
        }
        
        // Prepare attachments if screenshot provided
        let attachments;
        if (params.attachmentPath) {
          try {
            const fs = await import('fs');
            const fileBuffer = fs.readFileSync(params.attachmentPath);
            const base64Content = fileBuffer.toString('base64');
            
            attachments = [{
              filename: params.attachmentPath.split('/').pop() || 'screenshot.jpg',
              content: base64Content,
              path: params.attachmentPath
            }];
          } catch (error) {
            console.error('Error reading attachment file:', error);
          }
        }

        // Send email via Gmail
        const emailContent: EmailContent = {
          to: params.to,
          subject: params.subject,
          body: `<pre style="font-family: monospace; white-space: pre-wrap;">${params.content}</pre>`,
          attachments
        };

        const success = await this.sendViaGmail(emailContent, supportAccount);
        
        if (success) {
          console.log(`✓ Support email sent successfully to ${params.to} via Gmail (${supportAccount.email})`);
        } else {
          console.log(`✗ Failed to send support email via Gmail (${supportAccount.email})`);
        }
      } else {
        console.log('⚠ No Gmail accounts available for support email delivery');
        console.log('💡 To enable support ticket delivery:');
        console.log('   1. Connect ri@realatable.io Gmail account (recommended)');
        console.log('   2. OR connect any Gmail account as fallback');
        console.log('   3. Go to Settings → Email Integration to connect Gmail');
      }
      
    } catch (error) {
      console.error('Support email error:', error);
    }
  }

  // Helper method to find connected Gmail accounts, prioritizing dedicated support account
  private async findConnectedGmailAccounts(): Promise<EmailAccount[]> {
    try {
      // Get all active email accounts from database
      const result = await db.select().from(emailAccounts).where(
        eq(emailAccounts.isActive, true)
      );
      
      // Prioritize business support account first
      const supportAccount = result.find(account => 
        account.email === 'ri@realatable.io'
      );
      
      if (supportAccount) {
        // Return support account first, then others
        return [supportAccount, ...result.filter(account => 
          account.email !== 'ri@realatable.io'
        )];
      }
      
      // No dedicated support account found, return all accounts
      return result;
    } catch (error) {
      console.error('Error finding Gmail accounts:', error);
      return [];
    }
  }

}

export const emailService = new EmailService();