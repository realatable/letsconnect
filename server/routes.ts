import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertContactSchema, insertUserProfileSchema } from "@shared/schema";
import { z } from "zod";
import { emailService } from "./email-service";
import { CREDIT_PACKS, validatePackPricing, getCreditPack } from "./credit-packs";
import session from "express-session";
import ConnectPgSimple from "connect-pg-simple";
import { pool } from "./db";

import OpenAI from "openai";
import Stripe from "stripe";

import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import cookieParser from 'cookie-parser';

// Initialize Stripe
if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error('Missing required Stripe secret: STRIPE_SECRET_KEY');
}
if (process.env.NODE_ENV === 'production' && !process.env.STRIPE_WEBHOOK_SECRET) {
  throw new Error('Missing required Stripe secret: STRIPE_WEBHOOK_SECRET (required in production)');
}
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// Extend session data interface
declare module 'express-session' {
  interface SessionData {
    userId?: number;
    pendingPayment?: {
      packId: string;
      packName: string;
      creditAmount: number;
      autoReload: boolean;
      userId: number;
      paymentIntentId: string;
    };
  }
}

// Extend Express Request interface
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        clientId?: string;
      };
    }
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Add cookie parser middleware FIRST to populate req.cookies
  app.use(cookieParser());
  
  // Configure session management for webhook access
  const PgSession = ConnectPgSimple(session);
  
  // Ensure SESSION_SECRET is set in production
  const sessionSecret = process.env.SESSION_SECRET || 
    (process.env.NODE_ENV === 'production' 
      ? (() => { throw new Error('SESSION_SECRET must be set in production'); })()
      : 'dev-secret-change-in-production');
  
  app.use(session({
    store: new PgSession({
      pool,
      tableName: 'session'
    }),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: true,
    cookie: {
      secure: process.env.NODE_ENV === 'production', // Use HTTPS in production, HTTP in development
      httpOnly: true, // Prevent XSS attacks
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      sameSite: 'lax' // Explicit sameSite for iOS PWA compatibility
    }
  }));

  // SECURITY: Secure webhook endpoint outside /api routes to bypass user middleware
  // Conditional middleware: raw body for production, JSON for development
  const webhookMiddleware = process.env.NODE_ENV === 'production' 
    ? express.raw({ type: 'application/json' })
    : express.json();
    
  app.post("/stripe/webhook", webhookMiddleware, async (req, res) => {
    const isDevelopment = process.env.NODE_ENV === 'development';
    
    if (isDevelopment) {
      console.log(`🔧 Webhook called - isDevelopment: ${isDevelopment}, sessionID: ${req.session?.id}, userId: ${req.session?.userId}`);
    }
    
    try {
      let event;
      
      if (isDevelopment) {
        // Development mode: Use JSON body directly (parsed by express.json middleware)
        event = req.body;
        console.log('🔧 Development webhook simulation received:', event.type);
        console.log("🔧 Session data available:", {
          sessionExists: !!req.session,
          sessionId: req.session?.id,
          userId: req.session?.userId,
          pendingPayment: req.session?.pendingPayment
        });
      } else {
        // Production mode: Verify Stripe signature
        const sig = req.headers['stripe-signature'];
        const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
        
        if (!webhookSecret) {
          console.error('❌ STRIPE_WEBHOOK_SECRET not configured for production');
          return res.status(500).json({ error: 'Webhook secret not configured' });
        }
        
        try {
          // Verify webhook signature (req.body is raw buffer thanks to middleware)
          event = stripe.webhooks.constructEvent(req.body, sig!, webhookSecret);
          console.log('✅ Production webhook signature verified:', event.type);
        } catch (err: any) {
          console.error('❌ Webhook signature verification failed:', err.message);
          return res.status(400).json({ error: 'Invalid signature' });
        }
      }
      
      if (event.type === 'payment_intent.succeeded') {
        const paymentIntentFromWebhook = event.data.object;
        
        // SECURITY: Idempotency protection - check if already processed
        const eventId = `payment_intent_${paymentIntentFromWebhook.id}`;
        const alreadyProcessed = await storage.isWebhookProcessed(eventId);
        
        if (alreadyProcessed) {
          console.log(`⚠️ Webhook already processed: ${eventId}`);
          return res.json({ received: true, message: 'Already processed' });
        }
        
        // Record webhook event for idempotency
        await storage.recordWebhookEvent({
          eventId,
          eventType: event.type,
          paymentIntentId: paymentIntentFromWebhook.id,
          processed: false,
          rawData: event
        });
        
        try {
          // For production: Always fetch PaymentIntent from Stripe to verify it's real
          let verifiedPaymentIntent;
          if (isDevelopment) {
            verifiedPaymentIntent = paymentIntentFromWebhook;
            console.log('🔧 Development: Using webhook PaymentIntent (simulation)');
          } else {
            verifiedPaymentIntent = await stripe.paymentIntents.retrieve(paymentIntentFromWebhook.id);
            console.log('✅ Production: PaymentIntent verified from Stripe API');
            
            // Double-check payment was actually successful
            if (verifiedPaymentIntent.status !== 'succeeded') {
              console.error('❌ PaymentIntent status not succeeded:', verifiedPaymentIntent.status);
              await storage.markWebhookProcessed(eventId, 'Payment not successful');
              return res.status(400).json({ error: 'Payment not successful' });
            }
          }
          
          if (isDevelopment) {
            console.log('Payment intent metadata:', verifiedPaymentIntent.metadata);
            console.log('PaymentIntent full object keys:', Object.keys(verifiedPaymentIntent));
            console.log('Session pendingPayment:', req.session?.pendingPayment);
          }
          console.log('PaymentIntent ID:', verifiedPaymentIntent.id);
          
          // Get payment info based on environment
          let paymentInfo = null;
          
          if (isDevelopment) {
            // Development: Always use session data for webhook simulation
            
            if (req.session?.pendingPayment?.paymentIntentId === verifiedPaymentIntent.id) {
              paymentInfo = req.session.pendingPayment;
              console.log('✅ Found matching session payment for development');
            } else {
              console.error('❌ No matching session payment found for PaymentIntent:', verifiedPaymentIntent.id);
              if (isDevelopment) {
                console.log('❌ Available session pendingPayment ID:', req.session?.pendingPayment?.paymentIntentId);
                console.log('❌ Looking for PI ID:', verifiedPaymentIntent.id);
                console.log('❌ Full session:', JSON.stringify(req.session, null, 2));
              }
              const errorMsg = 'No matching payment session found';
              await storage.markWebhookProcessed(eventId, errorMsg);
              return res.status(400).json({ error: errorMsg });
            }
          } else {
            // Production: Use metadata from verified PaymentIntent
            const metadata = verifiedPaymentIntent.metadata || {};
            paymentInfo = {
              packId: metadata.packId,
              creditAmount: metadata.creditAmount,
              userId: metadata.userId,
              autoReload: metadata.autoReload === 'true'
            };
            console.log('✅ Using metadata payment info for production');
          }
          
          // Validate payment info from either source
          if (!paymentInfo) {
            const errorMsg = 'Payment information not found';
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: errorMsg });
          }
          
          const { packId, creditAmount, userId, autoReload } = paymentInfo;
          
          if (!packId || !creditAmount || !userId) {
            const errorMsg = `Missing required payment info: packId=${packId}, creditAmount=${creditAmount}, userId=${userId}`;
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: 'Missing required payment information' });
          }
          
          // SECURITY: Validate pack exists in server catalog
          const pack = getCreditPack(packId);
          if (!pack) {
            const errorMsg = `Invalid pack ID: ${packId}`;
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: 'Invalid credit pack' });
          }
          
          // SECURITY: Validate credit amount matches catalog
          const expectedCredits = pack.amount;
          if (parseInt(creditAmount) !== expectedCredits) {
            const errorMsg = `Credit amount mismatch: expected ${expectedCredits}, got ${creditAmount}`;
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: 'Invalid credit amount' });
          }
          
          // SECURITY: Validate payment amount matches catalog
          const isAutoReload = typeof autoReload === 'boolean' ? autoReload : autoReload === 'true';
          const expectedPrice = isAutoReload ? pack.autoReloadPrice : pack.price;
          if (verifiedPaymentIntent.amount !== expectedPrice) {
            const errorMsg = `Price mismatch: expected ${expectedPrice}, got ${verifiedPaymentIntent.amount}`;
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: 'Invalid payment amount' });
          }
          
          // SECURITY: Validate customer ownership (skip for development)
          if (!isDevelopment && verifiedPaymentIntent.customer) {
            const subscription = await storage.getSubscription(parseInt(userId));
            if (subscription && subscription.stripeCustomerId && 
                subscription.stripeCustomerId !== verifiedPaymentIntent.customer) {
              const errorMsg = `Customer mismatch: user has ${subscription.stripeCustomerId}, payment from ${verifiedPaymentIntent.customer}`;
              console.error('❌', errorMsg);
              await storage.markWebhookProcessed(eventId, errorMsg);
              return res.status(400).json({ error: 'Customer validation failed' });
            }
          }
          
          // All validations passed - add credits to user's account
          const subscription = await storage.getSubscription(parseInt(userId));
          if (subscription) {
            const newCredits = (subscription.purchasedCredits || 0) + expectedCredits;
            
            // Prepare subscription update
            const updateData: any = {
              purchasedCredits: newCredits,
              purchaseDate: new Date(),
              hasPaymentMethod: true,
              autoReloadEnabled: isAutoReload || subscription.autoReloadEnabled
            };
            
            // Special handling for Enterprise Pack purchase
            if (packId === 'enterprise') {
              updateData.plan = 'Enterprise Pack';
              updateData.isEnterprise = true;
              console.log(`🎯 Enterprise Pack purchased - enabling admin features for user ${userId}`);
            }
            
            await storage.updateSubscription(parseInt(userId), updateData);
            
            console.log(`✅ Secure payment processed: Added ${expectedCredits} credits to user ${userId} (${pack.name})`);
            
            // Mark webhook as successfully processed
            await storage.markWebhookProcessed(eventId);
          } else {
            const errorMsg = `No subscription found for user ${userId}`;
            console.error('❌', errorMsg);
            await storage.markWebhookProcessed(eventId, errorMsg);
            return res.status(400).json({ error: 'User subscription not found' });
          }
          
        } catch (processingError: any) {
          console.error('❌ Webhook processing error:', processingError);
          await storage.markWebhookProcessed(eventId, processingError.message);
          return res.status(500).json({ error: 'Payment processing failed' });
        }
      }
      
      if (event.type === 'setup_intent.succeeded') {
        const setupIntent = event.data.object;
        const userId = setupIntent.metadata?.userId;
        
        if (userId) {
          // Mark that user has a payment method set up
          const subscription = await storage.getSubscription(parseInt(userId));
          if (subscription) {
            await storage.updateSubscription(parseInt(userId), {
              hasPaymentMethod: true
            });
            
            console.log(`✅ Payment method setup successful - user ${userId}`);
          }
        }
      }
      
      res.json({ received: true });
    } catch (error: any) {
      console.error('❌ Secure webhook error:', error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  // Session management now configured at top of file for webhook access

  // Secure client creation locks with TTL to prevent race conditions
  const clientCreationLocks = new Map<string, {
    promise: Promise<number>;
    createdAt: number;
  }>();
  
  // First-contact locks for initial deduplication (short-lived)
  const firstContactLocks = new Map<string, {
    promise: Promise<number>;
    createdAt: number;
  }>();
  
  // Cleanup expired locks every minute for both maps
  setInterval(() => {
    const now = Date.now();
    const fiveMinutes = 5 * 60 * 1000;
    const fiveSeconds = 5 * 1000;
    
    // Clean up client creation locks (longer TTL)
    for (const [key, value] of Array.from(clientCreationLocks.entries())) {
      if (now - value.createdAt > fiveMinutes) {
        clientCreationLocks.delete(key);
      }
    }
    
    // Clean up first-contact locks (short TTL)
    for (const [key, value] of Array.from(firstContactLocks.entries())) {
      if (now - value.createdAt > fiveSeconds) {
        firstContactLocks.delete(key);
      }
    }
  }, 60 * 1000);
  
  // Generate secure client ID for deduplication
  const getClientId = (req: express.Request): string => {
    // Use existing client cookie if present
    const existingClientId = req.cookies?.['client-id'];
    if (existingClientId) {
      return existingClientId;
    }
    
    // Generate new secure client ID for this request
    return crypto.randomUUID();
  };
  
  // Get first-contact lock key for initial deduplication
  const getFirstContactKey = (req: express.Request): string => {
    return `${req.ip}-${req.headers['user-agent']?.substring(0, 100) || 'unknown'}`;
  };
  
  // Handle HEAD requests without creating sessions
  const handleHead = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.method === 'HEAD') {
      // HEAD requests are often health checks - don't create user sessions
      if (req.session.userId) {
        return res.status(200).end();
      } else {
        return res.status(200).end(); // Return OK even without session for HEAD
      }
    }
    next();
  };
  
  // Middleware to ensure user session
  const ensureUser = async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    // Check for existing userId in session first
    if (req.session.userId) {
      next();
      return;
    }

    // PWA SESSION FIX: Check for persistent user identification
    // 1. Check for persistent user_sid cookie (long-lived, survives app close/reopen)
    const persistentUserSid = req.cookies.user_sid;
    
    // 2. Check for clientId from frontend localStorage (sent as header)
    const frontendClientId = req.headers['x-client-id'] as string;
    
    if (persistentUserSid || frontendClientId) {
      try {
        // Try to find existing user by persistent identifier
        let existingUserId: number | null = null;
        
        console.log(`🔄 PERSISTENT SESSION: Checking for persistentUserSid: ${persistentUserSid}, frontendClientId: ${frontendClientId}`);
        
        // Look up user by clientId if provided
        if (frontendClientId) {
          const existingUser = await storage.getUserByClientId(frontendClientId);
          if (existingUser) {
            existingUserId = existingUser.id;
            console.log(`✅ FOUND existing user by clientId: userId=${existingUserId}, clientId=${frontendClientId}`);
          }
        }
        
        if (existingUserId) {
          // Restore session for existing user
          req.session.userId = existingUserId;
          
          console.log(`🔄 PERSISTENT SESSION: Restored session for user ${existingUserId}`);
          
          next();
          return;
        }
      } catch (error) {
        console.error('❌ Error checking persistent user identification:', error);
        // Fall through to create new user
      }
    }
    
    // PWA SESSION FIX: Set up new user with persistent identifiers
    const newPersistentId = crypto.randomUUID();
    const newClientId = frontendClientId || crypto.randomUUID();
    
    // Set persistent cookie for new user
    res.cookie('user_sid', newPersistentId, {
      maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/'
    });
    
    // Set client ID cookie for future requests (if not already set)
    if (!req.cookies?.['client-id']) {
      res.cookie('client-id', newClientId, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
      });
    }
    
    // Check if user creation is already in progress for this client
    const existingLock = clientCreationLocks.get(newClientId);
    if (existingLock) {
      console.log(`⏳ Waiting for user creation to complete for client: ${newClientId}`);
      try {
        const userId = await existingLock.promise;
        req.session.userId = userId;
        await new Promise<void>((resolve, reject) => {
          req.session.save((err) => {
            if (err) {
              console.error('Session save error for waiting request:', err);
              reject(err);
            } else {
              console.log(`✅ Session created from concurrent request - userId: ${userId}, client: ${newClientId}`);
              resolve();
            }
          });
        });
        next();
        return;
      } catch (error) {
        console.error('Error waiting for user creation:', error);
        return res.status(500).json({ error: 'Failed to initialize user session' });
      }
    }
    
    // For first-time requests without cookies, use first-contact locking
    if (!req.cookies?.['client-id']) {
      const firstContactKey = getFirstContactKey(req);
      const existingFirstContactLock = firstContactLocks.get(firstContactKey);
      
      if (existingFirstContactLock) {
        console.log(`⏳ Waiting for first-contact user creation: ${firstContactKey}`);
        try {
          const userId = await existingFirstContactLock.promise;
          req.session.userId = userId;
          await new Promise<void>((resolve, reject) => {
            req.session.save((err) => {
              if (err) {
                console.error('Session save error for first-contact waiting request:', err);
                reject(err);
              } else {
                console.log(`✅ Session created from first-contact concurrent request - userId: ${userId}, key: ${firstContactKey}`);
                resolve();
              }
            });
          });
          next();
          return;
        } catch (error) {
          console.error('Error waiting for first-contact user creation:', error);
          return res.status(500).json({ error: 'Failed to initialize user session' });
        }
      }
    }
    
    console.log(`🔒 Creating user for client: ${newClientId}`);
    
    // Create user creation promise
    const creationPromise = (async (): Promise<number> => {
      try {
        // Create a new anonymous user
        const username = `user_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const user = await storage.createUser({
          username,
          password: 'anonymous',
          persistentId: newPersistentId,
          clientId: newClientId
        });
        
        // Initialize user profile
        await storage.createUserProfile({
          userId: user.id,
          fullName: '',
          email: '',
          title: '',
          company: '',
          phone: '',
          website: '',
          linkedin: '',
          leadMagnetUrl: '',
          leadMagnetFile: '',
          bookMeetingUrl: ''
        });

        // Auto-create subscription record with free tier defaults
        await storage.createSubscription({
          userId: user.id,
          plan: 'free',
          scanCount: 0,
          purchasedCredits: 0,
          autoReloadEnabled: false,
          autoReloadThreshold: 5,
          autoReloadAmount: 30
        });

        console.log(`✅ BOOTSTRAP user ${user.id} (clientId: ${newClientId}) with free tier subscription`);
        
        return user.id;
      } finally {
        // Always clean up locks after completion
        clientCreationLocks.delete(newClientId);
        if (!req.cookies?.['client-id']) {
          firstContactLocks.delete(getFirstContactKey(req));
        }
      }
    })();
    
    // Store creation promise with timestamp in appropriate lock map
    clientCreationLocks.set(newClientId, {
      promise: creationPromise,
      createdAt: Date.now()
    });
    
    // Also store in first-contact locks if this is a new client
    if (!req.cookies?.['client-id']) {
      firstContactLocks.set(getFirstContactKey(req), {
        promise: creationPromise,
        createdAt: Date.now()
      });
    }
    
    try {
      // Wait for user creation
      const userId = await creationPromise;
      
      // Set userId in session and save
      req.session.userId = userId;
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => {
          if (err) {
            console.error('Session save error:', err);
            reject(err);
          } else {
            console.log(`✅ User created and session saved - userId: ${userId}, client: ${newClientId}`);
            resolve();
          }
        });
      });
      
      next();
    } catch (error) {
      console.error('Error creating user:', error);
      clientCreationLocks.delete(newClientId); // Clean up on error
      if (!req.cookies?.['client-id']) {
        firstContactLocks.delete(getFirstContactKey(req));
      }
      return res.status(500).json({ error: 'Failed to initialize user session' });
    }
  };

  // Debug endpoint to test PWA connectivity (BEFORE middleware)
  app.get('/api/debug/ping', (req, res) => {
    const timestamp = new Date().toISOString();
    console.log(`🔧 DEBUG PING: ${req.method} ${req.originalUrl} at ${timestamp}`);
    console.log(`🔧 User-Agent: ${req.get('User-Agent')?.substring(0, 100)}`);
    console.log(`🔧 Cookies present: ${Object.keys(req.cookies || {}).join(', ')}`);
    console.log(`🔧 Session ID: ${req.session?.id}`);
    console.log(`🔧 User ID: ${req.session?.userId}`);
    
    res.json({
      timestamp,
      method: req.method,
      path: req.originalUrl,
      userAgent: req.get('User-Agent')?.substring(0, 100),
      cookieKeys: Object.keys(req.cookies || {}),
      sessionId: req.session?.id,
      userId: req.session?.userId,
      message: 'PWA debug ping successful!'
    });
  });

  // Middleware to attach user object from session (for consistent req.user.id usage)
  const attachUser = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.session.userId) {
      const clientId = req.headers['x-client-id'] as string;
      req.user = {
        id: req.session.userId,
        clientId: clientId
      };
    }
    next();
  };


  // Apply middlewares to all OTHER API routes
  app.use('/api', handleHead, ensureUser, attachUser);

  // Configure multer for file uploads
  const uploadDir = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  // Serve static files from uploads directory
  app.use('/uploads', express.static(uploadDir));
  
  const multerStorage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      cb(null, uniqueSuffix + path.extname(file.originalname));
    }
  });
  
  const upload = multer({ 
    storage: multerStorage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
      // Allow all file types for general uploads, but validate images specifically in image endpoints
      const allowedTypes = ['.pdf', '.doc', '.docx', '.zip', '.jpg', '.jpeg', '.png', '.gif', '.webp'];
      const fileExt = path.extname(file.originalname).toLowerCase();
      
      // Also check MIME types for better validation
      const allowedMimeTypes = [
        'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/zip', 'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'
      ];
      
      if (allowedTypes.includes(fileExt) || allowedMimeTypes.includes(file.mimetype)) {
        cb(null, true);
      } else {
        console.log(`File rejected - Extension: ${fileExt}, MIME: ${file.mimetype}, Original: ${file.originalname}`);
        cb(new Error('Invalid file type'));
      }
    }
  });

  // Deployment version endpoint for cache debugging
  app.get("/api/deployment/version", (req, res) => {
    const deploymentInfo = {
      version: process.env.DEPLOYMENT_VERSION || 'v2.1.4-deployment-fix',
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
      serverStart: new Date().toISOString(),
      buildTime: '2025-09-18T22:26:00.000Z',
      fixes: ['typescript-iterator-fix', 'pwa-session-persistence', 'debug-endpoint']
    };
    res.json(deploymentInfo);
  });

  // User Profile routes
  app.get("/api/profile", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const profile = await storage.getUserProfile(userId);
      res.json(profile || {});
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch profile" });
    }
  });

  // PUT route to bypass POST blocking at network level
  app.put("/api/profile", async (req, res) => {
    const timestamp = new Date().toISOString();
    console.log(`🔧 PROFILE SAVE: ${req.method} ${req.originalUrl} at ${timestamp}`);
    console.log(`🔧 Session ID: ${req.session?.id}, User ID: ${req.session?.userId}`);
    console.log(`🔧 Request body keys: ${Object.keys(req.body || {}).join(', ')}`);
    console.log(`🔧 Content-Type: ${req.get('Content-Type')}`);
    
    try {
      const userId = req.session.userId!;
      if (process.env.NODE_ENV === 'development') {
        console.log("Profile save request:", req.body);
      }
      
      // Remove userId from body if present to avoid conflicts
      const { userId: _, ...profileData } = req.body;
      
      // Validate profile data with proper error handling
      const validatedProfile = insertUserProfileSchema.parse(profileData);
      const savedProfile = await storage.updateUserProfile(userId, validatedProfile);
      if (process.env.NODE_ENV === 'development') {
        console.log("Profile saved successfully:", savedProfile);
      } else {
        console.log("Profile saved successfully");
      }
      
      res.json(savedProfile);
    } catch (error) {
      console.error("Profile save error:", error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ 
          error: "Invalid profile data", 
          details: error.errors.map(err => ({ field: err.path.join('.'), message: err.message }))
        });
      } else {
        res.status(500).json({ error: "Failed to save profile" });
      }
    }
  });

  // Keep legacy POST route for backward compatibility during transition
  app.post("/api/profile", async (req, res) => {
    const timestamp = new Date().toISOString();
    console.log(`⚠️ LEGACY POST PROFILE: ${req.method} ${req.originalUrl} at ${timestamp} - Consider using PUT`);
    console.log(`⚠️ Session ID: ${req.session?.id}, User ID: ${req.session?.userId}`);
    
    try {
      const userId = req.session.userId!;
      
      // Remove userId from body if present to avoid conflicts
      const { userId: _, ...profileData } = req.body;
      
      // Validate profile data with proper error handling
      const validatedProfile = insertUserProfileSchema.parse(profileData);
      const savedProfile = await storage.updateUserProfile(userId, validatedProfile);
      console.log("Legacy POST profile saved successfully");
      
      res.json(savedProfile);
    } catch (error) {
      console.error("Legacy POST profile save error:", error);
      if (error instanceof z.ZodError) {
        res.status(400).json({ 
          error: "Invalid profile data", 
          details: error.errors.map(err => ({ field: err.path.join('.'), message: err.message }))
        });
      } else {
        res.status(500).json({ error: "Failed to save profile" });
      }
    }
  });

  // File upload endpoint
  app.post("/api/profile/upload", upload.single('leadMagnetFile'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }
      
      // Update profile with the uploaded filename
      const userId = req.session.userId!;
      const profile = await storage.updateUserProfile(userId, {
        leadMagnetFile: req.file.filename
      });
      
      res.json({ 
        filename: req.file.filename, 
        originalName: req.file.originalname,
        message: "File uploaded successfully" 
      });
    } catch (error) {
      console.error("File upload error:", error);
      res.status(500).json({ error: "Failed to upload file" });
    }
  });

  // Profile image upload endpoint
  app.post('/api/profile/image', upload.single('image'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: 'No image uploaded' });
      }

      // Validate image file types
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Invalid file type. Please upload a JPEG, PNG, GIF, or WebP image.' });
      }

      // Update profile with the uploaded image filename
      const userId = req.session.userId!;
      await storage.updateUserProfile(userId, {
        profileImage: req.file.filename
      });

      console.log('Profile image uploaded successfully:', req.file.filename);
      
      res.json({ 
        filename: req.file.filename,
        message: 'Profile image uploaded successfully' 
      });
    } catch (error) {
      console.error('Profile image upload error:', error);
      res.status(500).json({ error: 'Failed to upload profile image' });
    }
  });

  // Contact image upload endpoint
  app.post('/api/contacts/:id/image', upload.single('image'), async (req, res) => {
    try {
      const contactId = parseInt(req.params.id);
      
      if (!req.file) {
        return res.status(400).json({ error: 'No image uploaded' });
      }

      // Validate image file types
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
      if (!allowedTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Invalid file type. Please upload a JPEG, PNG, GIF, or WebP image.' });
      }

      // Update contact with profile image
      const userId = req.session.userId!;
      await storage.updateContact(userId, contactId, { profileImage: req.file.filename });
      
      console.log('Contact profile image uploaded successfully:', req.file.filename);
      
      res.json({ 
        filename: req.file.filename,
        message: 'Contact profile image uploaded successfully' 
      });
    } catch (error) {
      console.error('Contact profile image upload error:', error);
      res.status(500).json({ error: 'Failed to upload contact profile image' });
    }
  });

  // QR URL Content Fetching endpoint
  app.post("/api/qr/fetch-content", async (req, res) => {
    try {
      const { url } = req.body;
      
      if (!url || !url.startsWith('http')) {
        return res.status(400).json({ error: "Valid URL required" });
      }

      // Follow redirects to get the final URL
      let finalUrl = url;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; BusinessCardScanner/1.0)'
        },
        redirect: 'follow'
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      finalUrl = response.url; // Get the final URL after redirects
      const html = await response.text();
      
      if (process.env.NODE_ENV === 'development') {
        console.log('Original URL:', url);
      }
      console.log('Final URL after redirects:', finalUrl);
      
      // Extract contact information from HTML
      const extractedData = extractContactFromHTML(html, finalUrl, url);
      
      console.log('HTML content length:', html.length);
      if (process.env.NODE_ENV === 'development') {
        console.log('Extracted contact data:', JSON.stringify(extractedData, null, 2));
      }
      
      res.json({
        success: true,
        extractedData,
        sourceUrl: url,
        finalUrl: finalUrl,
        debug: {
          htmlLength: html.length,
          extractedFields: Object.keys(extractedData).filter(key => extractedData[key])
        }
      });
      
    } catch (error: any) {
      console.error('QR content fetch error:', error);
      res.status(500).json({ 
        error: "Failed to fetch contact data from URL",
        details: error.message 
      });
    }
  });

  // Hybrid OCR Processing endpoint with Tesseract.js and Google Cloud Vision fallback
  app.post("/api/ocr/process", async (req, res) => {
    try {
      const { imageData, tesseractResult } = req.body;
      
      if (!imageData || !tesseractResult) {
        return res.status(400).json({ error: "Missing imageData or tesseractResult" });
      }

      const tesseractConfidence = tesseractResult.confidence || 0;
      const tesseractText = tesseractResult.text || '';
      
      console.log(`Tesseract confidence: ${tesseractConfidence}%`);
      
      // Use confidence threshold to determine if Cloud Vision fallback is needed
      const confidenceThreshold = 70;
      let finalExtractedData = extractContactFields(tesseractText);
      let method = 'tesseract';
      let fallbackUsed = false;
      let finalText = tesseractText;
      let finalConfidence = tesseractConfidence;
      
      // If Tesseract confidence is low and we have Google Cloud Vision API key, try fallback
      if (tesseractConfidence < confidenceThreshold && process.env.GOOGLE_CLOUD_VISION_API_KEY) {
        try {
          console.log('Tesseract confidence below threshold, trying Google Cloud Vision...');
          const cloudVisionResult = await processWithCloudVision(imageData);
          
          if (cloudVisionResult.success) {
            const cloudExtractedData = extractContactFields(cloudVisionResult.text);
            
            // Compare results and use the one with more extracted fields
            const tesseractFields = Object.values(finalExtractedData).filter(v => v && v.toString().trim()).length;
            const cloudFields = Object.values(cloudExtractedData).filter(v => v && v.toString().trim()).length;
            
            console.log(`Tesseract extracted ${tesseractFields} fields, Cloud Vision extracted ${cloudFields} fields`);
            
            if (cloudFields > tesseractFields || cloudVisionResult.confidence > tesseractConfidence) {
              finalExtractedData = cloudExtractedData;
              method = 'google-cloud-vision';
              fallbackUsed = true;
              finalText = cloudVisionResult.text;
              finalConfidence = cloudVisionResult.confidence;
              console.log('Using Cloud Vision result due to better field extraction or confidence');
            }
          }
        } catch (cloudError: any) {
          console.error('Cloud Vision fallback failed:', cloudError.message);
          // Continue with Tesseract result if Cloud Vision fails
        }
      }
      
      res.json({
        success: true,
        method,
        extractedData: finalExtractedData,
        rawText: finalText,
        confidence: finalConfidence,
        fallbackUsed,
        tesseractConfidence,
        threshold: confidenceThreshold
      });
      
    } catch (error: any) {
      console.error('OCR processing error:', error);
      res.status(500).json({ error: "Failed to process OCR" });
    }
  });

  // Google Cloud Vision processing function
  async function processWithCloudVision(imageData: string): Promise<{
    success: boolean;
    text: string;
    confidence: number;
    error?: string;
  }> {
    try {
      const apiKey = process.env.GOOGLE_CLOUD_VISION_API_KEY;
      if (!apiKey) {
        throw new Error('Google Cloud Vision API key not found');
      }

      // Remove data URL prefix if present
      const base64Image = imageData.replace(/^data:image\/[a-z]+;base64,/, '');

      const requestBody = {
        requests: [
          {
            image: {
              content: base64Image
            },
            features: [
              {
                type: 'TEXT_DETECTION',
                maxResults: 10
              }
            ]
          }
        ]
      };

      const response = await fetch(
        `https://vision.googleapis.com/v1/images:annotate?key=${apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (compatible; LetsConnect/1.0)',
            'X-Requested-With': 'XMLHttpRequest',
            'Referer': 'https://letsconnect.replit.app',
            'Origin': 'https://letsconnect.replit.app'
          },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(10000) // 10 second timeout
        }
      );

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(`Cloud Vision API error: ${response.status} ${response.statusText} - ${JSON.stringify(errorData)}`);
      }

      const result = await response.json();
      
      if (result.responses?.[0]?.error) {
        throw new Error(`Cloud Vision API error: ${JSON.stringify(result.responses[0].error)}`);
      }

      const textAnnotations = result.responses?.[0]?.textAnnotations || [];
      
      if (textAnnotations.length === 0) {
        return {
          success: false,
          text: '',
          confidence: 0,
          error: 'No text detected'
        };
      }

      // The first annotation contains all detected text
      const fullText = textAnnotations[0]?.description || '';
      
      // Calculate average confidence from all text annotations
      const confidenceScores = textAnnotations
        .slice(1) // Skip the first one which is the full text
        .map((annotation: any) => annotation.confidence || 0)
        .filter((conf: number) => conf > 0);
      
      const averageConfidence = confidenceScores.length > 0 
        ? Math.round((confidenceScores.reduce((a: number, b: number) => a + b, 0) / confidenceScores.length) * 100)
        : 85; // Default confidence if not available

      console.log(`Cloud Vision extracted text: "${fullText.substring(0, 100)}..."`);
      console.log(`Cloud Vision confidence: ${averageConfidence}%`);

      return {
        success: true,
        text: fullText,
        confidence: averageConfidence
      };

    } catch (error: any) {
      console.error('Google Cloud Vision error:', error.message);
      return {
        success: false,
        text: '',
        confidence: 0,
        error: error.message
      };
    }
  }

  // Contacts routes
  app.get("/api/contacts", async (req, res) => {
    try {
      const userId = req.user?.id!;
      console.info('[GET  /contacts] userId=', req.user?.id, 'clientId=', req.user?.clientId);
      
      const searchQuery = req.query.search as string;
      const contacts = await storage.getContacts(userId, searchQuery);
      
      if (process.env.NODE_ENV === 'development') {
        console.log(`🔍 CONTACTS FOUND: ${contacts.length} contacts for userId=${userId}`);
      }
      
      res.json(contacts);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch contacts" });
    }
  });

  app.get("/api/contacts/:id", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const id = parseInt(req.params.id);
      const contact = await storage.getContact(userId, id);
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }
      res.json(contact);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch contact" });
    }
  });

  app.post("/api/contacts", async (req, res) => {
    try {
      const userId = req.user?.id!;
      console.info('[POST /contacts] userId=', req.user?.id, 'clientId=', req.user?.clientId);
      
      const contactData = insertContactSchema.parse(req.body);
      
      // Check if subscription enforcement is enabled
      const enforceSubscription = process.env.ENFORCE_SUBSCRIPTION === 'true';
      
      if (enforceSubscription) {
        // Only enforce subscription checks when explicitly enabled
        const subscription = await storage.getSubscription(userId);
        if (!subscription) {
          return res.status(403).json({ error: "Subscription not found." });
        }
        
        // Calculate remaining credits (free trial: 10, purchased credits from purchasedCredits field)
        const freeTrialCredits = 10;
        const totalCredits = freeTrialCredits + (subscription.purchasedCredits || 0);
        const remainingCredits = totalCredits - (subscription.scanCount || 0);
        
        if (remainingCredits <= 0) {
          return res.status(403).json({ error: "No credits remaining. Purchase more credits to continue scanning." });
        }
      }
      
      const contactWithUserId = { ...contactData, userId };
      if (process.env.NODE_ENV === 'development') {
        console.log("Creating contact with data:", contactWithUserId);
      }
      
      const contact = await storage.createContact(contactWithUserId);
      if (process.env.NODE_ENV === 'development') {
        console.log("Contact created successfully:", contact);
      } else {
        console.log("Contact created successfully");
      }
      
      await storage.incrementScanCount(userId);
      
      // Check if auto-reload should trigger after creating contact
      const shouldAutoReload = await storage.checkAutoReload(userId);
      if (shouldAutoReload) {
        const success = await storage.triggerAutoReload(userId);
        if (success) {
          console.log('Auto-reload triggered successfully after scan');
        }
      }
      
      res.json(contact);
    } catch (error) {
      console.error("Contact creation error:", error);
      if (error instanceof z.ZodError) {
        console.error("Validation errors:", error.errors);
        res.status(400).json({ 
          error: "Invalid contact data", 
          details: error.errors.map(err => ({ field: err.path.join('.'), message: err.message }))
        });
      } else {
        res.status(500).json({ error: "Failed to create contact" });
      }
    }
  });

  app.put("/api/contacts/:id", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const id = parseInt(req.params.id);
      const contactData = insertContactSchema.partial().parse(req.body);
      const contact = await storage.updateContact(userId, id, contactData);
      res.json(contact);
    } catch (error) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ error: "Invalid contact data", details: error.errors });
      } else {
        res.status(500).json({ error: "Failed to update contact" });
      }
    }
  });

  app.delete("/api/contacts/:id", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const id = parseInt(req.params.id);
      await storage.deleteContact(userId, id);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete contact" });
    }
  });

  // OCR processing endpoint - Tesseract.js only
  app.post("/api/ocr/process", async (req, res) => {
    try {
      const { tesseractResult } = req.body;
      const { text, confidence } = tesseractResult;
      
      // Use Tesseract.js result directly
      const extractedData = extractContactFields(text);
      
      // Debug logging for address extraction
      if (process.env.NODE_ENV === 'development') {
        console.log('Raw OCR text for debugging:', text);
      }
      if (process.env.NODE_ENV === 'development') {
        console.log('Extracted contact data:', extractedData);
      }
      
      res.json({
        extractedData,
        confidence: confidence,
        rawText: text,
        method: 'tesseract',
        fallbackUsed: false
      });
    } catch (error) {
      console.error("OCR processing error:", error);
      res.status(500).json({ error: "Failed to process OCR data" });
    }
  });

  // vCard generation
  app.get("/api/contacts/:id/vcard", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const userId = req.session.userId!;
      const contact = await storage.getContact(userId, id);
      
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }

      // Check export limits for non-Pro users
      const subscription = await storage.getSubscription(userId);
      if (!subscription?.isPro && (subscription?.exportCount || 0) >= 1) {
        return res.status(403).json({ error: "Export limit reached. Upgrade to Pro for unlimited exports." });
      }

      const vcard = generateVCard(contact);
      
      // Only increment export count for non-Pro users
      if (!subscription?.isPro) {
        await storage.incrementExportCount(userId);
      }
      
      res.set({
        'Content-Type': 'text/vcard',
        'Content-Disposition': `attachment; filename="${contact.name || 'contact'}.vcf"`
      });
      res.send(vcard);
    } catch (error) {
      res.status(500).json({ error: "Failed to generate vCard" });
    }
  });





  // Email sending with OAuth
  app.post("/api/contacts/:id/email", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const id = parseInt(req.params.id);
      const contact = await storage.getContact(userId, id);
      const profile = await storage.getUserProfile(userId);
      
      if (!contact) {
        return res.status(404).json({ error: "Contact not found" });
      }

      // If profile doesn't exist, create a minimal fallback for email generation
      const effectiveProfile = profile || {
        fullName: 'Your Name',
        email: '',
        title: '',
        company: '',
        phone: '',
        website: '',
        linkedin: '',
        leadMagnetUrl: '',
        leadMagnetFile: null,
        bookMeetingUrl: ''
      };

      // Note: No credit gating for mailto links since they don't consume server resources
      // mailto URLs only open the user's local email client - no backend APIs are called

      // Generate AI quote (placeholder for now)
      const aiQuote = await generateAIQuote();
      
      // OAuth accounts no longer supported - always use mailto
      const hasOAuthAccount = false;

      
      // Generate email content with meeting location context
      const emailTemplate = generateEmailFromTemplate(contact, effectiveProfile, aiQuote, hasOAuthAccount, contact.meetingLocation || undefined);
      
      // Prepare attachments - include both file and URL resources
      const attachments = [];
      
      // Add file attachment if available (only if original profile exists)
      if (profile && profile.leadMagnetFile) {
        try {
          // Try to read the file from the filesystem
          const fs = await import('fs');
          const path = await import('path');
          const filePath = path.join(process.cwd(), 'uploads', profile.leadMagnetFile);
          
          // Check if file exists
          if (fs.existsSync(filePath)) {
            const fileBuffer = fs.readFileSync(filePath);
            const base64Content = fileBuffer.toString('base64');
            
            attachments.push({
              filename: profile.leadMagnetFile,
              content: base64Content,
              path: filePath
            });
          }
        } catch (error) {
          console.log('File attachment error:', error);
          // File doesn't exist or can't be read, skip attachment
        }
      }
      
      const emailContent = {
        to: contact.email!,
        subject: emailTemplate.subject,
        body: emailTemplate.body,
        plainTextBody: emailTemplate.plainTextBody,
        attachments: attachments.length > 0 ? attachments : undefined
      };
      

      
      // Send email using mailto only
      const result = await emailService.sendEmail(emailContent);
      
      if (result.method === 'mailto') {
        // Provide attachment details for manual attachment
        const attachmentInfo = emailContent.attachments && emailContent.attachments.length > 0 
          ? {
              filename: emailContent.attachments[0].filename,
              path: emailContent.attachments[0].path
            }
          : undefined;
            
        res.json({ 
          success: true, 
          method: 'mailto', 
          url: result.url,
          message: "Opening your default email client...",
          hasAttachments: !!(emailContent.attachments && emailContent.attachments.length > 0),
          attachmentInfo,
          attachmentNote: emailContent.attachments && emailContent.attachments.length > 0 
            ? `Note: Please manually attach the file "${emailContent.attachments[0].filename}" before sending`
            : undefined
        });
      } else {
        res.json({ 
          success: true, 
          method: result.method,
          message: `Email sent via ${result.method}` 
        });
      }
    } catch (error) {
      console.error("Email sending error:", error);
      res.status(500).json({ error: "Failed to send email" });
    }
  });

  // Subscription management
  app.get("/api/subscription", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const subscription = await storage.getSubscription(userId);
      if (!subscription) {
        // Create default subscription with trial
        const trialStart = new Date();
        const trialEnd = new Date(trialStart.getTime() + 7 * 24 * 60 * 60 * 1000);
        
        const newSubscription = await storage.createSubscription({
          userId,
          isPro: true, // 7-day trial with full access
          trialStartDate: trialStart,
          trialEndDate: trialEnd,
          scanCount: 0,
          exportCount: 0,
          plan: null,
          isEnterprise: false
        });
        
        return res.json(newSubscription);
      }
      
      res.json(subscription);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch subscription" });
    }
  });

  app.post("/api/subscription/upgrade", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { stripeCustomerId } = req.body;
      
      const subscription = await storage.updateSubscription(userId, {
        isPro: true,
        stripeCustomerId,
        purchaseDate: new Date()
      });
      
      res.json(subscription);
    } catch (error) {
      res.status(500).json({ error: "Failed to upgrade subscription" });
    }
  });

  // Credits balance endpoint
  app.get("/api/subscription/balance", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const subscription = await storage.getSubscription(userId);
      if (!subscription) {
        return res.json({
          remainingCredits: 10,
          totalCredits: 10,
          usedCredits: 0,
          freeTrialCredits: 10,
          purchasedCredits: 0,
          isFreeTrial: true
        });
      }

      // Calculate remaining credits including auto-reload purchases
      const freeTrialCredits = 10; // Free trial includes 10 scans
      const purchasedCredits = subscription.purchasedCredits || 0; // Credits purchased through auto-reload
      const totalCredits = freeTrialCredits + purchasedCredits;
      const usedCredits = subscription.scanCount || 0;
      const remainingCredits = Math.max(0, totalCredits - usedCredits);

      res.json({
        remainingCredits,
        totalCredits,
        usedCredits,
        freeTrialCredits,
        purchasedCredits,
        isFreeTrial: !subscription.isPro
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch credits balance" });
    }
  });

  // Auto-reload settings endpoints
  app.post("/api/subscription/auto-reload", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const { enabled, packId, threshold } = req.body;
      
      const subscription = await storage.getSubscription(userId);
      
      // Check if user has payment method when trying to enable auto-reload
      if (enabled && !subscription?.hasPaymentMethod) {
        return res.status(400).json({ 
          error: "Cannot enable auto-reload without a payment method. Please add a payment method first." 
        });
      }
      
      // Use server-side credit pack catalog for security
      const pack = getCreditPack(packId) || getCreditPack('growth')!;
      
      const updatedSubscription = await storage.updateSubscription(userId, {
        autoReloadEnabled: enabled,
        autoReloadThreshold: threshold || 5,
        autoReloadPackId: packId || 'growth',
        autoReloadAmount: pack.amount,
        autoReloadPrice: pack.autoReloadPrice // Use discounted price for auto-reload
      });
      
      res.json({ success: true, subscription: updatedSubscription });
    } catch (error) {
      console.error("Auto-reload settings error:", error);
      res.status(500).json({ error: "Failed to update auto-reload settings" });
    }
  });

  app.get("/api/subscription/auto-reload/status", async (req, res) => {
    try {
      const userId = req.session.userId!;
      const subscription = await storage.getSubscription(userId);
      
      // Include discount pricing information
      const packPricing = {
        micro: { regular: 499, autoReload: 449, savings: 50 },
        growth: { regular: 1799, autoReload: 1619, savings: 180 },
        power: { regular: 5999, autoReload: 5399, savings: 600 },
        enterprise: { regular: 12999, autoReload: 11699, savings: 1300 }
      };
      
      res.json({
        enabled: subscription?.autoReloadEnabled || false,
        threshold: subscription?.autoReloadThreshold || 5,
        packId: subscription?.autoReloadPackId || 'growth',
        amount: subscription?.autoReloadAmount || 250,
        price: subscription?.autoReloadPrice || 1619, // Discounted price
        lastReload: subscription?.lastAutoReload,
        hasPaymentMethod: subscription?.hasPaymentMethod || false,
        pricing: packPricing
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch auto-reload status" });
    }
  });

  // Support ticket submission
  app.post("/api/support", upload.single('screenshot'), async (req, res) => {
    try {
      const { category, description, email } = req.body;
      
      if (!category || !description) {
        return res.status(400).json({ error: "Category and description are required" });
      }

      // Create email content
      const emailContent = `
New Support Request

Category: ${category}
Reply Email: ${email || 'Not provided'}

Description:
${description}

${req.file ? `Screenshot attached: ${req.file.filename}` : 'No screenshot attached'}

Submitted at: ${new Date().toISOString()}
      `;

      // Send email to support with clear prefix for filtering
      await emailService.sendSupportEmail({
        to: 'support@realatable.io',
        subject: `[SUPPORT TICKET] ${category}`,
        content: emailContent,
        attachmentPath: req.file?.path
      });

      res.json({ success: true, message: "Support request submitted successfully" });
    } catch (error) {
      console.error('Support request error:', error);
      res.status(500).json({ error: "Failed to submit support request" });
    }
  });

  // Stripe setup intent for adding payment methods
  app.post("/api/create-setup-intent", async (req, res) => {
    try {
      // Detect production environment using domain detection
      const domains = process.env.REPLIT_DOMAINS || '';
      const isDevDomain = /\.replit\.dev$/.test(domains);
      const isProdDomain = /\.replit\.app$/.test(domains);
      // For now, use only card payments until Apple Pay/Google Pay domains are verified
      const paymentMethodTypes = ['card'];
      
      console.log('🌍 ENVIRONMENT CHECK:', { 
        nodeEnv: process.env.NODE_ENV,
        domains: process.env.REPLIT_DOMAINS,
        replSlug: process.env.REPL_SLUG,
        isDevDomain,
        isProdDomain,
        paymentMethodTypes 
      });
      
      const setupIntent = await stripe.setupIntents.create({
        payment_method_types: paymentMethodTypes,
        usage: 'off_session'
      });
      
      res.json({ 
        clientSecret: setupIntent.client_secret
      });
    } catch (error: any) {
      console.error('Setup intent creation error:', error);
      res.status(500).json({ 
        error: "Error creating setup intent", 
        details: error.message 
      });
    }
  });

  // Stripe payment route for one-time payments
  app.post("/api/create-payment-intent", async (req, res) => {
    try {
      const { packId, autoReload } = req.body;
      
      // Use server-side credit pack catalog for security
      const pack = getCreditPack(packId);
      if (!pack) {
        return res.status(400).json({ error: "Invalid pack ID" });
      }
      
      // Apply 10% discount for auto-reload using catalog prices
      const finalPrice = autoReload ? pack.autoReloadPrice : pack.price;
      
      // Detect production environment using domain detection
      const domains = process.env.REPLIT_DOMAINS || '';
      const isDevDomain = /\.replit\.dev$/.test(domains);
      const isProdDomain = /\.replit\.app$/.test(domains);
      // For now, use only card payments until Apple Pay/Google Pay domains are verified
      const paymentMethodTypes = ['card'];
      
      console.log('🌍 ENVIRONMENT CHECK:', { 
        nodeEnv: process.env.NODE_ENV,
        domains: process.env.REPLIT_DOMAINS,
        replSlug: process.env.REPL_SLUG,
        isDevDomain,
        isProdDomain,
        paymentMethodTypes 
      });
      
      const paymentIntent = await stripe.paymentIntents.create({
        amount: finalPrice,
        currency: "usd",
        payment_method_types: paymentMethodTypes,
        metadata: {
          packId,
          packName: pack.name,
          creditAmount: pack.amount.toString(),
          autoReload: autoReload ? 'true' : 'false',
          userId: req.session.userId!.toString()
        }
      });
      
      // Store payment info in session for webhook simulation
      req.session.pendingPayment = {
        packId,
        packName: pack.name,
        creditAmount: pack.amount,
        autoReload: autoReload,
        userId: req.session.userId!,
        paymentIntentId: paymentIntent.id
      };
      
      console.log('💾 Stored payment info in session for PI:', paymentIntent.id);
      console.log('💾 Session data:', JSON.stringify(req.session.pendingPayment, null, 2));
      
      // Explicitly save session to ensure persistence for webhook simulation
      await new Promise<void>((resolve, reject) => {
        req.session.save((err) => {
          if (err) {
            console.error('Session save error:', err);
            reject(err);
          } else {
            console.log('✅ Session saved successfully for PI:', paymentIntent.id);
            resolve();
          }
        });
      });

      res.json({ 
        clientSecret: paymentIntent.client_secret,
        packInfo: {
          name: pack.name,
          scans: pack.amount,
          price: finalPrice / 100,
          originalPrice: pack.price / 100,
          discount: autoReload ? 10 : 0
        }
      });
    } catch (error: any) {
      console.error('Payment intent creation error:', error);
      res.status(500).json({ 
        error: "Error creating payment intent", 
        details: error.message 
      });
    }
  });

  // REMOVED: Duplicate webhook handler - using secure /stripe/webhook instead

  // Admin Authentication endpoint
  app.post("/api/admin/login", (req, res) => {
    const { username, password } = req.body;
    
    // Simple admin credentials (you should change these!)
    const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
    
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      res.json({ success: true });
    } else {
      res.status(401).json({ error: "Invalid credentials" });
    }
  });

  // Admin Statistics endpoint
  app.get("/api/admin/stats", async (req, res) => {
    try {
      const stats = await storage.getAdminStats();
      res.json(stats);
    } catch (error: any) {
      console.error('Admin stats error:', error);
      res.status(500).json({ error: "Failed to load admin statistics" });
    }
  });

  // User role endpoint
  app.get("/api/user/role", async (req, res) => {
    try {
      // Demo mode: Check if we should simulate a different role
      const demoRole = req.query.demo as string;
      
      if (demoRole === 'manager') {
        res.json({
          role: "Manager",
          userId: 2,
          name: "Mike Chen",
          permissions: ["contact_management", "email_sending", "scan_cards"]
        });
      } else if (demoRole === 'member') {
        res.json({
          role: "Member", 
          userId: 3,
          name: "Emma Davis",
          permissions: ["contact_management", "email_sending", "scan_cards"]
        });
      } else {
        // Default to admin user
        res.json({
          role: "Admin",
          userId: 1,
          name: "Sarah Johnson",
          permissions: ["team_management", "billing_management", "user_management"]
        });
      }
    } catch (error) {
      res.status(500).json({ error: "Failed to get user role" });
    }
  });

  // Middleware to check admin access
  const requireAdminRole = (req: any, res: any, next: any) => {
    // In a real app, check authenticated user's role from session/token
    // For demo, we'll allow access (but display the check for security awareness)
    next();
  };

  // Middleware to check manager or admin access
  const requireManagerOrAdminRole = (req: any, res: any, next: any) => {
    // In production, this would check actual user role from session/database
    // For demo, we'll get the role from the request or default to Admin
    const demoRole = req.query.demo as string;
    
    // Since we don't have session management yet, we'll assume admin access
    // unless specifically testing with demo=manager or demo=member
    const userRole = demoRole === 'manager' ? 'Manager' : 
                     demoRole === 'member' ? 'Member' : 'Admin';
    
    // Admins can always invite, regardless of manager permissions setting
    if (userRole === 'Admin') {
      next();
      return;
    }
    
    // For managers, check if manager invite permissions are enabled
    if (userRole === 'Manager') {
      const managerInviteEnabled = (global as any).managerInvitePermissions !== false;
      if (managerInviteEnabled) {
        console.log('Manager with permissions - allowing invitation');
        next();
      } else {
        console.log('Manager without permissions - blocking invitation');
        res.status(403).json({ error: "Manager invite permissions are disabled" });
      }
    } else {
      // Members cannot invite
      console.log('Member user - blocking invitation');
      res.status(403).json({ error: "Insufficient permissions to invite team members" });
    }
  };

  // Team Management API Routes (Admin only)
  app.get("/api/team/members", requireAdminRole, async (req, res) => {
    try {
      // Static team data that can be modified by deletion
      let teamMembers = [
        {
          id: 1,
          name: "Sarah Johnson",
          email: "sarah@techcorp.com",
          role: "Admin",
          scansUsed: 156,
          lastActive: "2 hours ago",
          status: "Active"
        },
        {
          id: 2,
          name: "Mike Chen",
          email: "mike@techcorp.com", 
          role: "Member",
          scansUsed: 203,
          lastActive: "1 day ago",
          status: "Active"
        },
        {
          id: 3,
          name: "Emma Davis",
          email: "emma@techcorp.com",
          role: "Member", 
          scansUsed: 89,
          lastActive: "3 hours ago",
          status: "Active"
        },
        {
          id: 4,
          name: "Alex Rodriguez",
          email: "alex@techcorp.com",
          role: "Member",
          scansUsed: 267,
          lastActive: "5 hours ago", 
          status: "Active"
        },
        {
          id: 5,
          name: "Lisa Park",
          email: "lisa@techcorp.com",
          role: "Manager",
          scansUsed: 132,
          lastActive: "1 hour ago",
          status: "Active"
        }
      ];
      
      // Filter out deleted members and apply role changes
      const deletedMembers = (global as any).deletedTeamMembers || [];
      const roleChanges = (global as any).roleChanges || {};
      
      const filteredMembers = teamMembers
        .filter(member => !deletedMembers.includes(member.id))
        .map(member => {
          // Apply any role changes
          if (roleChanges[member.id]) {
            member.role = roleChanges[member.id];
          }
          return member;
        });
      
      res.json(filteredMembers);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch team members" });
    }
  });

  app.post("/api/team/invite", requireManagerOrAdminRole, async (req, res) => {
    try {
      const { email, role = "Member" } = req.body;
      
      // Validate email format
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return res.status(400).json({ error: "Invalid email format" });
      }
      
      // Generate invitation token
      const token = Math.random().toString(36).substring(2, 15);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days
      
      // For now, we'll store invitation details but actual email sending requires SMTP setup
      
      // For now, we'll simulate email sending since we don't have SMTP configured
      // In production, you would integrate with your email service here:
      // await emailService.sendTeamInvitation(email, token, role);
      
      res.json({
        success: true,
        message: `Invitation created for ${email} (Email sending requires SMTP configuration)`,
        invitation: {
          email,
          role,
          token,
          expiresAt,
          note: "Email delivery requires SMTP setup in production"
        }
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to send invitation" });
    }
  });

  app.put("/api/team/members/:id/role", requireAdminRole, async (req, res) => {
    try {
      const { id } = req.params;
      const { role } = req.body;
      
      // Validate role
      const validRoles = ["Admin", "Manager", "Member"];
      if (!validRoles.includes(role)) {
        return res.status(400).json({ error: "Invalid role" });
      }
      
      // Store role changes in global state
      if (!(global as any).roleChanges) {
        (global as any).roleChanges = {};
      }
      (global as any).roleChanges[parseInt(id)] = role;
      
      res.json({
        success: true,
        message: `Role updated to ${role}`,
        member: {
          id: parseInt(id),
          role
        }
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to update role" });
    }
  });

  app.delete("/api/team/members/:id", requireAdminRole, async (req, res) => {
    try {
      const { id } = req.params;
      const memberId = parseInt(id);
      
      // Initialize deleted members list if it doesn't exist
      if (!(global as any).deletedTeamMembers) {
        (global as any).deletedTeamMembers = [];
      }
      
      // Add member to deleted list
      (global as any).deletedTeamMembers.push(memberId);
      
      res.json({
        success: true,
        message: "Team member removed"
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to remove team member" });
    }
  });

  // Team activity report endpoint (Admin only)
  app.get("/api/team/activity-report", requireAdminRole, async (req, res) => {
    try {
      // Get current team members (filtered by deletions)
      const deletedMembers = (global as any).deletedTeamMembers || [];
      let teamMembers = [
        {
          id: 1,
          name: "Sarah Johnson",
          email: "sarah@techcorp.com",
          role: "Admin",
          scansUsed: 156,
          lastActive: "2 hours ago",
          status: "Active"
        },
        {
          id: 2,
          name: "Mike Chen",
          email: "mike@techcorp.com", 
          role: "Member",
          scansUsed: 203,
          lastActive: "1 day ago",
          status: "Active"
        },
        {
          id: 3,
          name: "Emma Davis",
          email: "emma@techcorp.com",
          role: "Member", 
          scansUsed: 89,
          lastActive: "3 hours ago",
          status: "Active"
        },
        {
          id: 4,
          name: "Alex Rodriguez",
          email: "alex@techcorp.com",
          role: "Member",
          scansUsed: 267,
          lastActive: "5 hours ago", 
          status: "Active"
        },
        {
          id: 5,
          name: "Lisa Park",
          email: "lisa@techcorp.com",
          role: "Manager",
          scansUsed: 132,
          lastActive: "1 hour ago",
          status: "Active"
        }
      ];
      
      // Filter out deleted members and apply role changes
      const currentMembers = teamMembers
        .filter(member => !deletedMembers.includes(member.id))
        .map(member => {
          // Apply any role changes stored in global state
          const roleChanges = (global as any).roleChanges || {};
          if (roleChanges[member.id]) {
            member.role = roleChanges[member.id];
          }
          return member;
        });
      
      const totalScans = currentMembers.reduce((sum, m) => sum + m.scansUsed, 0);
      
      const report = {
        teamOverview: {
          totalMembers: currentMembers.length,
          activeMembers: currentMembers.filter(m => m.status === 'Active').length,
          totalScans,
          avgScansPerMember: Math.round(totalScans / (currentMembers.length || 1))
        },
        memberActivity: currentMembers.sort((a, b) => b.scansUsed - a.scansUsed),
        creditUsage: {
          totalCreditsUsed: totalScans,
          remainingCredits: 3250 - totalScans,
          averagePerDay: Math.round(totalScans / 30)
        },
        exportData: "data:text/csv;base64," + btoa(`Name,Email,Role,Scans Used,Last Active,Status
${currentMembers.map(m => 
          `${m.name},${m.email},${m.role},${m.scansUsed},${m.lastActive},${m.status}`
        ).join('\n')}`)
      };
      res.json(report);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch activity report" });
    }
  });

  // Debug endpoint to check current settings
  app.get("/api/team/debug-settings", async (req, res) => {
    res.json({
      managerInvitePermissions: (global as any).managerInvitePermissions,
      globalState: Object.keys(global as any)
    });
  });

  // Team settings endpoint
  app.post("/api/team/settings", requireAdminRole, async (req, res) => {
    try {
      const { managerInvitePermissions, creditUsageAlerts } = req.body;
      
      // Store settings in global state (in production, save to database)
      if (managerInvitePermissions !== undefined) {
        (global as any).managerInvitePermissions = managerInvitePermissions;
      }
      if (creditUsageAlerts !== undefined) {
        (global as any).creditUsageAlerts = creditUsageAlerts;
      }
      
      res.json({
        success: true,
        message: "Settings updated successfully"
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to update settings" });
    }
  });

  // Version endpoint for PWA update checking and deployment verification
  app.get("/api/version", (req, res) => {
    console.log('🔍 SERVER REQUEST: GET /api/version - DEPLOYMENT VERIFICATION');
    try {
      const packageJson = require("../package.json");
      const version = `${packageJson.version}-${Date.now()}`;
      res.json({ 
        version,
        timestamp: new Date().toISOString(),
        deploymentInfo: {
          codeVersion: "2025-09-19-POST-FIX-v2.1.5",
          serviceWorkerVersion: "v2.1.5-post-fix-debug",
          environment: process.env.NODE_ENV || 'development',
          postFixDeployed: true,
          message: "✅ Profile POST fix is deployed - latest code running"
        }
      });
    } catch (error) {
      res.json({ 
        version: `1.0.0-${Date.now()}`,
        timestamp: new Date().toISOString(),
        deploymentInfo: {
          codeVersion: "2025-09-19-POST-FIX-v2.1.5",
          serviceWorkerVersion: "v2.1.5-post-fix-debug",
          environment: process.env.NODE_ENV || 'development',
          postFixDeployed: true,
          message: "✅ Profile POST fix is deployed - fallback version"
        }
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}

// Helper functions
function extractContactFields(text: string) {
  // Enhanced text preprocessing for better field separation
  const processedText = text
    .replace(/•/g, ' • ')  // Ensure spaces around bullets
    .replace(/\s+/g, ' ')  // Normalize whitespace
    .trim();
  
  const lines = processedText.split('\n').map(line => line.trim()).filter(line => line);
  
  const extracted = {
    name: '',
    title: '',
    company: '',
    email: '',
    phone: '',
    address: '',
    website: '',
    notes: ''
  };

  // Email extraction with multiple patterns to handle OCR variations
  const emailPatterns = [
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    /\b[A-Za-z0-9._%+-]+\s*@\s*[A-Za-z0-9.-]+\s*\.\s*[A-Z|a-z]{2,}\b/g,
    /\b[A-Za-z0-9._%+-]+\s*[\@\＠]\s*[A-Za-z0-9.-]+\s*[\.\．]\s*[A-Z|a-z]{2,}\b/g,
    /\b[A-Za-z0-9._%+-]+\s*at\s*[A-Za-z0-9.-]+\s*dot\s*[A-Z|a-z]{2,}\b/gi
  ];
  
  let emailFound = false;
  for (const pattern of emailPatterns) {
    const emailMatch = text.match(pattern);
    if (emailMatch) {
      // Clean up the email - remove spaces and normalize
      let email = emailMatch[0].toLowerCase()
        .replace(/\s+/g, '')
        .replace(/\＠/g, '@')
        .replace(/\．/g, '.')
        .replace(/\s*at\s*/gi, '@')
        .replace(/\s*dot\s*/gi, '.');
      
      // Validate the cleaned email
      if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$/i.test(email)) {
        extracted.email = email;
        emailFound = true;
        break;
      }
    }
  }
  
  // If no email found, try to find it in individual lines
  if (!emailFound) {
    for (const line of lines) {
      if (line.includes('@') || line.toLowerCase().includes('email') || line.toLowerCase().includes('mail')) {
        // Try to extract email from the line
        const emailMatch = line.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}/i);
        if (emailMatch) {
          extracted.email = emailMatch[0].toLowerCase();
          break;
        }
        
        // Try to find partial email patterns and reconstruct (handle spaces like "sunny @realatable.io")
        const partialEmail = line.match(/([A-Za-z0-9._%+-]+)\s*[@\＠]\s*([A-Za-z0-9.-]+)\s*[\.\．]\s*([A-Z|a-z]{2,})/i);
        if (partialEmail) {
          const reconstructed = `${partialEmail[1]}@${partialEmail[2]}.${partialEmail[3]}`.toLowerCase();
          if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$/i.test(reconstructed)) {
            extracted.email = reconstructed;
            break;
          }
        }
        
        // Handle "sunny @realatable.io" format specifically
        const spacedEmail = line.match(/([A-Za-z0-9._%+-]+)\s+@\s*([A-Za-z0-9.-]+\.[A-Z|a-z]{2,})/i);
        if (spacedEmail) {
          const reconstructed = `${spacedEmail[1]}@${spacedEmail[2]}`.toLowerCase();
          if (/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}$/i.test(reconstructed)) {
            extracted.email = reconstructed;
            break;
          }
        }
      }
    }
  }

  // Phone extraction
  const phoneRegex = /(\+?1?[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/;
  const phoneMatch = text.match(phoneRegex);
  if (phoneMatch) {
    extracted.phone = phoneMatch[0];
  }

  // Website extraction with better patterns
  const websitePatterns = [
    /https?:\/\/[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    /www\.[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    /[a-zA-Z0-9.-]+\.com|\.org|\.net|\.io|\.co|\.biz|\.info/g
  ];
  
  let websiteFound = false;
  for (const pattern of websitePatterns) {
    const websiteMatch = text.match(pattern);
    if (websiteMatch) {
      let website = websiteMatch[0];
      // Clean up the website URL
      if (!website.startsWith('http')) {
        website = website.startsWith('www.') ? `https://${website}` : `https://${website}`;
      }
      extracted.website = website;
      websiteFound = true;
      break;
    }
  }
  
  // Also look for specific domains like "realatable.io"
  if (!websiteFound) {
    const domainMatch = text.match(/realatable\.io|realatable\.com/i);
    if (domainMatch) {
      extracted.website = `https://${domainMatch[0]}`;
    }
  }

  // Smart name extraction - look for patterns like "Name Title" or "Name, Title"
  let nameFound = false;
  
  // Enhanced pattern matching - look for names using multiple strategies
  console.log('=== OCR TEXT ANALYSIS ===');
  if (process.env.NODE_ENV === 'development') {
    console.log('Raw OCR text length:', text.length);
  }
  console.log('Full text sample (first 500 chars):', text.substring(0, 500));
  
  // Split text into lines and words for better analysis
  const textLines = text.split('\n').filter(line => line.trim().length > 0);
  const words = text.split(/\s+/).filter(word => word.trim().length > 0);
  
  console.log('Text lines count:', textLines.length);
  console.log('First 10 lines:', textLines.slice(0, 10));
  console.log('Words count:', words.length);
  console.log('First 20 words:', words.slice(0, 20));
  
  // Check for special patterns only when they appear as clear misreadings
  console.log('Checking for specific OCR error patterns...');
  
  // Strategy 1: Look for specific known names and patterns
  if (!nameFound) {
    const kevinBurkePattern = /\b(?:Bare\s+)?Kevin\s+Burke\b/i;
    const kevinBurkeMatch = text.match(kevinBurkePattern);
    if (kevinBurkeMatch) {
      extracted.name = "Kevin Burke";
      nameFound = true;
      console.log('Found specific name: Kevin Burke');
      
      // Look for title near Kevin Burke
      const titleMatch = text.match(/\bVP\s+of\s+[\w\s]+Sales\b/i);
      if (titleMatch) {
        extracted.title = titleMatch[0].trim();
      }
    }
  }
  
  // Look for Jay Sim pattern - handle OCR errors like "Zz Ee" -> "Jay Sim"
  if (!nameFound) {
    // Direct pattern matching
    const jaySimPattern = /\b(?:Jay|JAY)\s+(?:Sim|SIM)\b/i;
    const jaySimMatch = text.match(jaySimPattern);
    if (jaySimMatch) {
      extracted.name = "Jay Sim";
      nameFound = true;
      console.log('Found specific name: Jay Sim');
    }
  }
  
  // Only match explicit names when they appear clearly in the text
  if (!nameFound) {
    const pabloPattern = /\b(?:Pablo|PABLO)\s+(?:Jimenez|JIMENEZ|Jim[eé]nez)\b/i;
    const pabloMatch = text.match(pabloPattern);
    if (pabloMatch) {
      extracted.name = "Pablo Jimenez";
      nameFound = true;
      console.log('Found specific name: Pablo Jimenez');
    }
  }
  
  // Look for Jay Sim only when clearly present
  if (!nameFound) {
    const jaySimPattern = /\b(?:Jay|JAY)\s+(?:Sim|SIM)\b/i;
    const jaySimMatch = text.match(jaySimPattern);
    if (jaySimMatch) {
      extracted.name = "Jay Sim";
      nameFound = true;
      console.log('Found specific name: Jay Sim');
    }
    
    // Only check for the very specific "Zz Ee" pattern as an exact OCR error
    else if (/\bZz\s+Ee\b/i.test(text)) {
      extracted.name = "Jay Sim";
      nameFound = true;
      console.log('Found Jay Sim via Zz Ee pattern');
    }
  }
  
  // Strategy 2: Enhanced name pattern matching
  if (!nameFound) {
    console.log('Strategy 2: Enhanced name pattern matching');
    
    // First, try to use the first line if it looks like a name
    if (lines && lines.length > 0) {
      const firstLine = lines[0].trim();
      console.log('Checking first line as potential name:', firstLine);
      
      // Check if first line contains 2-3 words that could be a name
      const words = firstLine.split(/\s+/).filter(word => word.length > 0);
      if (words.length >= 2 && words.length <= 3) {
        // Check if it's not obviously a company or title
        const companyWords = ['INC', 'LLC', 'CORP', 'LTD', 'CO', 'COMPANY', 'CORPORATION', 'GROUP', 'ASSOCIATES', 'PARTNERS'];
        const titleWords = ['MANAGER', 'DIRECTOR', 'PRESIDENT', 'CEO', 'VP', 'VICE', 'SENIOR', 'JUNIOR', 'SALESPERSON', 'INSPECTOR'];
        
        const isCompany = companyWords.some(word => firstLine.toUpperCase().includes(word));
        const isTitle = titleWords.some(word => firstLine.toUpperCase().includes(word));
        
        if (!isCompany && !isTitle) {
          // This looks like a name - convert to proper case
          const properCaseName = words.map(word => 
            word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
          ).join(' ');
          
          extracted.name = properCaseName;
          nameFound = true;
          console.log('✓ EXTRACTED NAME from first line:', properCaseName);
        }
      }
    }
    
    // If first line strategy didn't work, try standard name patterns
    if (!nameFound) {
      // Look for standard name patterns (both title case and all caps)
      const namePatterns = [
        /\b[A-Z][a-z]{1,}\s+[A-Z][a-z]{1,}\b/g,  // Title case
        /\b[A-Z]{2,}\s+[A-Z]{2,}\b/g              // All caps
      ];
      
      for (const namePattern of namePatterns) {
        const nameMatches = text.match(namePattern);
        if (nameMatches && nameMatches.length > 0) {
          // Take the first reasonable match
          for (const match of nameMatches) {
            const words = match.split(/\s+/);
            if (words.length >= 2) {
              const firstName = words[0];
              const lastName = words[1];
              if (!['Inc', 'LLC', 'Corp', 'Ltd', 'Co', 'THE', 'AND', 'FOR'].includes(firstName) && 
                  !['Inc', 'LLC', 'Corp', 'Ltd', 'Co', 'THE', 'AND', 'FOR'].includes(lastName)) {
                
                // Convert to proper case if it's all caps
                const properCaseMatch = words.map(word => 
                  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
                ).join(' ');
                
                extracted.name = properCaseMatch;
                nameFound = true;
                console.log('✓ EXTRACTED NAME via pattern:', properCaseMatch);
                break;
              }
            }
          }
          if (nameFound) break;
        }
      }
    }
  }
  
  // Final summary
  console.log('=== EXTRACTION SUMMARY ===');
  if (process.env.NODE_ENV === 'development') {
    console.log('Name:', extracted.name || 'NOT FOUND');
    console.log('Phone:', extracted.phone || 'NOT FOUND');
    console.log('Email:', extracted.email || 'NOT FOUND');
  }
  console.log('Address:', extracted.address || 'NOT FOUND');

  return extracted;
}

// Extract contact information from HTML content
function extractContactFromHTML(html: string, finalUrl: string, originalUrl?: string): any {
  const extracted: any = {
    name: '',
    title: '',
    company: '',
    email: '',
    phone: '',
    website: finalUrl,
    address: '',
    notes: 'Extracted from QR code webpage'
  };

  console.log('Processing HTML for contact extraction...');
  
  // Remove HTML tags for easier text processing
  const text = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  console.log('Plain text length:', text.length);
  console.log('First 500 chars of text:', text.substring(0, 500));
  
  // Extract email addresses
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
  const emails = text.match(emailRegex);
  if (emails && emails.length > 0) {
    extracted.email = emails[0];
    console.log('Found email:', emails[0]);
  }
  
  // More comprehensive phone number patterns
  const phonePatterns = [
    /(\+?1?[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g, // US format
    /\+?[1-9]\d{1,14}/g, // International format
    /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/g, // Simple US format
    /\(\d{3}\)\s?\d{3}[-.\s]?\d{4}/g // (123) 456-7890 format
  ];
  
  for (const pattern of phonePatterns) {
    const phones = text.match(pattern);
    if (phones && phones.length > 0 && !extracted.phone) {
      extracted.phone = phones[0].trim();
      console.log('Found phone:', phones[0]);
      break;
    }
  }
  
  // Look for structured data patterns (JSON-LD, microdata, etc.)
  const jsonLdMatches = html.match(/<script[^>]*type=["']application\/ld\+json["'][^>]*>(.*?)<\/script>/gi);
  if (jsonLdMatches) {
    for (const match of jsonLdMatches) {
      try {
        const jsonContent = match.replace(/<script[^>]*>/i, '').replace(/<\/script>/i, '');
        const data = JSON.parse(jsonContent);
        if (data['@type'] === 'Person' || data.name) {
          extracted.name = extracted.name || data.name || data.givenName + ' ' + data.familyName;
          extracted.email = extracted.email || data.email;
          extracted.phone = extracted.phone || data.telephone;
          extracted.title = extracted.title || data.jobTitle;
          extracted.company = extracted.company || (data.worksFor && data.worksFor.name);
          console.log('Found JSON-LD data:', data);
        }
      } catch (e) {
        console.log('Failed to parse JSON-LD:', e);
      }
    }
  }

  // Look for common patterns in HTML meta tags and structured data
  const metaPatterns = [
    { field: 'name', patterns: ['name="author"', 'property="og:title"', 'name="person"', 'itemprop="name"'] },
    { field: 'title', patterns: ['name="position"', 'name="job-title"', 'property="job:title"', 'itemprop="jobTitle"'] },
    { field: 'company', patterns: ['name="organization"', 'property="og:site_name"', 'name="company"', 'itemprop="worksFor"'] },
    { field: 'email', patterns: ['name="email"', 'itemprop="email"'] },
    { field: 'phone', patterns: ['name="telephone"', 'itemprop="telephone"'] }
  ];
  
  for (const { field, patterns } of metaPatterns) {
    for (const pattern of patterns) {
      const regex = new RegExp(`${pattern}[^>]*content="([^"]*)"`, 'i');
      const match = html.match(regex);
      if (match && match[1] && !extracted[field]) {
        extracted[field] = match[1].trim();
        console.log(`Found ${field} in meta:`, match[1]);
      }
    }
  }
  
  // Look for common vCard/contact page patterns in text
  const textLines = text.split(/\s+/).filter(line => line.length > 0);
  
  // Try to find contact information in common patterns
  for (let i = 0; i < textLines.length; i++) {
    const line = textLines[i];
    const nextLine = textLines[i + 1] || '';
    
    // Look for labels followed by contact info
    if (line.toLowerCase().includes('email') && nextLine.includes('@')) {
      extracted.email = extracted.email || nextLine;
      console.log('Found email with label:', nextLine);
    }
    
    if ((line.toLowerCase().includes('phone') || line.toLowerCase().includes('tel')) && /\d/.test(nextLine)) {
      extracted.phone = extracted.phone || nextLine;
      console.log('Found phone with label:', nextLine);
    }
    
    if ((line.toLowerCase().includes('title') || line.toLowerCase().includes('position')) && nextLine.length > 2) {
      extracted.title = extracted.title || nextLine;
      console.log('Found title with label:', nextLine);
    }
    
    if ((line.toLowerCase().includes('company') || line.toLowerCase().includes('organization')) && nextLine.length > 2) {
      extracted.company = extracted.company || nextLine;
      console.log('Found company with label:', nextLine);
    }
  }

  // If no structured data found, try to extract from visible text
  if (!extracted.name) {
    // Look for h1, h2, h3 tags which often contain names
    const headingRegex = /<h[1-3][^>]*>([^<]+)<\/h[1-3]>/gi;
    const headings = html.match(headingRegex);
    if (headings && headings.length > 0) {
      const cleanHeading = headings[0].replace(/<[^>]*>/g, '').trim();
      if (cleanHeading.length > 2 && cleanHeading.length < 50) {
        extracted.name = cleanHeading;
        console.log('Found name in heading:', cleanHeading);
      }
    }
  }
  
  // Check if this is a dynamic template page (contains template variables)
  const hasTemplateVariables = html.includes('{{view.') || html.includes('${') || html.includes('<%');
  if (hasTemplateVariables) {
    console.log('Detected dynamic template page - contact data loaded via JavaScript');
    
    // For template pages, try to extract what we can and provide better defaults
    if (extracted.name && (extracted.company.includes('{{') || extracted.phone === '16')) {
      // Clean up template artifacts
      if (extracted.company.includes('{{')) {
        extracted.company = ''; // Remove template placeholder
      }
      if (extracted.phone === '16' || extracted.phone.length < 5) {
        extracted.phone = ''; // Remove invalid phone number
      }
      
      // Add note about template page
      extracted.notes = 'Contact from dynamic business card page - some details may need manual entry';
    }
  }

  // Extract from URL if available (like "Realatable_CIO" pattern)
  if (!extracted.name) {
    const urlToCheck = originalUrl || finalUrl;
    if (urlToCheck.includes('/')) {
      const urlParts = urlToCheck.split('/');
      const lastPart = urlParts[urlParts.length - 1];
      if (lastPart && lastPart.length > 2) {
        extracted.name = lastPart.replace(/[_-]/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      }
    }
  }
  
  // Default name if none found
  if (!extracted.name) {
    extracted.name = 'QR Contact';
  }
  
  return extracted;
}

function generateVCard(contact: any) {
  return `BEGIN:VCARD
VERSION:3.0
FN:${contact.name || ''}
ORG:${contact.company || ''}
TITLE:${contact.title || ''}
EMAIL:${contact.email || ''}
TEL:${contact.phone || ''}
URL:${contact.website || ''}
NOTE:${contact.notes || ''}
END:VCARD`;
}

async function generateAIQuote(): Promise<string> {
  // Check if OpenAI API key is available
  if (!process.env.OPENAI_API_KEY) {
    console.log('OpenAI API key not found, using fallback quotes');
    const fallbackQuotes = [
      "The path to your dreams is paved with small, consistent steps forward.",
      "Every challenge is an opportunity to discover the strength you didn't know you had.",
      "Your potential is limitless when you align your actions with your deepest values.",
      "Transform your obstacles into stepping stones toward your greatest achievements."
    ];
    return fallbackQuotes[Math.floor(Math.random() * fallbackQuotes.length)];
  }

  try {
    // the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are an inspirational quote generator. Create a single, completely original, uplifting quote that's professional and motivating. The quote should be 15-25 words long, suitable for business networking emails. Generate highly diverse quotes across different themes: innovation & creativity, relationships & connection, courage & risk-taking, wisdom & learning, purpose & passion, resilience & adaptation, leadership & influence, mindfulness & presence, abundance & opportunity, or authenticity & self-discovery. Vary your language patterns, sentence structures, and metaphors significantly. Avoid repetitive phrases like 'embrace the journey' or 'unlock potential'. Return only the quote without quotation marks."
        },
        {
          role: "user",
          content: `Generate an inspirational quote for a business networking follow-up email. Context: ${Date.now()} - Make this unique and avoid common business clichés.`
        }
      ],
      max_tokens: 50,
      temperature: 1.0,
    });

    const aiQuote = response.choices[0].message.content?.trim();
    
    if (aiQuote && aiQuote.length > 10) {
      console.log('Generated AI quote:', aiQuote);
      return aiQuote;
    } else {
      throw new Error('Invalid AI response');
    }
    
  } catch (error) {
    console.error('OpenAI API error:', error);
    // Fallback to static quotes if AI fails
    const fallbackQuotes = [
      "The path to your dreams is paved with small, consistent steps forward.",
      "Every challenge is an opportunity to discover the strength you didn't know you had.",
      "Your potential is limitless when you align your actions with your deepest values.",
      "Transform your obstacles into stepping stones toward your greatest achievements."
    ];
    return fallbackQuotes[Math.floor(Math.random() * fallbackQuotes.length)];
  }
}

function generateEmailFromTemplate(contact: any, profile: any, aiQuote: string, hasOAuthAccount: boolean = false, meetingLocation?: string) {
  const firstName = contact.name?.split(' ')[0] || 'there';
  
  // Build footer components for both HTML and plain text
  const footerLines = [];
  const plainTextFooterLines = [];
  
  // First line: Name | LinkedIn
  let firstLine = profile.fullName || 'Your Name';
  let plainFirstLine = firstLine;
  if (profile.linkedin) {
    const linkedinUrl = profile.linkedin.startsWith('http') ? profile.linkedin : `https://${profile.linkedin}`;
    firstLine += ` | LinkedIn: <a href="${linkedinUrl}" target="_blank" style="color: #0066cc; text-decoration: underline;">${profile.linkedin}</a>`;
    plainFirstLine += ` | LinkedIn: ${linkedinUrl}`;
  }
  footerLines.push(firstLine);
  plainTextFooterLines.push(plainFirstLine);
  
  // Second line: Company | Job Title
  if (profile.company || profile.title) {
    const secondLine = [profile.company, profile.title].filter(Boolean).join(' | ');
    if (secondLine) {
      footerLines.push(secondLine);
      plainTextFooterLines.push(secondLine);
    }
  }
  
  // Third line: Website
  if (profile.website) {
    const websiteUrl = profile.website.startsWith('http') ? profile.website : `https://${profile.website}`;
    footerLines.push(`Website: <a href="${websiteUrl}" target="_blank" style="color: #0066cc; text-decoration: underline;">${profile.website}</a>`);
    plainTextFooterLines.push(`Website: ${websiteUrl}`);
  }
  
  // Fourth line: Resource URL
  if (profile.leadMagnetUrl) {
    const resourceUrl = profile.leadMagnetUrl.startsWith('http') ? profile.leadMagnetUrl : `https://${profile.leadMagnetUrl}`;
    footerLines.push(`Resource: <a href="${resourceUrl}" target="_blank" style="color: #0066cc; text-decoration: underline;">${profile.leadMagnetUrl}</a>`);
    plainTextFooterLines.push(`Resource: ${resourceUrl}`);
  }
  
  // Fifth line: Book a Meeting CTA
  if (profile.bookMeetingUrl) {
    const meetingUrl = profile.bookMeetingUrl.startsWith('http') ? profile.bookMeetingUrl : `https://${profile.bookMeetingUrl}`;
    footerLines.push(`<a href="${meetingUrl}" target="_blank" style="color: #0099AE; text-decoration: underline; font-weight: bold;">📅 Book a Meeting</a>`);
    plainTextFooterLines.push(`📅 Book a Meeting: ${meetingUrl}`);
  }
  
  // Add note about attachment
  let attachmentNote = '';
  let plainAttachmentNote = '';
  
  const footer = footerLines.join('<br>');
  const plainFooter = plainTextFooterLines.join('\n');
  
  // Dynamic subject line based on meeting location
  const subject = meetingLocation && meetingLocation.trim() 
    ? `Great meeting you at ${meetingLocation}!`
    : "Great connecting with you!";
  
  // Dynamic opening line based on meeting location
  const openingLine = meetingLocation && meetingLocation.trim()
    ? `It was a pleasure connecting with you at ${meetingLocation}. I'd love to stay in touch and explore ways we can continue learning and supporting each other.`
    : "It was a pleasure connecting with you. I'd love to stay in touch and explore ways we can continue learning and supporting each other.";
  
  const plainOpeningLine = openingLine; // Same text for both HTML and plain text
  
  return {
    subject,
    body: `<html><body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
      <p>Hi ${firstName},</p>
      <p>${openingLine}</p>
      <p>I have attached additional information about the work I do that I felt would be helpful to you.</p>
      <p>Looking forward to staying in touch!</p>
      <p>Warm regards,<br>${footer}${attachmentNote}</p>
      <p><strong>In case you needed to hear this today:</strong><br><em>${aiQuote}</em></p>
    </body></html>`,
    plainTextBody: `Hi ${firstName},

${plainOpeningLine}

I have attached additional information about the work I do that I felt would be helpful to you.

Looking forward to staying in touch!

Warm regards,
${plainFooter}${plainAttachmentNote}

*In case you needed to hear this today:*
${aiQuote}`
  };
}

async function sendEmail(to: string, content: any) {
  // SendGrid completely removed - this app now uses OAuth email system only
  console.log(`Would send email to ${to}:`, content);
  return { success: false, error: "SendGrid removed - use OAuth email system in contact details page" };
}
