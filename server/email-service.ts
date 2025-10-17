
interface EmailContent {
  subject: string;
  body: string;
  plainTextBody?: string;
  to: string;
  bcc?: string; // Support for BCC field (comma-separated emails)
  attachments?: Array<{
    filename: string;
    content: string;
    path?: string;
  }>;
}

export class EmailService {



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
    
    // Build mailto URL with optional BCC
    let mailtoUrl = `mailto:${encodedTo}?subject=${encodedSubject}&body=${encodedBody}`;
    
    // Add BCC field if provided
    if (emailContent.bcc) {
      const encodedBcc = encodeURIComponent(emailContent.bcc);
      mailtoUrl += `&bcc=${encodedBcc}`;
    }
    
    return mailtoUrl;
  }

  // Main send method (mailto only)
  async sendEmail(emailContent: EmailContent): Promise<{ success: boolean; method: string; url?: string }> {
    // Generate mailto URL
    const mailtoUrl = this.generateMailtoUrl(emailContent);
    return { success: true, method: 'mailto', url: mailtoUrl };
  }


  // Send support email (logs to console only)
  async sendSupportEmail(params: {
    to: string;
    subject: string;
    content: string;
    attachmentPath?: string;
  }): Promise<void> {
    // Log the support request (no email sending capability without Gmail integration)
    console.log('=== SUPPORT REQUEST ===');
    console.log(`To: ${params.to}`);
    console.log(`Subject: ${params.subject}`);
    console.log(`Content: \n${params.content}`);
    if (params.attachmentPath) {
      console.log(`Attachment: ${params.attachmentPath}`);
    }
    console.log('========================');
  }

}

export const emailService = new EmailService();