# Let's Connect - Business Card Scanner Web App

## Overview
Let's Connect is a full-stack, mobile-friendly web application for digitizing and managing business card information. It uses OCR technology for contact detail extraction, stores data in PostgreSQL, and offers contact management, AI-powered personalized email follow-ups, and business card generation. The app aims to enhance networking and post-meeting engagement through a streamlined, digital approach to contact management, operating on a flexible pay-as-you-go credit model.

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
- **Object Storage**: Replit Object Storage with presigned URL uploads and ACL-based access control for user-specific directories.
- **OCR**: Browser-based OCR using Tesseract.js, augmented by Google Cloud Vision as fallback. Includes a unified image normalization pipeline for consistent OCR quality.
- **AI**: OpenAI GPT-4o for AI-powered name detection and email content generation.
- **Email**: OAuth-based integration with Gmail API, with mailto fallback and offline queuing.
- **Authentication**: Replit's built-in authentication with email verification detection.
- **Content Security Policy (CSP)**: Configured for Tesseract.js Web Workers and Stripe integration, including `worker-src 'self' blob:`, `child-src 'self' blob:`, and necessary `script-src`, `connect-src`, `img-src` directives.

### Feature Specifications
- **Landing Page**: Marketing page with sign-in CTA and feature cards.
- **Home Page Hero**: Displays user's QR code or tagline.
- **Camera & OCR System**: Real-time camera interface for text and QR code extraction, flash control, file upload fallback. Supports offline-first scanning with automatic data enhancement and sync.
- **Contact Management**: Full CRUD operations, search, inline editing, verification, confidence scoring, CSV export, QR code generation.
- **User Profile & Settings**: Management of personal profiles, email templates, lead magnets, profile photo upload/editor, simplified settings with auto-save.
- **Credit & Billing System**: Dual payment model with Stripe integration: Credit Packs (inline checkout) and Pro Connect Subscription (redirect flow) with webhook processing for `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_succeeded`. Functionality is credit-gated with optional auto-reload.
- **Enterprise Team Management**: Admin dashboard with role-based access control.
- **Meeting Location Feature**: Integrates meeting location capture into the scanning workflow.
- **Help & Support**: Searchable FAQ and contact form.

### System Design Choices
- **Database**: PostgreSQL with Drizzle ORM for type-safe, relational data management, utilizing Neon for serverless PostgreSQL.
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