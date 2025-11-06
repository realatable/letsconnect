# Let's Connect - Business Card Scanner Web App

## Overview
Let's Connect is a full-stack, mobile-friendly web application designed to digitize and manage business card information. It uses OCR technology for contact detail extraction, stores data in PostgreSQL, and offers contact management, AI-powered personalized email follow-ups, and business card generation. The app aims to enhance networking and post-meeting engagement through a streamlined, digital approach to contact management, operating on a flexible pay-as-you-go credit model.

## User Preferences
Preferred communication style: Simple, everyday language.

## System Architecture

### UI/UX Decisions
- **Design System**: Radix UI components with shadcn/ui.
- **Styling**: Tailwind CSS with custom theming.
- **Responsiveness**: Mobile-first, responsive layout.
- **Branding**: Specific brand colors (#007F7F teal, #E6B933 gold, #F7F5F0 cream) used on the landing page.
- **Interaction**: Unsaved changes indicator, PWA install button.
- **Accessibility**: Accessible UI primitives from Radix UI.

### Technical Implementations
- **Frontend**: React with TypeScript (Vite), Wouter for routing, TanStack Query for server state.
- **Backend**: Express.js with TypeScript, PostgreSQL with Drizzle ORM (Neon serverless).
- **Session Management**: Express sessions with PostgreSQL store.
- **Object Storage**: Replit Object Storage with presigned URL uploads and ACL-based access control. Images stored in user-specific directories (`/uploads/{userId}/{objectId}`) with automatic ownership validation.
- **OCR**: Browser-based OCR using Tesseract.js, augmented by Google Cloud Vision as fallback.
- **AI**: OpenAI GPT-4o for AI-powered name detection and email content generation.
- **Email**: OAuth-based integration with Gmail API, with mailto fallback and offline queuing.
- **Image Processing**: Unified image normalization pipeline for consistent OCR quality across camera and upload (ROI cropping, orientation correction, resizing, grayscale conversion, contrast enhancement, sharpening).
- **Name Extraction**: Intelligent, multi-strategy approach for person name detection (AI-powered, specific patterns, and two-pass pattern matching with validation guards).
- **Authentication**: Replit's built-in authentication with email verification detection.
- **Content Security Policy (CSP)**: Critical configuration for Tesseract.js OCR functionality. Required directives: `worker-src 'self' blob:` and `child-src 'self' blob:` for Web Workers, `img-src 'self' data: blob: https:` for image normalization, `connect-src` includes `https://cdn.jsdelivr.net https://unpkg.com` for Tesseract language files. Stripe integration requires: `script-src` includes `https://js.stripe.com https://m.stripe.network`, `frame-src` includes `https://js.stripe.com https://hooks.stripe.com`.

### Feature Specifications
- **Landing Page**: Marketing page with "Scan. Save. Connect." tagline, sign-in CTA, and feature cards.
- **Home Page Hero**: Intelligent hero section displaying user's QR code or "Scan. Save. Connect." tagline.
- **Camera & OCR System**: Real-time camera interface for text and QR code extraction, flash control, file upload fallback.
- **Contact Management**: Full CRUD operations, search, inline editing, verification, confidence scoring, CSV export, QR code generation.
- **Offline-First Scanning**: Basic OCR offline with automatic data enhancement and sync upon reconnection.
- **User Profile & Settings**: Management of personal profiles, email templates, lead magnets. Profile photo upload/editor, simplified settings with auto-save.
- **Credit & Billing System**: Dual payment model with Stripe integration:
  - **Credit Packs** (Micro $4.99/30 scans, Growth $17.99/250 scans): Inline Stripe Payment Element for seamless, single-page checkout experience
  - **Pro Connect Subscription** ($7.99/month, unlimited scans with 5,000/month fair use): Stripe Checkout redirect flow for reliable subscription management. Webhook handlers process `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_succeeded` events
  - Optional auto-reload for credit packs. Functionality is credit-gated.
- **Enterprise Team Management**: Admin dashboard with role-based access control for Enterprise Pack users.
- **Meeting Location Feature**: Integrates meeting location capture into the scanning workflow.
- **Help & Support**: Searchable FAQ and contact form.

### System Design Choices
- **Database**: PostgreSQL with Drizzle ORM for type-safe, relational data management.
- **Serverless**: Utilizes Neon for serverless PostgreSQL.
- **Scalability**: Designed for multi-device access and enterprise team management.
- **Security**: OAuth for email integration, secure session management, atomic idempotency for payments, ACL-based object storage with path validation.
- **Modularity**: Separation of concerns between frontend and backend.
- **Image Persistence**: Profile and contact images stored in Replit Object Storage with presigned upload URLs, automatic ACL policy enforcement, and user-specific path validation.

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

## Recent Changes (November 2025)

### Address Extraction Fix for Single-Line OCR Results (November 6, 2025)
**Issue**: Address extraction was failing when OCR returned all text as a single line (common in Tesseract.js output). The extraction logic filtered out entire lines containing phone numbers, causing addresses on the same line to be lost.

**Example Problem Case**:
- **OCR Output**: `"Avy Suissa 945 American St., San Carlos, CA 94070 Ph: 650.594.0410 Email: avysuissa@gmail.com"`
- **Previous Behavior**: Address field remained empty because the line was filtered out due to containing a phone number
- **Expected Behavior**: Extract `"945 American St., San Carlos, CA 94070"`

**Root Cause**: The extraction logic processed text line-by-line and skipped any line containing phone/email patterns. This approach failed when OCR engines returned everything on one line.

**Solution Applied** (server/routes.ts):
Changed from line-by-line filtering to direct pattern matching on the full OCR text:
```typescript
// Before: Filtered lines, then searched each line
for (const line of lines) {
  if (phonePattern.test(line) || emailPattern.test(line)) {
    continue; // Skip entire line, losing address
  }
  // Search for address in line...
}

// After: Search full text with precise regex patterns
const streetMatch = text.match(streetPattern);
if (streetMatch) {
  addressLines.push(streetMatch[0]); // Extract only the matched address portion
}
```

**Regex Pattern Improvements**:
- Limits street names to 1-5 words to prevent greedy matching: `([A-Za-z0-9'.'-]+(?:\s+[A-Za-z0-9'.'-]+){0,4})`
- Supports directional suffixes (N, S, E, W, NE, NW, SE, SW, North, South, East, West)
- Handles suite/unit numbers with or without punctuation: `(?:[.,])?\s*(?:(?:Suite|Ste|Unit|Apt|#)\s*[\w-]+)?`
- Allows alphanumeric street names with hyphens, apostrophes, periods (e.g., "7th Ave", "O'Connor St", "N.W. Blvd")

**Verification**: Tested with multiple business cards:
- ✅ Max Motors: Correctly extracts `"945 American St., San Carlos, CA 94070"`
- ✅ Floor & Decor: Correctly extracts `"1541 Adrian Road, Burlingame, CA 94010"`
- ✅ No phone/email spillover in address fields

**Impact**: This fix ensures addresses are extracted correctly regardless of how OCR engines format their output (single line vs. multi-line).

### UI Branding Update (November 2025)
**Change**: Replaced camera icon with brand logo (teal infinity symbol) across all page headers.
- **Location**: Home, Contacts, My Card, Help pages
- **Implementation**: Rounded button styling with brand teal color (#007F7F)
- **Files Modified**: `client/src/pages/home.tsx`, `client/src/pages/contacts.tsx`, `client/src/pages/my-card.tsx`, `client/src/pages/help.tsx`

### Critical CSP Fix for OCR Functionality
**Issue**: Tesseract.js Web Workers were blocked by Content Security Policy, causing all scans to fail with "Business Contact" placeholder data instead of extracting real information.

**Root Cause**: Web Workers use `importScripts()` to load external scripts, which requires both:
1. CDN URLs in `script-src` directive (not just `connect-src`)
2. `worker-src 'self' blob:` and `child-src 'self' blob:` for blob-based workers

**Solution Applied** (client/index.html):
```html
<meta http-equiv="Content-Security-Policy" content="
  default-src 'self'; 
  script-src 'self' 'unsafe-inline' 'unsafe-eval' 
    https://js.stripe.com https://m.stripe.network 
    https://cdn.jsdelivr.net https://unpkg.com;
  worker-src 'self' blob:; 
  child-src 'self' blob:; 
  connect-src 'self' https://api.stripe.com https://m.stripe.network 
    https://cdn.jsdelivr.net https://unpkg.com; 
  img-src 'self' data: blob: https:;
  ...
">
```

**Verification**: Both camera capture and photo upload now successfully extract contact information with Tesseract.js + Google Cloud Vision fallback. Monthly scan counter increments correctly for Pro Connect subscription.

**Impact**: This fix is **CRITICAL** and must be included in all future deployments. Without it, the core OCR functionality is completely broken.

## Deployment Checklist

### Pre-Deployment Verification
- [x] CSP configured correctly in client/index.html
- [x] OCR functionality tested (camera + upload)
- [x] Scan counter incrementing for Pro Connect
- [x] Stripe payment flows tested (credit packs + subscription)
- [x] No LSP errors in codebase
- [x] All workflows running successfully

### Production Environment Setup

#### Required Environment Variables
```bash
# Database (auto-configured by Replit)
DATABASE_URL=postgresql://...

# Stripe (required for payments)
STRIPE_SECRET_KEY=sk_live_...
VITE_STRIPE_PUBLIC_KEY=pk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Google Cloud Vision (optional - OCR fallback)
GOOGLE_CLOUD_VISION_API_KEY=AIza...

# OpenAI (for AI name detection)
OPENAI_API_KEY=sk-proj-...

# Replit Auth (auto-configured)
OIDC_ISSUER_URL=https://...
OIDC_CLIENT_ID=...
OIDC_CLIENT_SECRET=...

# Object Storage (auto-configured by Replit)
REPLIT_OBJECT_STORAGE_URL=...
```

#### Stripe Webhook Configuration
1. **Webhook Endpoint**: `https://your-app.replit.dev/stripe/webhook`
2. **Events to subscribe**:
   - `checkout.session.completed` - Pro Connect subscription activation
   - `customer.subscription.updated` - Plan changes
   - `customer.subscription.deleted` - Cancellations
   - `invoice.payment_succeeded` - Recurring payments
3. **Webhook Secret**: Copy to `STRIPE_WEBHOOK_SECRET` env var

**Note**: Webhooks only work in production (dev mode blocks external requests to localhost).

#### Subscription Enforcement
- Set `ENFORCE_SUBSCRIPTION=true` in production to enable credit gating
- Development mode (`ENFORCE_SUBSCRIPTION=false`) allows unlimited scans for testing

### Post-Deployment Verification
1. Test full OCR flow (camera + upload) on production URL
2. Verify Stripe credit pack purchase completes
3. Test Pro Connect subscription checkout flow
4. Confirm webhook events are received (check Stripe dashboard)
5. Verify monthly scan counter increments correctly
6. Test mobile responsiveness and PWA install

### Known Production Considerations
- **Camera Access**: Requires HTTPS (automatically provided by Replit)
- **CSP**: Must remain configured as documented above
- **Webhooks**: Require public URL (not available in dev preview)
- **Database**: Neon serverless auto-scales
- **Object Storage**: Replit Object Storage handles profile/contact images

## Support & Troubleshooting

### OCR Not Working
1. **Check CSP**: Verify script-src includes cdn.jsdelivr.net and unpkg.com
2. **Check Browser Console**: Look for Web Worker errors
3. **Verify API Keys**: Ensure Google Cloud Vision API key is set (fallback)
4. **Test Image Quality**: Try with high-contrast, well-lit business card photos

### Stripe Payments Failing
1. **Verify API Keys**: Check STRIPE_SECRET_KEY and VITE_STRIPE_PUBLIC_KEY
2. **Check Webhook**: Confirm endpoint is publicly accessible
3. **Review Logs**: Check server logs for detailed error messages
4. **Test Cards**: Use Stripe test cards in development mode

### Database Issues
1. **Connection**: DATABASE_URL should be auto-configured by Replit
2. **Migrations**: Run `npm run db:push --force` if schema changes needed
3. **Rollback**: Use Replit's built-in database rollback feature if needed