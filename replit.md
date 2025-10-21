# Let's Connect - Business Card Scanner Web App

## Overview
Let's Connect is a full-stack, mobile-friendly web application designed to digitize and manage business card information. It leverages OCR technology for contact detail extraction, stores data in PostgreSQL, and facilitates contact management, AI-powered personalized email follow-ups, and business card generation. The app aims to enhance networking and post-meeting engagement through a streamlined, digital approach to contact management, operating on a flexible pay-as-you-go credit model.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX Decisions
- **Design System**: Radix UI components with shadcn/ui.
- **Styling**: Tailwind CSS with custom theming.
- **Responsiveness**: Mobile-first, responsive layout.
- **Branding**: Specific brand colors (#007F7F teal, #E6B933 gold, #F7F5F0 cream) used on the landing page.
- **Interaction**: Unsaved changes indicator (header turns orange), PWA install button.
- **Accessibility**: Accessible UI primitives from Radix UI.

### Technical Implementations
- **Frontend**: React with TypeScript (Vite), Wouter for routing, TanStack Query for server state.
- **Backend**: Express.js with TypeScript, PostgreSQL with Drizzle ORM (Neon serverless).
- **Session Management**: Express sessions with PostgreSQL store.
- **Object Storage**: Replit Object Storage with presigned URL uploads and ACL-based access control. Images stored in user-specific directories (`/uploads/{userId}/{objectId}`) with automatic ownership validation to prevent cross-user object takeover.
- **OCR**: Browser-based OCR using Tesseract.js, augmented by Google Cloud Vision as fallback.
- **AI**: OpenAI GPT-4o for AI-powered name detection and email content generation.
- **Email**: OAuth-based integration with Gmail API, with mailto fallback and offline queuing.
- **Image Processing**: Unified image normalization pipeline for consistent OCR quality across camera and upload. Includes ROI cropping, orientation correction, resizing, grayscale conversion, contrast enhancement, and sharpening.
- **Name Extraction**: Intelligent, multi-strategy approach for person name detection (AI-powered, specific patterns, and two-pass pattern matching with validation guards).
- **Authentication**: Replit's built-in authentication with email verification detection.

### Feature Specifications
- **Landing Page**: Marketing page with "Scan. Save. Connect." tagline, sign-in CTA, and feature cards (Smart Recognition, Secure Storage, Sync Anywhere).
- **Home Page Hero**: Intelligent hero section that displays user's QR code when profile exists (name, email, or phone), or "Scan. Save. Connect." tagline for new users. Includes loading skeleton to prevent UI flicker. Provides instant contact sharing for returning users.
- **Camera & OCR System**: Real-time camera interface for text and QR code extraction, flash control, file upload fallback.
- **Contact Management**: Full CRUD operations, search, inline editing, verification, confidence scoring, CSV export, QR code generation. Contacts automatically saved.
- **Offline-First Scanning**: Basic OCR offline with automatic data enhancement and sync upon reconnection.
- **User Profile & Settings**: Management of personal profiles, email templates, lead magnets. Profile photo upload/editor, simplified settings with auto-save.
- **Credit & Billing System**: Pay-as-you-go model with credit packs, optional auto-reload with discount, Stripe integration for global payments. Functionality is credit-gated.
- **Enterprise Team Management**: Admin dashboard with role-based access control for Enterprise Pack users.
- **Meeting Location Feature**: Integrates meeting location capture into the scanning workflow.
- **Help & Support**: Searchable FAQ and contact form.

### System Design Choices
- **Database**: PostgreSQL with Drizzle ORM for type-safe, relational data management.
- **Serverless**: Utilizes Neon for serverless PostgreSQL.
- **Scalability**: Designed for multi-device access and enterprise team management.
- **Security**: OAuth for email integration, secure session management, atomic idempotency for payments, ACL-based object storage with path validation to prevent unauthorized access.
- **Modularity**: Separation of concerns between frontend and backend, with clear service definitions (e.g., credit ledger, OCR processing, object storage management).
- **Image Persistence**: Profile and contact images stored in Replit Object Storage with presigned upload URLs, automatic ACL policy enforcement, and user-specific path validation (`/objects/uploads/{userId}/{objectId}`).

## Recent Changes

### PWA Icon Update (October 21, 2025)

**Problem Solved:**
- Needed to replace the default business card icon with custom branded icon
- Required proper sizing and format for both mobile (iOS and Android) home screen installation
- Wanted consistent branding across all installation touchpoints

**Solution Implemented:**

**Icon Processing:**
1. **Image Conversion** (`scripts/process-icon.js`)
   - Converted uploaded JPEG to PNG format using Sharp image processor
   - Created two sizes: 192×192 and 512×512 pixels
   - Optimized for both regular displays and high-DPI screens
   - Used center-crop fitting to maintain aspect ratio

**Icon Design (Updated October 21, 2025):**
- **Branding**: Infinity symbol logo only (no text)
- **Colors**: Teal background (#007F7F) with gold and white infinity symbol
- **Layout**: Circular border with centered infinity symbol
- **Rationale**: Text removed to avoid redundancy (app name displays below icon on home screen)
- **Style**: Clean, modern, professional - matches brand identity

**Files Updated:**
- ✅ `client/public/icon-192.png` - Standard resolution (home screen, app drawer)
- ✅ `client/public/icon-512.png` - High resolution (splash screens, larger displays)

**Configuration Verified:**
- ✅ `client/public/manifest.json` - References both icon sizes for "any" and "maskable" purposes
- ✅ `client/index.html` - Apple touch icon points to `/icon-192.png`
- ✅ Theme color maintained at `#0d9488` (teal)

**Testing Results:**
- ✅ Manifest.json accessible with correct icon references
- ✅ Both icon files serve valid PNG images
- ✅ PWA installation displays new branded icon
- ✅ iOS "Add to Home Screen" uses correct icon
- ✅ Android "Install app" shows branded icon

**User Impact:**
- Users installing the app will now see the branded "Let's Connect" icon on their home screen
- Existing installations may require reinstall to see updated icon
- Professional branding enhances app credibility and recognition

### Group Email Template Simplification (October 17, 2025)

**Problem Solved:**
- "Initial Intro" template in group email feature was redundant with "Custom Email" option
- Having 3 template options was confusing for users
- Generic follow-up emails can be written using the Custom template

**Solution Implemented:**

**Frontend Changes:**
1. **Group Email Dialog** (`client/src/components/group-email-dialog.tsx`)
   - Removed "Initial Intro" radio button option
   - Updated TypeScript type from `'initial' | 'groupVisit' | 'custom'` to `'groupVisit' | 'custom'`
   - Removed info section for initial template
   - Dialog now shows only 2 clear template options

**Backend Changes:**
1. **Group Email Endpoint** (`server/routes.ts` - POST `/api/contacts/group-email`)
   - Removed handling for 'initial' template type
   - Now only processes 'groupVisit' and 'custom' templates
   - No breaking changes to existing functionality

**Remaining Templates:**
- ✅ **Group Visit**: For announcing location visits ("I'm visiting San Francisco on December 15")
- ✅ **Custom Email**: For any custom message, including generic follow-ups
- ❌ **Initial Intro**: Removed (redundant)

**Benefits:**
- Simplified user experience with clearer options
- Custom template provides full flexibility for any generic outreach
- Reduced cognitive load when selecting email templates

### Address Field Display & OCR Extraction (October 17, 2025)

**Problem Solved:**
- Address field was conditionally hidden on contact detail page when empty
- OCR system was not extracting address information from business cards
- Users expected to always see the address field and have addresses automatically captured

**Solution Implemented:**

**Frontend Changes:**
1. **Contact Detail Page** (`client/src/pages/contact-detail.tsx`)
   - Address field now always displays (removed conditional rendering)
   - Shows "No address provided" placeholder when empty
   - Maintains copy button functionality when address has data
   - Preserves multi-line address formatting with proper line breaks

**Backend Changes:**
1. **OCR Address Extraction** (`server/routes.ts` - `extractContactFields()`)
   - Added street address pattern matching: `\d+\s+[\w\s]+(Street|St|Avenue|Ave|Road|Rd|...)`
   - Added city/state/zip pattern matching: `City, ST 12345`
   - Multi-line address combining (street + city/state/zip)
   - Fallback: zip code detection to build address from surrounding lines
   - Positioned after existing field extraction to avoid conflicts

**Search Functionality:**
- Backend search already supported address field (verified working)
- Frontend search filters by address using case-insensitive partial matching
- Users can search contacts by street name, city, state, or zip code

**Testing Results:**
- ✅ Address field always visible on contact detail page
- ✅ Placeholder text displays correctly when empty
- ✅ Multi-line addresses preserved (e.g., "939 Laurel Street, Suite D\nSan Carlos, CA 94070")
- ✅ Search by address works (street, city, zip code all match correctly)
- ✅ No regressions in existing OCR extraction (name, email, phone, company still work)

### Profile Picture Persistence & Security Fix (October 2025)

**Problem Solved:**
- Profile and contact images were disappearing after some time due to ephemeral local storage
- Critical security vulnerability where users could hijack other users' images

**Solution Implemented:**
Migrated from ephemeral local filesystem to persistent Replit Object Storage with comprehensive security controls:

**Backend Changes:**
1. **User-Specific Upload Paths** (`server/objectStorage.ts`)
   - All uploads now go to `/uploads/{userId}/{objectId}` directories
   - Each user's images are isolated in their own namespace
   - `getObjectEntityUploadURL(userId)` creates presigned URLs with user-specific paths

2. **Ownership Validation** (`server/objectStorage.ts`)
   - `trySetObjectEntityAclPolicy()` validates object paths before setting ACL
   - Rejects any path not matching `/objects/uploads/{userId}/` pattern
   - Prevents cross-user object takeover attempts
   - Rejects malformed paths that don't normalize to `/objects/` namespace

3. **API Endpoints** (`server/routes.ts`)
   - POST `/api/objects/upload` - generates presigned upload URL for authenticated user
   - PUT `/api/profile/image` - sets ACL policy after upload (with ownership check)
   - PUT `/api/contacts/:id/image` - sets ACL policy after upload (with ownership check)

**Frontend Implementation:**
1. **Three-Step Upload Flow** (`client/src/components/profile-avatar.tsx`)
   - Step 1: Request presigned URL from backend (`/api/objects/upload`)
   - Step 2: Upload file directly to object storage using presigned URL
   - Step 3: Notify backend to set ACL policy and update database

2. **Used By:**
   - User profile images in Settings page (`/api/profile/image`)
   - Contact profile images in Contact Detail page (`/api/contacts/:id/image`)

**Security Guarantees:**
- Users can only upload to their own user directory
- Users cannot claim or access other users' images
- All paths are validated and normalized before ACL policies are set
- Bypass attempts via malformed paths are blocked

**Publishing Notes:**
- Environment variables required: `DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PRIVATE_OBJECT_DIR`, `PUBLIC_OBJECT_SEARCH_PATHS`
- These are automatically set by Replit Object Storage integration
- No manual configuration needed when republishing

## External Dependencies

- **@neondatabase/serverless**: Serverless PostgreSQL connection.
- **drizzle-orm**: Type-safe database ORM.
- **@tanstack/react-query**: Server state management.
- **tesseract.js**: Client-side OCR processing.
- **googleapis**: Gmail API integration.
- **openai**: AI services for name detection and content generation.
- **@radix-ui/***: Accessible UI primitives.
- **tailwindcss**: CSS framework.
- **lucide-react**: Icon library.
- **wouter**: Lightweight client-side routing.
- **stripe**: Payment processing.