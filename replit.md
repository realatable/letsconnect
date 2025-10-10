# Let's Connect - Business Card Scanner Web App

## Overview
Let's Connect is a full-stack, mobile-friendly web application for scanning and managing business card information. It uses OCR technology to extract contact details, stores them in a PostgreSQL database, and enables contact management, personalized email follow-ups with AI-generated content, and business card generation. The app aims to streamline networking by digitizing contact information, facilitating connection building, and enhancing post-meeting engagement. It operates on a flexible pay-as-you-go credit model suitable for various user types, from individuals to enterprises.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React with TypeScript (Vite).
- **UI Library**: Radix UI components with shadcn/ui design system.
- **Styling**: Tailwind CSS with custom theming.
- **State Management**: TanStack Query for server state, React hooks for local state.
- **Routing**: Wouter for client-side routing.
- **Design**: Mobile-first, responsive layout.

### Backend Architecture
- **Framework**: Express.js with TypeScript.
- **Database**: PostgreSQL with Drizzle ORM, using Neon serverless PostgreSQL.
- **Session Management**: Express sessions with PostgreSQL store.
- **OCR Processing**: Browser-based OCR using Tesseract.js.
- **Email Integration**: OAuth-based system with Gmail API and mailto fallback.

### Key Features and Implementations
- **Landing Page**: Mobile-optimized marketing page with exact brand colors (#007F7F teal, #E6B933 gold, #F7F5F0 cream). Features hero section with "Scan. Save. Connect." tagline, sign-in CTA, and three feature cards: Smart Recognition (AI-powered scanning), Secure Storage (organized contact management), and Sync Anywhere (multi-device access). Includes Free Trial and Multi-Device Access informational cards highlighting 10 free scans and secure cross-device sync.
- **Camera & OCR System**: Real-time camera interface with hybrid OCR (Tesseract.js and Google Cloud Vision) for text and QR code extraction. Includes AI-powered name detection (OpenAI GPT-4o) to distinguish person names from company names. Features intelligent text parsing, flash control, and file upload fallback.
- **Contact Management**: Full CRUD operations, comprehensive search, inline editing, verification, and confidence scoring. Supports CSV export and QR code generation. Contacts are automatically saved after scanning.
- **Offline-First Scanning**: Allows offline business card scanning with basic OCR; data is automatically enhanced and synced to the server upon reconnection. Includes offline status and sync progress indicators.
- **User Profile & Settings**: Manages personal profiles, email templates, and lead magnets. Features profile photo upload/editor (via ProfileAvatar component), simplified settings with auto-save, and unsaved changes indicator (header turns orange when form is dirty). All settings fields are gated behind credit availability - fields lock when credits reach 0 with clear prompts to purchase. The Settings page displays a "Use your sign-in email" suggestion chip when the email field is empty, allowing one-click population for all users with a sign-in email. Includes PWA install button when app is not already installed.
- **Credit & Billing System**: Pay-as-you-go model with various credit packs (Micro, Growth, Power, Enterprise). Includes an optional auto-reload feature with a discount. Supports global payment methods via Stripe (Apple Pay, Google Pay, credit cards). Features gated functionality based on credit availability with clear prompts for purchase.
- **Enterprise Team Management**: Admin dashboard exclusive to Enterprise Pack users with role-based access control (Admin, Manager, Member) and secure backend middleware.
- **Email System**: OAuth-based integration with Gmail API for direct email sending, supplemented by mailto fallback. Features AI-generated inspirational quotes and dynamic email templates that incorporate meeting location context, with offline email queuing and retry functionality.
- **Profile Image Upload System**: Users can upload profile images for themselves and contacts, displayed throughout the application.
- **Help & Support**: Comprehensive Help page with searchable FAQ section organized by category (Getting Started, Email Features, Troubleshooting, Billing, Data Privacy, Customization) and Contact Support form that generates pre-filled mailto links for support requests.
- **Meeting Location Feature**: Integrates meeting location capture into the scanning workflow for personalized follow-ups.
- **Replit Authentication**: Utilizes Replit's built-in authentication for user management with email verification detection. The `users` table includes an `emailVerified` boolean column. During OAuth callback, the system detects Google sign-ins via secure OIDC issuer hostname validation (`new URL(issuer).hostname === 'accounts.google.com'`) and stores verification status in the database. The `/api/auth/user` endpoint reads `emailVerified` from the database for persistence across sessions.

## External Dependencies

- **@neondatabase/serverless**: Serverless PostgreSQL connection.
- **drizzle-orm**: Type-safe database ORM.
- **@tanstack/react-query**: Server state management.
- **tesseract.js**: Client-side OCR processing.
- **googleapis**: Gmail API integration for OAuth-based email sending.
- **openai**: AI-generated content and intelligent name detection for OCR.
- **@radix-ui/***: Accessible UI primitives.
- **tailwindcss**: CSS framework.
- **lucide-react**: Icon library.
- **wouter**: Lightweight routing.
- **stripe**: Payment processing with test mode support for credit purchases.

## OCR Quality Improvements (Oct 2025)

### Image Normalization Pipeline
Implemented unified image preprocessing to ensure consistent OCR quality between camera capture and file upload paths:

- **Normalization Function** (`client/src/lib/ocr-normalizer.ts`):
  - ROI cropping for camera captures (based on teal viewfinder guide)
  - Orientation detection and correction using Tesseract OSD (0/90/180/270°)
  - Smart resizing to ~2200px long edge (no upscaling beyond 3000px)
  - Grayscale conversion + light bilateral denoise
  - CLAHE-like adaptive contrast enhancement
  - Light unsharp mask sharpening
  - Returns normalized blob with metadata (dimensions, rotation applied)

- **Integration Points**:
  - Camera path: ROI bounds calculated from teal viewfinder → normalize → OCR
  - Upload path: Full image → normalize → OCR
  - Both paths use identical normalization ensuring consistent quality

### Post-OCR Validation Guards
Added intelligent name validation to prevent marketing text extraction:

- **Marketing Text Detection** (`server/routes.ts`):
  - Rejects names containing digits, %, or # symbols
  - Blocks common marketing keywords: "Top", "Nationwide", "Award", "#1", "Leading", "Elite", "Premier", "Rated", "Ranked", "Best in"
  - Automatically searches for next best candidate when primary extraction fails
  - Logs rejection events with alternative name selection

### Orientation Handling
- OSD (Orientation and Script Detection) integrated into normalization pipeline
- Automatically detects and corrects 0°, 90°, 180°, 270° rotations before OCR
- Eliminates need for separate rotation retry logic

### Telemetry & Debugging
Comprehensive logging (text-only, no images):
- Frontend logs: source (camera/upload), normalized dimensions, rotation applied
- Backend logs: chosen name, confidence score, OCR method, fallback usage
- Enables debugging of OCR pipeline and verification of improvements

### Stripe Integration

**Development Setup (Test Mode)**:
- Environment variables:
  - `STRIPE_SECRET_KEY`: Test secret key (sk_test_...)
  - `VITE_STRIPE_PUBLIC_KEY`: Test publishable key (pk_test_...)
  - `STRIPE_WEBHOOK_SECRET`: Webhook signing secret (optional in dev, required in prod)
- Test mode enables safe testing with test cards (4242 4242 4242 4242)
- Simulated webhook processing in development for instant credit allocation

**Architecture**:
- Credit packs: Micro (50), Growth (250), Power (1000), Enterprise (5000) credits
- Append-only ledger system (`creditsLedger` table) for audit trail
- Auto-reload feature with 10% discount when balance drops below threshold
- Payment intents for one-time purchases, setup intents for payment method storage
- Atomic idempotency protection prevents duplicate charges

**File Structure**:
- `server/routes.ts`: Stripe initialization, webhook handler, payment intent creation
- `server/storage.ts`: Credit ledger operations, balance calculation, auto-reload logic
- `server/credit-packs.ts`: Credit pack definitions and pricing
- `client/src/pages/checkout.tsx`: Payment flow with Stripe Elements
- `client/src/pages/billing.tsx`: Credit balance display and purchase interface

**Production Deployment Checklist**:
1. Replace test keys with live Stripe keys in environment variables
2. Configure webhook endpoint at `/stripe/webhook` in Stripe Dashboard
3. Copy webhook signing secret to `STRIPE_WEBHOOK_SECRET`
4. Test live payments with real cards
5. Verify credit allocation via webhook processing
6. Monitor Stripe Dashboard for payment events