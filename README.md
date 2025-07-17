# Let's Connect - Business Card Scanner

A modern, mobile-friendly business card scanner web application that transforms contact management through intelligent OCR technology and personalized email communication.

## ✨ Key Features

### 📸 Smart Card Scanning
- **Camera Integration**: Capture business cards directly through your device camera
- **Dual OCR Processing**: Primary Tesseract.js OCR with Google Cloud Vision API fallback for maximum accuracy
- **Intelligent Field Extraction**: Automatically detects names, titles, companies, emails, phones, and addresses
- **Mobile-Optimized**: Vertical camera frame designed specifically for business card scanning

### 👥 Contact Management
- **Comprehensive Storage**: Store unlimited contacts with full contact details
- **Instant Search**: Quick search across all contact fields
- **Inline Editing**: Edit contact information directly with intuitive save/cancel workflow
- **Contact Verification**: Manual verification system to ensure data accuracy

### 📧 Personalized Email System
- **OAuth Integration**: Connect Gmail and Outlook accounts for direct email sending
- **AI-Powered Quotes**: Each email includes personalized inspirational quotes
- **Professional Templates**: Beautifully formatted HTML emails with your business information
- **Lead Magnet Integration**: Attach files and include resource URLs in follow-up emails
- **Offline Support**: Queue emails when offline with automatic sync when connected

### 📱 Mobile-First Design
- **Responsive Interface**: Optimized for mobile devices with touch-friendly controls
- **Bottom Navigation**: Easy thumb navigation for one-handed use
- **Clean UI**: Modern design with proper contrast and accessibility
- **Offline Capabilities**: Works without internet connection with background sync

### 🔧 Advanced Features
- **CSV Export**: Export individual contacts or bulk export all contacts for CRM integration
- **QR Code Generation**: Generate QR codes for easy contact sharing
- **File Upload Support**: Upload business card images when camera isn't available
- **Trial & Pro System**: 5 free scans and 1 export, with Pro upgrade options

## 🚀 Quick Start

### Demo the App
1. **Scan a Business Card**: 
   - Tap the gold camera button in the bottom navigation
   - Position a business card in the vertical frame
   - Tap the gold capture button
   - Watch as contact information is automatically extracted

2. **Manage Contacts**:
   - View all scanned contacts in the Contacts page
   - Search for specific contacts using the search bar
   - Edit contact details by tapping "Edit" on any contact
   - Export contacts as CSV files for your CRM

3. **Send Personalized Emails**:
   - Connect your Gmail or Outlook account in Settings
   - Add your business information and lead magnet
   - Send follow-up emails with inspirational quotes from any contact

## 🛠 Technology Stack

### Frontend
- **React** with TypeScript for robust component development
- **Tailwind CSS** for responsive, mobile-first styling
- **Radix UI** components for accessible interface elements
- **TanStack Query** for efficient server state management
- **Wouter** for lightweight client-side routing

### Backend
- **Express.js** with TypeScript for API development
- **PostgreSQL** with Drizzle ORM for type-safe database operations
- **OAuth2** integration for Gmail and Outlook email sending
- **Google Cloud Vision API** for enhanced OCR accuracy
- **Multer** for secure file upload handling

### Key Integrations
- **Tesseract.js**: Client-side OCR processing
- **Google Cloud Vision**: Advanced OCR fallback system
- **Gmail API**: Direct email sending from user accounts
- **Microsoft Graph API**: Outlook email integration
- **Neon Database**: Serverless PostgreSQL hosting

## 📋 Core Workflows

### 1. Business Card Scanning
```
Camera Capture → OCR Processing → Field Extraction → Contact Creation → Verification
```

### 2. Email Follow-up
```
Contact Selection → OAuth Authentication → Template Generation → AI Quote Addition → Email Sending
```

### 3. Contact Management
```
Search/Browse → Edit Details → Export Data → Share via QR
```

## 🎯 Target Use Cases

- **Sales Professionals**: Quickly capture and follow up with prospects
- **Networking Events**: Digitize business cards instantly
- **Small Business Owners**: Build and maintain customer databases
- **Real Estate Agents**: Manage client contacts efficiently
- **Consultants**: Organize professional connections

## 🔐 Privacy & Security

- **Local Processing**: OCR happens on-device when possible
- **OAuth Security**: Users send emails from their own verified accounts
- **Data Encryption**: All sensitive data encrypted in transit and at rest
- **No Third-Party Dependencies**: Direct API connections without intermediary services

## 📊 Performance Features

- **Intelligent Fallback**: Automatic switch to Google Vision when Tesseract confidence < 85%
- **Offline Queue**: Emails queued locally and sent when connection restored
- **Optimized Images**: Automatic image compression for faster processing
- **Progressive Loading**: Skeleton states and loading indicators throughout

## 🎨 Design Philosophy

- **Mobile-First**: Every feature designed for mobile use
- **One-Handed Operation**: All controls accessible with thumb navigation
- **Visual Hierarchy**: Clear contrast and typography for readability
- **Brand Consistency**: Teal, gold, and cream color scheme throughout
- **Accessibility**: Proper ARIA labels and keyboard navigation

## 🔄 Recent Updates

- Enhanced text visibility across all pages with proper contrast ratios
- Streamlined homepage with focus on core value proposition
- Improved camera interface with gold theming and vertical orientation
- Added comprehensive offline support with background sync
- Implemented dual OCR system for maximum accuracy
- Enhanced email system with OAuth integration and AI quotes

## 🎬 Demo Script

1. **Homepage Tour**: "This is Let's Connect - scan business cards and send personalized follow-ups"
2. **Camera Demo**: "Watch how the vertical frame is perfect for business cards"
3. **OCR Magic**: "See how it automatically extracts all the contact information"
4. **Contact Management**: "Search, edit, and organize all your contacts"
5. **Email Feature**: "Send professional follow-ups with inspirational quotes"
6. **Offline Mode**: "Works even without internet - emails queue automatically"

## 🏆 Competitive Advantages

- **Personalized Emails**: Unique AI-generated inspirational quotes in every email
- **Dual OCR System**: Higher accuracy than single-method competitors
- **True Offline Support**: Full functionality without internet connection
- **Direct Email Integration**: No sender verification or delivery issues
- **Mobile-Optimized UX**: Purpose-built for mobile business card scanning

---

Built with ❤️ for modern professionals who value efficient networking and relationship building.