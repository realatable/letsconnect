# Let's Connect - Technical Documentation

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
- **Email Integration**: OAuth-based system with Gmail/Outlook APIs and mailto fallback

## Email System Architecture

### Two-Tier Email System
The application implements a sophisticated email system with OAuth as primary method and mailto as fallback:

#### Primary Method: OAuth Integration
- **Gmail API Integration**: Google OAuth2 flow for Gmail account connection
- **Microsoft Graph API**: Azure OAuth2 for Outlook/Office 365 accounts
- **Token Management**: Secure storage in PostgreSQL with automatic refresh
- **Direct Sending**: Emails sent from user's own verified accounts
- **Full Functionality**: Complete attachment support and professional delivery

#### Fallback Method: mailto Links
- **Automatic Detection**: Activates when no OAuth account connected
- **Pre-composed Content**: Opens default email client with complete email structure
- **Limitation**: Cannot attach files (lead magnet PDFs)
- **URL Inclusion**: Lead magnet URLs always included in email text

#### Email Content Structure
Both methods deliver:
- Personalized greeting with contact name
- AI-generated inspirational quotes (unique per email)
- Professional business information from user profile
- Lead magnet URL (always included)
- Lead magnet file attachment (OAuth only)
- Professional HTML formatting

### Benefits of This Architecture
- **Zero Setup Barrier**: Works immediately with mailto
- **Professional Upgrade Path**: OAuth for advanced users
- **No Third-Party Dependencies**: Eliminates SendGrid quotas and sender verification
- **Deliverability**: Emails from user's verified accounts improve delivery rates

## OCR Processing System

### Dual OCR Architecture
- **Primary**: Tesseract.js for client-side processing
- **Fallback**: Google Cloud Vision API when confidence < 85%
- **Intelligent Switching**: Automatic method selection based on accuracy
- **Field Extraction**: AI-powered parsing of contact information
- **Performance**: Optimized for mobile devices

### Data Flow
1. **Image Capture**: Camera or file upload
2. **Primary OCR**: Tesseract.js processing with confidence scoring
3. **Fallback Decision**: Automatic Vision API trigger if needed
4. **Field Parsing**: Intelligent extraction of contact fields
5. **Contact Creation**: Database storage with metadata

## Database Schema

### Core Tables
- **users**: Authentication system (prepared for future implementation)
- **user_profiles**: Business information for email templates
- **contacts**: Scanned contact data with OCR metadata
- **email_accounts**: OAuth token storage for connected accounts
- **subscriptions**: Trial and Pro subscription management

### Key Features
- **Type Safety**: Drizzle ORM with TypeScript integration
- **Migrations**: Automatic schema versioning with `npm run db:push`
- **Relationships**: Foreign key constraints and referential integrity
- **Performance**: Indexed queries for search functionality

## Technology Stack

### Core Dependencies
- **@neondatabase/serverless**: Serverless PostgreSQL connection
- **drizzle-orm**: Type-safe database ORM with PostgreSQL dialect
- **@tanstack/react-query**: Server state management
- **tesseract.js**: Client-side OCR processing
- **@google-cloud/vision**: Enhanced OCR accuracy

### OAuth Dependencies
- **googleapis**: Gmail API integration
- **@azure/msal-node**: Microsoft Graph API authentication
- **passport**: OAuth flow management
- **express-session**: Session handling with PostgreSQL store

### UI Dependencies
- **@radix-ui/***: Accessible UI primitives
- **tailwindcss**: Utility-first CSS framework
- **lucide-react**: Icon library
- **wouter**: Lightweight routing

## Build and Deployment

### Development Environment
- **Vite**: Development server with hot reloading
- **TypeScript**: Full type checking across frontend and backend
- **esbuild**: Fast bundling for production
- **Concurrent Servers**: Express API and Vite dev server

### Production Build
1. **Frontend**: Vite builds React app to `dist/public`
2. **Backend**: esbuild bundles Express server to `dist/index.js`
3. **Database**: Drizzle handles schema migrations
4. **Assets**: Static file serving with Express

### Environment Configuration
- **Database**: `DATABASE_URL` for Neon PostgreSQL
- **OAuth Credentials**: Google and Microsoft API keys
- **Development**: Auto-detection of Replit environment
- **Production**: Environment variable configuration

## Security Considerations

### OAuth Security
- **Token Encryption**: Secure storage of refresh tokens
- **Scope Limitations**: Minimal required permissions
- **Automatic Refresh**: Seamless token renewal
- **Secure Callbacks**: Protected OAuth redirect handling

### Data Protection
- **Input Validation**: Zod schemas for all API endpoints
- **SQL Injection**: Drizzle ORM prevents injection attacks
- **File Upload**: Secure multer configuration with size limits
- **Session Security**: HttpOnly cookies with CSRF protection

## Performance Optimizations

### Client-Side
- **Lazy Loading**: Route-based code splitting
- **Query Caching**: TanStack Query for optimized data fetching
- **Image Optimization**: Automatic compression for OCR processing
- **Offline Support**: Service worker for email queue management

### Server-Side
- **Connection Pooling**: Neon serverless connection management
- **Query Optimization**: Indexed database queries
- **Caching**: Express session caching with PostgreSQL
- **Compression**: gzip compression for API responses

## API Documentation

### Core Endpoints
- `GET /api/contacts` - Retrieve all contacts with search
- `POST /api/contacts` - Create new contact from OCR data
- `PUT /api/contacts/:id` - Update contact information
- `DELETE /api/contacts/:id` - Remove contact

### Email Endpoints
- `GET /api/email-accounts` - List connected accounts
- `POST /api/auth/gmail` - Initiate Gmail OAuth flow
- `POST /api/auth/microsoft` - Initiate Microsoft OAuth flow
- `POST /api/send-email` - Send email via OAuth or mailto

### OCR Endpoints
- `POST /api/ocr` - Process image with dual OCR system
- `GET /api/ocr/status` - Check OCR service availability

## Development Guidelines

### Code Organization
- **Shared Types**: Common schemas in `shared/schema.ts`
- **API Routes**: RESTful endpoints in `server/routes.ts`
- **Database**: Drizzle configuration in `server/db.ts`
- **Components**: Reusable UI components in `client/src/components`

### Best Practices
- **Type Safety**: Full TypeScript coverage
- **Error Handling**: Comprehensive error boundaries
- **Testing**: Integration tests for critical flows
- **Documentation**: Inline comments and README updates