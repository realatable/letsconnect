# Let's Connect - Business Card Scanner Web App

## Overview

This is a full-stack mobile-friendly business card scanner web application built with React (frontend) and Express.js (backend). The app uses OCR technology to extract contact information from business card images captured via camera or file upload, stores the data in a PostgreSQL database, and provides features for contact management, email integration, and business card generation.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (July 16, 2025)

### UI Text Visibility Improvements
✓ Fixed text visibility issues across the entire application
✓ Updated contact detail page - all field labels now use gray-600/gray-900 for proper contrast
✓ Fixed "Scan Information" section text visibility with gray-900 heading and gray-700 content
✓ Updated status badges to use orange/green color scheme with proper contrast
✓ Enhanced contact card component with improved text contrast (gray-900 for names, gray-700 for details)
✓ Replaced all problematic secondary-foreground text colors with standard gray scales
✓ Fixed Settings page text visibility - headings, labels, and descriptions now use proper gray colors
✓ Updated My Card page text visibility for QR section and analytics
✓ Enhanced Home page feature descriptions with gray-600 text
✓ All text elements now clearly visible against white/light backgrounds
✓ Comprehensive text visibility audit and fixes completed across all pages
✓ Removed OCR & AI Vision admin-only section from user Settings page

### Homepage Improvements
✓ Removed "OSWALD" brand text from homepage for cleaner design
✓ Removed confusing "Scans Available" box that users didn't understand
✓ Removed redundant "Contacts" quick access button to simplify interface
✓ Added consistent header bar with Settings button in upper right corner (matching Contacts page)
✓ Simplified hero section to focus on core tagline "Scan. Save. Connect."
✓ Updated feature cards to emphasize personalized email system with inspirational quotes
✓ Maintained essential feature cards while removing clutter
✓ Added "Home" button to bottom navigation for easy access to homepage from any page
✓ Made "Let's Connect" header title clickable to navigate back to homepage

### Camera Interface Improvements  
✓ Fixed camera frame orientation - changed from horizontal to vertical (portrait)
✓ Centered the instruction text message properly
✓ Changed frame dimensions from 288x176px to 256x320px for better business card positioning
✓ Updated layout to use flex column for better alignment
✓ Fixed scan button positioning in bottom navigation for better alignment
✓ Changed camera background from black to match homepage background
✓ Added section separation between viewfinder and controls area (matching native camera design)
✓ Changed camera icon background to gold color in bottom navigation for prominence
✓ Updated camera initialization icon to use gold color for consistency
✓ Enhanced capture button styling with white borders and icons for better visibility
✓ Camera interface now features consistent gold theming throughout
✓ Added prominent horizontal line to homepage header for better visual separation
✓ Created separate TECHNICAL.md for technical documentation
✓ Created separate DEMO.md for demo and presentation purposes
✓ Comprehensive email system architecture documented in technical docs

### QR Code Scanning Implementation (July 17, 2025)
✓ Implemented dual-detection camera system with QR code and OCR capabilities
✓ Added qr-scanner library for lightweight, accurate QR code detection
✓ Created comprehensive QR data parser supporting vCard, JSON, and text formats
✓ Enhanced camera interface with automatic QR detection and visual feedback
✓ Integrated QR scanning with contact creation workflow
✓ Removed Google Cloud Vision API complexity for simplified architecture
✓ Updated Settings page to reflect QR + Tesseract system
✓ QR codes provide instant, 100% accurate contact extraction
✓ Added intelligent webpage fetching for URL-based QR codes
✓ System now extracts full contact details from QR code landing pages
✓ Supports both embedded vCard QR codes and URL-redirect business cards

### OCR System Simplification (July 29, 2025)
✓ Removed Google Cloud Vision API completely - simplified to Tesseract.js only
✓ Uninstalled @google-cloud/vision package and removed all related code
✓ Updated OCR processing to use single Tesseract.js method for all text extraction
✓ Removed vision-service.ts and all Google Cloud integration
✓ Simplified frontend OCR status to show Tesseract-only system

### Contact Editing System Enhancement
✓ Implemented comprehensive inline editing functionality for all contact fields
✓ Added intuitive Save/Cancel buttons positioned after all contact fields
✓ Enhanced verification workflow - editing automatically marks contacts as verified
✓ Improved user experience with appropriate input types and placeholder text
✓ Actions section (Email, Export, QR) hidden during edit mode for cleaner interface

### Business Card OCR Enhancement (July 18, 2025)
✓ Fixed dual QR/OCR processing - non-contact QR codes no longer block text extraction
✓ Enhanced contact field parsing to properly separate name, title, company, and address
✓ Improved handling of business cards with meeting links or promotional QR codes
✓ Added intelligent text preprocessing for better field recognition
✓ Enhanced company name extraction with specific business patterns
✓ Added street address detection for proper address field population
✓ Implemented title field cleanup to prevent multiple data fields from being packed together

### Email System Fixes (July 18, 2025)
✓ Fixed mailto functionality - now properly opens default email client with pre-filled messages
✓ Enhanced email template formatting with clean plain text version for mailto links
✓ Corrected mailto URL format to properly populate recipient "To" field
✓ Added dual email template generation (HTML for OAuth, plain text for mailto)
✓ Improved address extraction patterns specifically targeting "26 Mercer Street" format
✓ Enhanced debugging for OCR address extraction from continuous text lines

### Outlook Integration Removal (July 22, 2025)
✓ Removed all Microsoft/Outlook OAuth integration from the application
✓ Simplified email system to Gmail OAuth and mailto fallback only
✓ Removed @azure/msal-node and passport-microsoft dependencies
✓ Updated Settings page to show only Gmail connection option
✓ Streamlined authentication flow for single OAuth provider
✓ Cleaned up server routes and email service methods

### Profile Image Upload System (July 22, 2025)
✓ Added profileImage fields to database schema for both users and contacts
✓ Created comprehensive ProfileAvatar component with image upload functionality
✓ Implemented image upload endpoints with proper validation (JPEG, PNG, GIF, WebP)
✓ Added static file serving for uploaded images from /uploads directory
✓ Enhanced My Card page with editable profile image upload
✓ Updated Contact Detail page with profile image upload capability
✓ Improved contact cards in contacts list to display profile images
✓ Centered avatar positioning in profile cards for better visual design
✓ Added proper accessibility with DialogDescription for upload dialogs
✓ Profile images now replace initial letter circles throughout the app

### Help Page Implementation (July 22, 2025)
✓ Created comprehensive Help page with support request form
✓ Added Help navigation item to bottom navigation bar
✓ Implemented category dropdown with Technical Issue, Billing, Feature Request, and General Feedback options
✓ Added description textarea for detailed issue reporting
✓ Included screenshot upload functionality with file validation
✓ Created floating help button for easy access
✓ Added FAQ section placeholder for future expansion
✓ Help page positioned after My Card in navigation flow as requested
✓ Added optional email field for user replies above Submit button
✓ Implemented backend support ticket submission to support@realatable.io
✓ Fixed attachment handling in email service for proper image attachments
✓ Support tickets now include all form data and properly attach screenshots
✓ Created comprehensive FAQ section with 6 categories and 12 frequently asked questions
✓ Added search functionality to filter FAQs by keywords
✓ Implemented collapsible sections and expandable question/answer pairs
✓ Added action buttons for each FAQ that link to relevant app sections
✓ Dual-interface design with toggle between FAQ view and support request form

### Email Template Preview Fix (July 23, 2025)
✓ Fixed missing inspirational quote value in Email Template Preview
✓ Replaced placeholder text with actual sample quote for better user preview
✓ Email template now shows complete preview including inspirational quote content
✓ Fixed FAQ answers to correctly state that email messages and inspirational quotes are pre-defined and not customizable

### Email Template Restructure (July 28, 2025)
✓ Updated email body message to focus on "continue learning and supporting each other"
✓ Added "I have attached additional information" line for professional touch
✓ Added "Looking forward to staying in touch!" closing line
✓ Moved inspirational quote below signature for better flow
✓ Removed "Inspirational Quote:" label for cleaner presentation
✓ Made quote bold/italic in HTML emails (Gmail OAuth) and asterisk-emphasized in plain text (mailto)
✓ Ensured Gmail and mailto templates have identical content structure
✓ Updated Settings preview to match new email template format
✓ Removed "P.S. I've attached a helpful resource for you!" message for cleaner email flow
✓ Added "In case you needed to hear this today:" introduction line in bold before quotes
✓ Fixed quote formatting to be italic only (not bold) for proper emphasis
✓ Removed extra spacing between introduction line and inspirational quote
✓ Moved Settings note below Email Template Preview for better layout
✓ Gmail template confirmed working perfectly with correct formatting

### SendGrid API Removal (July 29, 2025)
✓ Completely removed SendGrid API integration from the application
✓ Uninstalled @sendgrid/mail package dependency
✓ Updated sendEmail function to remove all SendGrid references
✓ Email system now uses OAuth (Gmail) and mailto fallback exclusively
✓ Cleaned up server routes to eliminate SendGrid dependencies

### Pricing Updates (July 31, 2025)
✓ **Updated Credit Pack Pricing**: Micro $4.99, Growth $17.99, Power $59.99 (1000 scans), Enterprise $129.99 (3250 scans)
✓ **Auto-Reload Pricing Adjusted**: Micro $4.49, Growth $16.19, Power $53.99 with 10% discount maintained
✓ **Server-Side Pricing Updated**: Updated all pack settings in routes.ts and auto-reload status endpoint
✓ **TypeScript Interface Added**: Created AutoReloadStatus interface to fix type safety issues
✓ **Documentation Updated**: All pricing references in replit.md reflect new pricing structure
✓ **Help Page Updated**: FAQ section now shows correct pricing and auto-reload savings information
✓ **Payment Method Setup Interface**: Added prominent payment method setup card for users without payment methods
✓ **Enhanced User Guidance**: Clear benefits explanation and dual action buttons for payment setup vs manual purchases

### OpenAI API Integration (July 29, 2025)
✓ Integrated OpenAI API for AI-generated inspirational quotes (core feature implemented)
✓ Added openai package dependency for GPT-4o model integration
✓ Enhanced generateAIQuote() function with real AI quote generation
✓ Implemented fallback system - uses static quotes if OpenAI API fails
✓ Added professional prompt engineering for business-appropriate motivational quotes
✓ Configured 15-25 word quotes optimized for email networking context
✓ Enhanced AI prompt with philosophical inspiration from 'The Alchemist' and 'Into the Magic Shop'
✓ Ensured quotes are entirely original and don't paraphrase specific book content
✓ Added proper error handling and logging for OpenAI API calls

### UI Simplification Updates (July 29, 2025)
✓ Removed unnecessary App Settings toggles (Auto-save and High-quality OCR)
✓ Simplified Settings page interface by removing confusing options
✓ Auto-save is now always enabled - contacts are saved immediately after scanning
✓ High-quality OCR is now always enabled - uses best available processing
✓ Removed "Download PDF Card" button from My Card page (feature not implemented)
✓ Removed Analytics section from My Card page (no tracking mechanism implemented)
✓ Cleaner user experience with fewer unnecessary configuration options

### New Pricing Model Implementation (July 29, 2025)
✓ Created comprehensive Billing page with pay-as-you-go credit packs
✓ Implemented 5 credit pack tiers: Micro ($4.99/30 scans), Growth ($17.99/250 scans), Power ($59.99/1000 scans), Enterprise ($129.99/3250 scans), Custom (10k+ scans)
✓ Added auto-reload feature for convenience (optional, not a subscription)
✓ Updated Settings page Account section to show credit balance instead of Pro subscription
✓ Updated My Card page to promote credit packs instead of Pro subscription
✓ Removed old subscription-based pricing model in favor of flexible pay-per-use system
✓ Added route /billing for credit pack management and purchases

### Credit Restriction & Auto-Reload System (July 30, 2025)
✓ Implemented comprehensive credit gating - scanning disabled when credits = 0
✓ Added low credit warning system (1-3 credits) with orange banners and promotional messaging
✓ Created floating action button that changes to credit card icon when no credits remain
✓ Email functionality disabled at 0 credits with "Buy Credit Packs to Email" prompts
✓ Contact viewing and CSV export still available at 0 credits (core data access preserved)
✓ **Auto-Reload Feature**: Users can set automatic credit purchases when reaching 5 credits or fewer
✓ Auto-reload supports Micro/Growth/Power pack selection with smart default recommendations
✓ Promotional credit pack cards prominently feature Growth Pack ($17.99/250 scans) as recommended option
✓ Auto-reload prevents scanning interruptions for frequent users with configurable threshold
✓ **10% Auto-Reload Discount**: Auto-reload purchases receive 10% discount to encourage adoption
✓ Payment method validation - only users with billing info can enable auto-reload
✓ Clear savings display showing auto-reload vs manual purchase pricing comparison
✓ Auto-reload pricing: Micro $4.49 (save $0.50), Growth $16.19 (save $1.80), Power $53.99 (save $6.00)
✓ **FAQ System Updated**: "Billing & Credits" section reflects new credit model with auto-reload promotion
✓ **Complete Credit System**: Balance tracking, cache invalidation, and proper credit counting fully implemented

### Zero-Credit User Experience (July 31, 2025)
✓ **Contact Editing Disabled**: Edit button shows lock icon with "No Credits Remaining" error message
✓ **Settings Page Locked**: All form inputs, file uploads, Gmail connection, and save button disabled with orange warning banner
✓ **QR Code Hidden**: My Card page shows locked placeholder with "Purchase credit packs to enable QR code sharing" message
✓ **Preserved Core Access**: Zero-credit users can still view contacts, download CSV exports, read Help content, and access Billing page
✓ **Comprehensive Restrictions**: Business card scanning, contact editing, profile modifications, QR generation, and email sending all gated behind credit requirements
✓ **User-Friendly Design**: All restrictions include clear messaging and prominent credit purchase prompts

### Meeting Location Feature Implementation (July 31, 2025)
✓ **Database Schema**: Added meetingLocation field to contacts table with proper TypeScript types
✓ **MeetingLocationDialog Component**: Created dialog with preset buttons (Conference, Coffee Meeting, Networking Event, Online, Other) plus custom text input
✓ **Camera Workflow Integration**: Meeting location dialog appears after successful business card scans before saving contact
✓ **Dynamic Email Templates**: Subject line and opening message personalized with meeting location context
✓ **Settings Preview Updated**: Email template preview shows {{location}} placeholders with original customization note
✓ **Contact Detail Display**: Meeting location field added to contact detail page with Calendar icon and editing capability
✓ **Fallback Handling**: Generic messaging when no meeting location specified for seamless user experience
✓ **Email Template Updates**: Changed opening line from "Great meeting you at" to "It was a pleasure connecting with you at"
✓ **Toast Auto-Dismiss**: Implemented automatic 3-second dismissal for all toast notifications
✓ **OpenAI Quote Diversity**: Enhanced AI prompt for more diverse inspirational quotes across 10 different themes

### OCR Architecture Finalized (July 29, 2025)
✓ **Tesseract.js Only**: Removed Google Cloud Vision API completely
✓ Simplified OCR system using client-side Tesseract.js processing
✓ All business card text extraction handled by browser-based OCR
✓ No external API dependencies for OCR functionality

## Recent Changes (July 16, 2025)

### Export System Enhancement
✓ Replaced vCard export with CSV format for better CRM integration
✓ Added bulk export functionality for all contacts as single CSV file
✓ Implemented individual contact CSV export from detail page
✓ Enhanced CSV export with proper data escaping and comprehensive field coverage
✓ Date-stamped filenames for better file organization

### Offline-First Email System
✓ Implemented offline-first email system with local queuing capabilities
✓ Added connectivity detection and automatic background sync when online
✓ Created offline banner with queue management and retry functionality
✓ Enhanced contact detail page with offline-aware email sending
✓ Added visual feedback for online/offline states with appropriate icons
✓ Implemented email queue persistence across browser sessions

### Database Connection & App Stability
✓ Fixed WebSocket connection issue in server/db.ts for Neon database
✓ Added proper neonConfig.webSocketConstructor setup for serverless environment
✓ App now runs successfully without connection failures
✓ Database schema migrations working properly

### Email System Improvements 
✓ Fixed OAuth redirect URLs to use production domains instead of development URLs
✓ Enhanced email formatting with proper HTML structure for OAuth emails
✓ Improved attachment handling for both Gmail and Outlook OAuth integration
✓ Added support for both lead magnet file AND URL attachments in emails
✓ Updated email template to match Settings preview format
✓ Fixed multipart MIME message construction for Gmail API
✓ Enhanced Microsoft Graph API email payload with proper attachment structure

### File Upload System Implementation
✓ Implemented complete file upload system using multer middleware
✓ Added secure file storage in uploads directory with unique filenames
✓ Created /api/profile/upload endpoint for handling file uploads
✓ Enhanced Settings page with real-time file upload functionality
✓ Added proper file validation and error handling (10MB limit, specific file types)
✓ Integrated uploaded files with email attachment system

### Email Formatting Enhancements
✓ Improved HTML email structure with proper <html><body> tags
✓ Enhanced email template with better formatting and styling
✓ Added proper email content type handling for Gmail and Outlook APIs
✓ Fixed duplicate <br> tag processing that was breaking HTML structure
✓ Ensured both file attachments and URL resources are delivered in emails
✓ Email system delivers all necessary information including attachments and URLs

### OAuth System Enhancements
✓ Replaced hardcoded development URLs with dynamic production URL detection
✓ Added REPLIT_DOMAINS environment variable support for deployed apps
✓ Improved OAuth callback handling for both Gmail and Outlook
✓ Enhanced error handling and debugging for OAuth flows

### Previous OAuth Implementation (July 15, 2025)
✓ Replaced SendGrid with OAuth-based email system
✓ Implemented Gmail and Outlook OAuth2 integration for direct email sending
✓ Added mailto fallback for users without connected email accounts
✓ Created email accounts management in Settings page
✓ Updated database schema with emailAccounts table for token storage
✓ Enhanced email service with proper token handling and refresh logic
✓ Improved contact detail page to handle both OAuth and mailto methods
✓ Added popup-based OAuth flow with automatic success detection
✓ Fixed email formatting issues with proper URL encoding and clean text display
✓ Completed professional email template with embedded LinkedIn/Resource URLs
✓ Verified PDF attachment functionality in mailto system
✓ Resolved attachment note confusion in mailto emails (only shows for OAuth accounts)
✓ Added clear Settings messaging about mailto file attachment limitations
✓ Fixed Lead Magnet URL display in email signatures (now shows regardless of file attachments)
✓ Added delete button for lead magnet files with visual feedback
✓ Unified save functionality to cover all settings with sticky bottom button
✓ Configured Google OAuth credentials and redirect URIs
✓ Added test users to Google Cloud Console for OAuth access
✓ Enhanced OAuth debugging with detailed error logging
✓ Verified Client ID and Secret configuration (correct format)

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript using Vite as the build tool
- **UI Library**: Radix UI components with shadcn/ui design system
- **Styling**: Tailwind CSS with custom theming and Oswald font
- **State Management**: TanStack Query for server state, React hooks for local state
- **Routing**: Wouter for lightweight client-side routing
- **Mobile-First Design**: Responsive layout optimized for mobile devices

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Database**: PostgreSQL with Drizzle ORM for type-safe database operations
- **Database Provider**: Neon serverless PostgreSQL
- **Session Management**: Express sessions with PostgreSQL store
- **File Processing**: Browser-based OCR using Tesseract.js exclusively
- **Email Integration**: OAuth-based system with Gmail/Outlook APIs and mailto fallback

### Key Components

#### Camera & OCR System
- Real-time camera interface with environment camera preference
- Client-side OCR processing using Tesseract.js exclusively
- Enhanced contact field extraction with intelligent text parsing
- Flash/torch control for better image capture
- File upload fallback for devices without camera access
- Real-time OCR method tracking and status monitoring

#### Contact Management
- Full CRUD operations for contacts
- Search functionality across contact fields
- Contact verification and confidence scoring
- vCard export functionality
- QR code generation for contact sharing

#### User Profile & Settings
- Personal profile management for email templates
- Integration settings for OAuth email accounts and lead magnets
- App preferences for OCR quality and auto-save

#### Subscription System
- Trial period management (5 free scans, 1 export)
- Pro subscription tracking
- Usage counting for scans and exports
- Feature gating based on subscription status

## Data Flow

1. **Image Capture**: User captures business card via camera or uploads file
2. **OCR Processing**: Tesseract.js processes image client-side
3. **Text Extraction**: Raw text sent to backend for field parsing
4. **Contact Creation**: Extracted data saved to PostgreSQL database
5. **Contact Management**: Users can view, edit, search, and organize contacts
6. **Export/Share**: Contacts can be exported as vCard or shared via QR codes
7. **Email Integration**: OAuth-based email system (Gmail API) with AI-generated quotes

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL connection
- **drizzle-orm**: Type-safe database ORM with PostgreSQL dialect
- **@tanstack/react-query**: Server state management
- **tesseract.js**: Client-side OCR processing
- **googleapis**: Gmail API integration for OAuth-based email sending
- **openai**: AI-generated inspirational quotes for email personalization

### UI Dependencies
- **@radix-ui/***: Accessible UI primitives
- **tailwindcss**: Utility-first CSS framework
- **lucide-react**: Icon library
- **wouter**: Lightweight routing

### Development Dependencies
- **vite**: Build tool and dev server
- **typescript**: Type safety
- **tsx**: TypeScript execution for server
- **esbuild**: Production bundling

## Deployment Strategy

### Build Process
1. **Frontend Build**: Vite builds React app to `dist/public`
2. **Backend Build**: esbuild bundles Express server to `dist/index.js`
3. **Database Migration**: Drizzle handles schema migrations

### Environment Configuration
- **Development**: Uses Vite dev server with Express API proxy
- **Production**: Serves static files from Express with API routes
- **Database**: Neon PostgreSQL with connection pooling
- **External Services**: Google OAuth credentials (SendGrid removed)

### Replit Deployment
- Zero-config deployment on Replit Core
- Environment variables managed through Replit secrets
- Automatic database provisioning through Neon integration
- Hot reloading in development with runtime error overlay

### Database Schema
The app uses a PostgreSQL database with the following main tables:
- `users`: User authentication (prepared for future auth implementation)
- `user_profiles`: Personal information for email templates and business cards
- `contacts`: Scanned business card data with OCR metadata
- `subscriptions`: Trial and Pro subscription management
- `email_templates`: Customizable email templates for follow-ups

The schema is managed through Drizzle ORM with type-safe operations and automatic migrations.

### Email System Architecture
The application now uses an OAuth-based email system instead of SendGrid:

**Primary Method - OAuth Integration:**
- Gmail API integration using Google OAuth2
- Microsoft Graph API integration using Azure OAuth2
- Secure token storage in PostgreSQL database
- Automatic token refresh handling
- Users send emails from their own accounts

**Secondary Method - Mailto Fallback:**
- Generates pre-composed mailto links when no OAuth account is connected
- Opens user's default email client with pre-filled content
- Maintains full functionality without requiring account connections

**Benefits:**
- No sender verification issues (users send from their own verified accounts)
- Better deliverability as emails come from established accounts
- No dependency on third-party email service quotas
- Seamless user experience with familiar email interfaces