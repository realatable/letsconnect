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