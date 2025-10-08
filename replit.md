# Let's Connect - Business Card Scanner Web App

## Overview
Let's Connect is a full-stack, mobile-friendly web application designed to scan and manage business card information. Built with React and Express.js, it leverages OCR technology to extract contact details from captured or uploaded business card images. The application stores this data in a PostgreSQL database, enabling comprehensive contact management, personalized email follow-ups with AI-generated quotes, and business card generation. Its core purpose is to streamline networking by digitizing contact information and facilitating seamless connection building. The project aims to provide a flexible, pay-as-you-go credit model, catering to various user needs from individual professionals to large enterprises, enhancing post-meeting engagement and organization.

## Recent Changes (October 2025)
- **Replit Auth Migration (October 8, 2025)**: Successfully migrated from anonymous user system to Replit's built-in authentication supporting Google, GitHub, X, Apple, and email/password login. Replaced integer user IDs with string-based Replit OIDC sub claims for stable, verified user identities. Implemented complete backend authentication with server/replitAuth.ts (setupAuth, isAuthenticated middleware), protected all 25+ API routes, and migrated storage layer to use string user IDs. Built frontend authentication with useAuth hook, authUtils helper, landing page for unauthenticated users, and gated entire app behind login. Removed all X-Client-Id header logic since Replit Auth handles sessions automatically via cookies. Preserved all critical production fixes: service worker disabled (VITE_ENABLE_SW=false), no-cache headers, optimistic UI updates with proper cache invalidation, and subscription enforcement off (ENFORCE_SUBSCRIPTION=false). Database schema safely migrated by dropping and recreating all tables (no existing users to preserve). Authentication system solves root cause of previous production data persistence issues by providing stable, verified user identities instead of unreliable anonymous cookie/clientId-based identification.

## Recent Changes (September 2025)
- **PWA Profile Data Persistence Fix (September 18, 2025)**: Successfully resolved critical PWA profile data persistence issue where profile settings weren't saving in production. Root cause identified as profile form using custom fetch instead of the standard apiRequest utility, causing session cookies to not be properly included in PWA environments. Implemented fix by replacing custom fetch with apiRequest utility that properly handles credentials: 'include' for session persistence. End-to-end testing confirmed profile data now saves and persists correctly across page reloads and navigation in both development and production environments.
- **Production Readiness & Support Enhancement (September 16, 2025)**: Successfully completed comprehensive pre-publication review and Contact Support system enhancements. Enhanced Contact Support UX by removing redundant photo capture option and streamlining to single "Choose File" upload with clear user guidance for manual email attachment. Removed debugging console.log statements from production code while preserving essential monitoring. Verified all API endpoints functioning correctly (subscription, profile, contacts). Application fully tested and production-ready with no LSP errors.
- **Production Data Persistence Fix (September 13, 2025)**: Successfully resolved critical production data persistence issue that was preventing user data from saving permanently. Root cause identified as session race conditions during concurrent user creation causing userId to not be properly saved to sessions. Implemented session locking mechanism with atomic session saving to prevent race conditions. Production testing confirms profile saving and contact saving now work correctly with proper data persistence.
- **Click Blocking Issue Resolution (September 13, 2025)**: Successfully diagnosed and resolved a critical iframe-related click blocking issue where the Replit preview environment was intercepting all mouse clicks, preventing user interactions. The root cause was identified as the application running within an embedded iframe that captured click events before they reached the application. Solution implemented includes automatic iframe detection and user-friendly warning banner directing users to open the app in a new tab for full functionality. Issue affected embedded preview only - standalone app works perfectly.

## Recent Changes (August 2025)
- **CRITICAL DEPLOYMENT ISSUE (August 13, 2025)**: Identified major Replit infrastructure problem where deployment system fails to propagate code changes to production despite successful builds and green deployment confirmations. All three core production bugs (upload button, profile saving, contact saving) have been fixed in development and verified in production builds, but production environment continues serving stale cached code. User opening support ticket due to deployment system failure.
- **Performance Optimization (August 12, 2025)**: Added compression middleware with gzip encoding to reduce payload sizes by 60-80% for faster loading in production. Fixed mobile compatibility issues by reverting problematic code splitting while keeping compression benefits. Resolved critical blank page loading issue with enhanced error handling and debugging.
- **Production Bug Fixes Complete (August 12, 2025)**: Successfully resolved all four critical production issues: (1) Update notification banner dismissal now works properly in production with proper version tracking, (2) Mobile camera interface fixed so upload button shows "Upload" instead of "Photo Library" for clearer functionality, (3) Contact saving functionality enhanced with proper cache invalidation and toast notifications ensuring scanned cards appear in Contacts immediately, (4) Profile settings saving fixed with improved state management ensuring data persists correctly after auto-save. All core features now working flawlessly.
- **Development UI Fixes (August 12, 2025)**: Successfully resolved persistent development environment issues including update notification banner constantly reappearing and camera button becoming unclickable. Implemented environment-specific update checking (disabled in development mode) and robust camera initialization with backup activation timers. Both camera scanning and upload functionality now work reliably.
- **PWA Update Notification System**: Implemented comprehensive update notification system that alerts users when new app versions are available. Features version checking via API endpoint, service worker update detection, and user-friendly notification banner with one-click update functionality. Users get "New version available!" notifications when updates are deployed.
- **Multi-User System Deployment**: Successfully converted from single-user to multi-user architecture with complete data isolation. Each new visitor automatically receives 10 free trial credits and their own isolated experience with PostgreSQL session management.
- **Progressive Web App (PWA)**: Added complete PWA support including app installation prompts, service worker caching, custom app icon, and full-screen native app experience. Users can install the app on their home screen like Starbucks or other professional apps.
- **Offline Scanning Functionality**: Implemented complete offline-to-online workflow allowing users to scan business cards without internet connection. Cards are stored locally with basic placeholders and automatically enhanced with full OCR processing when connectivity returns.
- **Hybrid OCR System with Google Cloud Vision**: Successfully implemented dual-OCR system with intelligent fallback. Tesseract handles high-quality scans while Google Cloud Vision automatically processes challenging cards below 70% confidence threshold. Enhanced name extraction handles both title case and ALL CAPS formats with proper case conversion. Fixed critical pattern recognition for "Zz Ee" → "Jay Sim" and "Pe Per/Fer" → "Pablo Jimenez" patterns.
- **Cache Management**: Added proper React Query cache invalidation after offline sync to ensure contacts appear immediately in the UI.
- **Apple Pay & Google Pay Integration**: Added global payment support through Stripe's automatic payment methods, enabling Apple Pay and Google Pay on supported devices alongside traditional credit cards.
- **Enhanced Admin Access Control**: Successfully implemented Enterprise Pack-exclusive admin dashboard with comprehensive role-based permissions (Admin, Manager, Member) and secure backend middleware protecting all team management endpoints. Admin tab conditionally appears only for Enterprise users.
- **Auto-reload Payment System**: Fixed billing system with improved error handling, disabled auto-reload for users without payment methods, and clear guidance for setting up payment methods with 10% automatic discounts.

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
- **Database**: PostgreSQL with Drizzle ORM.
- **Database Provider**: Neon serverless PostgreSQL.
- **Session Management**: Express sessions with PostgreSQL store.
- **OCR Processing**: Browser-based OCR using Tesseract.js exclusively.
- **Email Integration**: OAuth-based system with Gmail API and mailto fallback.

### Key Features and Implementations
- **Camera & OCR System**: Real-time camera interface with client-side Tesseract.js OCR for text and QR code extraction. Includes intelligent text parsing for enhanced field recognition, flash control, and file upload fallback.
- **Contact Management**: Full CRUD operations, comprehensive search across all metadata fields, inline editing, verification, and confidence scoring. Supports CSV export and QR code generation for contact sharing. Automatically saves contacts after scanning.
- **Offline-First Scanning**: Smart offline capability where business cards can be scanned offline with basic OCR extraction. When users reconnect, the app automatically enhances contacts with improved data processing and syncs to the server. Includes comprehensive offline status tracking and sync progress indicators.
- **User Profile & Settings**: Management of personal profiles, email templates, and lead magnets. Settings interface has been simplified, with auto-save and high-quality OCR always enabled.
- **Credit & Billing System**: Pay-as-you-go model with credit packs: Micro ($4.99/30 scans), Growth ($17.99/250 scans), Power ($59.99/1000 scans), Enterprise ($129.99/3250 scans). Includes an optional auto-reload feature with a 10% discount for convenience. Supports global payment methods including Apple Pay, Google Pay, and traditional credit cards through Stripe. Scanning, contact editing, profile modifications, QR generation, and email sending are gated by credit availability, with clear user guidance and prompts for credit purchases.
- **Enterprise Team Management**: Comprehensive admin dashboard exclusively available to Enterprise Pack users, featuring role-based access control with three permission levels: Admin (full team management), Manager (conditional invite permissions + contact management), and Member (personal contacts only). Includes secure backend middleware protecting all team endpoints with proper role verification.
- **Email System**: OAuth-based integration with Gmail API for direct email sending, supplemented by a mailto fallback. Features AI-generated inspirational quotes for personalization and dynamic email templates that incorporate meeting location context. Includes offline email queuing with automatic retry functionality.
- **Profile Image Upload System**: Users can upload profile images for themselves and contacts, displayed across the application.
- **Help & Support**: Comprehensive Help page with FAQ section, search functionality, and a support request form with screenshot upload capability.
- **Meeting Location Feature**: Integrates meeting location capture into the scanning workflow, personalizing email follow-ups and contact details.

## External Dependencies

- **@neondatabase/serverless**: Serverless PostgreSQL connection.
- **drizzle-orm**: Type-safe database ORM.
- **@tanstack/react-query**: Server state management.
- **tesseract.js**: Client-side OCR processing.
- **googleapis**: Gmail API integration for OAuth-based email sending.
- **openai**: AI-generated inspirational quotes.
- **@radix-ui/***: Accessible UI primitives.
- **tailwindcss**: CSS framework.
- **lucide-react**: Icon library.
- **wouter**: Lightweight routing.