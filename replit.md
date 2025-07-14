# Let's Connect - Business Card Scanner Web App

## Overview

This is a full-stack mobile-friendly business card scanner web application built with React (frontend) and Express.js (backend). The app uses OCR technology to extract contact information from business card images captured via camera or file upload, stores the data in a PostgreSQL database, and provides features for contact management, email integration, and business card generation.

## User Preferences

Preferred communication style: Simple, everyday language.

## Recent Changes (July 14, 2025)

✓ Fixed home page redirect - eliminates redundant scan buttons
✓ Aligned camera overlay text "Align business card within frame"
✓ Added labels for Upload and Gallery buttons in camera interface
✓ Fixed CSS import order issue with Tailwind and Google Fonts
✓ Resolved TypeScript null safety issues in database operations
✓ Implemented proper freemium model with trial system
✓ Fixed email button inconsistency - now only shows for contacts with email
✓ Enhanced QR code functionality with modal dialog and contact preview
✓ Fixed vCard export functionality for Pro users
✓ Improved OCR field extraction with intelligent parsing for names, titles, and companies
✓ Enhanced email detection with multiple regex patterns for OCR variations
✓ Added automatic Notes field population for additional business card information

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
- **File Processing**: Browser-based OCR using Tesseract.js with Google Cloud Vision API fallback
- **Email Integration**: SendGrid for email functionality

### Key Components

#### Camera & OCR System
- Real-time camera interface with environment camera preference
- Client-side OCR processing using Tesseract.js
- Automatic contact field extraction from raw OCR text
- Flash/torch control for better image capture
- File upload fallback for devices without camera access

#### Contact Management
- Full CRUD operations for contacts
- Search functionality across contact fields
- Contact verification and confidence scoring
- vCard export functionality
- QR code generation for contact sharing

#### User Profile & Settings
- Personal profile management for email templates
- Integration settings for SendGrid and lead magnets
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
7. **Email Integration**: SendGrid used for follow-up emails with AI-generated quotes

## External Dependencies

### Core Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL connection
- **drizzle-orm**: Type-safe database ORM with PostgreSQL dialect
- **@tanstack/react-query**: Server state management
- **tesseract.js**: Client-side OCR processing
- **@sendgrid/mail**: Email service integration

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
- **External Services**: SendGrid API key and Google Cloud Vision API (optional)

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