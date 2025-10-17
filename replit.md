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