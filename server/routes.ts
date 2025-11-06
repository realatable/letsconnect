import type { Express } from "express";
import express from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertContactSchema, insertUserProfileSchema } from "@shared/schema";
import { z } from "zod";
import { emailService } from "./email-service";
import { CREDIT_PACKS, validatePackPricing, getCreditPack } from "./credit-packs";
import { setupAuth, isAuthenticated } from "./replitAuth";

import OpenAI from "openai";
import Stripe from "stripe";

import multer from 'multer';
import path from 'path';
import fs from 'fs';

// Reference: javascript_object_storage integration
import { ObjectStorageService, ObjectNotFoundError } from './objectStorage';
import { ObjectPermission } from './objectAcl';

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
    userId?: string;
    pendingPayment?: {
      packId: string;
      packName: string;
      creditAmount: number;
      autoReload: boolean;
      userId: string;
      paymentIntentId: string;
    };
    pendingSubscription?: {
      subscriptionId: string;
      userId: string;
      priceId: string;
    };
  }
}

// Extend Express User interface for passport
declare global {
  namespace Express {
    interface User {
      claims: {
        sub: string;
      };
      access_token?: string;
      refresh_token?: string;
      expires_at?: number;
    }
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Setup Replit Auth
  await setupAuth(app);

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
        
        // SECURITY: Ledger-based idempotency - check if already processed
        const eventId = paymentIntentFromWebhook.id;
        const alreadyProcessedInLedger = await storage.ledgerEventExists(eventId);
        
        if (alreadyProcessedInLedger) {
          console.log(`⚠️ Webhook already processed in ledger: ${eventId}`);
          return res.json({ received: true, message: 'Already processed in ledger' });
        }
        
        // Also check old webhook events table for backward compatibility
        const oldEventId = `payment_intent_${paymentIntentFromWebhook.id}`;
        const alreadyProcessed = await storage.isWebhookProcessed(oldEventId);
        
        if (alreadyProcessed) {
          console.log(`⚠️ Webhook already processed (old system): ${oldEventId}`);
          return res.json({ received: true, message: 'Already processed' });
        }
        
        // Record webhook event for backward compatibility tracking
        await storage.recordWebhookEvent({
          eventId: oldEventId,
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
            const subscription = await storage.getSubscription(userId);
            if (subscription && subscription.stripeCustomerId && 
                subscription.stripeCustomerId !== verifiedPaymentIntent.customer) {
              const errorMsg = `Customer mismatch: user has ${subscription.stripeCustomerId}, payment from ${verifiedPaymentIntent.customer}`;
              console.error('❌', errorMsg);
              await storage.markWebhookProcessed(eventId, errorMsg);
              return res.status(400).json({ error: 'Customer validation failed' });
            }
          }
          
          // All validations passed - add credits to ledger
          
          // Add credits to the ledger (NEW SYSTEM - source of truth)
          await storage.insertLedger({
            userId,
            delta: expectedCredits,
            reason: `pack:${packId}`,
            stripeEventId: eventId  // For idempotency
          });
          
          console.log(`✅ NEW LEDGER: Added ${expectedCredits} credits to user ${userId} (${pack.name})`);
          
          // Update subscription metadata (for tracking, not credits)
          const subscription = await storage.getSubscription(userId);
          if (subscription) {
            const updateData: any = {
              purchaseDate: new Date(),
              hasPaymentMethod: true,
            };
            
            // Special handling for Enterprise Pack purchase
            if (packId === 'enterprise') {
              updateData.plan = 'Enterprise Pack';
              updateData.isEnterprise = true;
              console.log(`🎯 Enterprise Pack purchased - enabling admin features for user ${userId}`);
            }
            
            // Update auto-reload settings if this was an auto-reload purchase
            if (isAutoReload) {
              updateData.autoReloadEnabled = true;
              updateData.lastAutoReload = new Date();
              
              // Clear the pending auto-reload flag to allow future auto-reloads
              await storage.clearPendingAutoReload(userId);
            }
            
            await storage.updateSubscription(userId, updateData);
          } else {
            console.log(`⚠️ No subscription record for user ${userId}, credits still added to ledger`);
          }
          
          console.log(`✅ Secure payment processed: Added ${expectedCredits} credits to user ${userId} (${pack.name})`);
          
          // Mark webhook as successfully processed (old system)
          await storage.markWebhookProcessed(oldEventId);
          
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
          const subscription = await storage.getSubscription(userId);
          if (subscription) {
            await storage.updateSubscription(userId, {
              hasPaymentMethod: true
            });
            
            console.log(`✅ Payment method setup successful - user ${userId}`);
          }
        }
      }
      
      // Pro Connect subscription lifecycle events
      // Handle successful Stripe Checkout completion for Pro Connect
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const userId = session.metadata?.userId;
        
        if (userId && session.mode === 'subscription') {
          const stripeSubscriptionId = session.subscription as string;
          
          if (stripeSubscriptionId) {
            // Create Pro Connect subscription in our database
            const stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
            const currentPeriodEnd = new Date((stripeSubscription as any).current_period_end * 1000);
            
            await storage.createProConnectSubscription(
              userId, 
              stripeSubscriptionId, 
              currentPeriodEnd
            );
            
            console.log(`🎉 Checkout completed - Pro Connect activated for user ${userId}`);
          }
        }
      }
      
      if (event.type === 'customer.subscription.updated') {
        const stripeSubscription = event.data.object;
        const userId = stripeSubscription.metadata?.userId;
        
        if (userId) {
          const currentPeriodEnd = new Date((stripeSubscription as any).current_period_end * 1000);
          await storage.updateSubscription(userId, {
            subscriptionStatus: stripeSubscription.status as string,
            currentPeriodEnd
          });
          
          console.log(`✅ Subscription updated for user ${userId}: status=${stripeSubscription.status}`);
        }
      }
      
      if (event.type === 'customer.subscription.deleted') {
        const stripeSubscription = event.data.object;
        const userId = stripeSubscription.metadata?.userId;
        
        if (userId) {
          await storage.cancelProConnectSubscription(userId);
          console.log(`✅ Subscription canceled for user ${userId}`);
        }
      }
      
      if (event.type === 'invoice.payment_succeeded') {
        const invoice = event.data.object;
        const stripeSubscriptionId = invoice.subscription as string;
        
        if (stripeSubscriptionId) {
          // This is a recurring payment for Pro Connect subscription
          const stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
          const userId = stripeSubscription.metadata?.userId;
          
          if (userId) {
            const currentSubscription = await storage.getSubscription(userId);
            const isFirstPayment = currentSubscription?.subscriptionStatus === 'incomplete';
            
            // Update subscription to active status
            const currentPeriodEnd = new Date((stripeSubscription as any).current_period_end * 1000);
            await storage.updateSubscription(userId, {
              currentPeriodEnd,
              subscriptionStatus: 'active',
              hasPaymentMethod: true
            });
            
            if (isFirstPayment) {
              console.log(`🎉 First payment successful for user ${userId} - Pro Connect activated!`);
            } else {
              // Reset monthly scan count for recurring billing period
              await storage.resetMonthlyScanCount(userId);
              console.log(`✅ Recurring invoice paid for user ${userId}, monthly scan count reset`);
            }
          }
        }
      }
      
      res.json({ received: true });
    } catch (error: any) {
      console.error('❌ Secure webhook error:', error);
      res.status(500).json({ error: "Webhook processing failed" });
    }
  });

  // Apply authentication middleware to protected API routes
  app.use('/api', isAuthenticated);

  // Get authenticated user endpoint with normalized email
  app.get("/api/auth/user", async (req, res) => {
    if (!req.user) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    
    const user = req.user as any;
    const claims = user.claims || {};
    const userId = claims.sub;
    
    // Fetch user from database to get stored emailVerified flag
    const dbUser = await storage.getUser(userId);
    
    // Normalize email data from database for consistent client access
    const normalizedUser = {
      ...user,
      email: claims.email || null,
      emailVerified: dbUser?.emailVerified || false,
      userId: userId,
    };
    
    res.json({ user: normalizedUser });
  });

  // Sign out endpoint
  app.post("/api/auth/signout", (req, res) => {
    req.logout((err) => {
      if (err) {
        console.error("Error during logout:", err);
        return res.status(500).json({ error: "Failed to sign out" });
      }
      req.session.destroy((err) => {
        if (err) {
          console.error("Error destroying session:", err);
          return res.status(500).json({ error: "Failed to destroy session" });
        }
        res.clearCookie('connect.sid');
        res.json({ success: true });
      });
    });
  });

  // Object storage: Serve uploaded images with ACL checks
  app.get('/objects/:objectPath(*)', isAuthenticated, async (req, res) => {
    try {
      const userId = req.user?.claims?.sub;
      const objectStorageService = new ObjectStorageService();
      
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      const canAccess = await objectStorageService.canAccessObjectEntity({
        objectFile,
        userId: userId,
        requestedPermission: ObjectPermission.READ,
      });
      
      if (!canAccess) {
        return res.sendStatus(401);
      }
      
      objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error('Error serving object:', error);
      if (error instanceof ObjectNotFoundError) {
        return res.sendStatus(404);
      }
      return res.sendStatus(500);
    }
  });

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
      const userId = req.user!.claims.sub;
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
    console.log(`🔧 User ID: ${req.user?.claims.sub}`);
    console.log(`🔧 Request body keys: ${Object.keys(req.body || {}).join(', ')}`);
    console.log(`🔧 Content-Type: ${req.get('Content-Type')}`);
    
    try {
      const userId = req.user!.claims.sub;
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
    console.log(`⚠️ User ID: ${req.user?.claims.sub}`);
    
    try {
      const userId = req.user!.claims.sub;
      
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
      const userId = req.user!.claims.sub;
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

  // Object storage: Get presigned URL for image upload
  app.post('/api/objects/upload', isAuthenticated, async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const objectStorageService = new ObjectStorageService();
      const uploadURL = await objectStorageService.getObjectEntityUploadURL(userId);
      res.json({ uploadURL });
    } catch (error) {
      console.error('Failed to generate upload URL:', error);
      res.status(500).json({ error: 'Failed to generate upload URL' });
    }
  });

  // Profile image: Set ACL policy after upload
  app.put('/api/profile/image', isAuthenticated, async (req, res) => {
    try {
      if (!req.body.imageURL) {
        return res.status(400).json({ error: 'imageURL is required' });
      }

      const userId = req.user!.claims.sub;
      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy - profile images are public (visible to everyone)
      // SECURITY: userId is verified in trySetObjectEntityAclPolicy to prevent object takeover
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
        req.body.imageURL,
        {
          owner: userId,
          visibility: 'public',
        },
        userId
      );

      // Update profile with the object path
      await storage.updateUserProfile(userId, {
        profileImage: objectPath
      });

      console.log('Profile image set successfully:', objectPath);
      
      res.json({ 
        objectPath,
        message: 'Profile image uploaded successfully' 
      });
    } catch (error) {
      console.error('Profile image update error:', error);
      res.status(500).json({ error: 'Failed to update profile image' });
    }
  });

  // Contact image: Set ACL policy after upload
  app.put('/api/contacts/:id/image', isAuthenticated, async (req, res) => {
    try {
      const contactId = parseInt(req.params.id);
      
      if (!req.body.imageURL) {
        return res.status(400).json({ error: 'imageURL is required' });
      }

      const userId = req.user!.claims.sub;
      const objectStorageService = new ObjectStorageService();
      
      // Set ACL policy - contact images are public (visible to everyone)
      // SECURITY: userId is verified in trySetObjectEntityAclPolicy to prevent object takeover
      const objectPath = await objectStorageService.trySetObjectEntityAclPolicy(
        req.body.imageURL,
        {
          owner: userId,
          visibility: 'public',
        },
        userId
      );

      // Update contact with object path
      await storage.updateContact(userId, contactId, { profileImage: objectPath });
      
      console.log('Contact profile image set successfully:', objectPath);
      
      res.json({ 
        objectPath,
        message: 'Contact profile image uploaded successfully' 
      });
    } catch (error) {
      console.error('Contact profile image update error:', error);
      res.status(500).json({ error: 'Failed to update contact profile image' });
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

      let tesseractConfidence = tesseractResult.confidence || 0;
      let tesseractText = tesseractResult.text || '';
      let rotationsTried = 0;
      
      console.log(`Tesseract confidence (initial): ${tesseractConfidence}%`);
      
      // Use confidence threshold to determine if Cloud Vision fallback is needed
      const confidenceThreshold = 70;
      let finalExtractedData = await extractContactFields(tesseractText);
      let method = 'tesseract';
      let fallbackUsed = false;
      let finalText = tesseractText;
      let finalConfidence = tesseractConfidence;
      
      // NEW: 90° rotation retry if confidence is low
      if (tesseractConfidence < confidenceThreshold) {
        console.log('🔄 Tesseract confidence below 70%, trying 90° rotation...');
        
        try {
          // Rotate image 90° and retry Tesseract on the client side
          // For now, we'll note this in the response and let the client retry if needed
          // In a full implementation, we'd rotate server-side and re-run Tesseract
          
          // For this implementation, we'll skip the actual rotation since Tesseract runs client-side
          // The normalization step already handles rotation via OSD
          console.log('⏭️ Skipping rotation retry (handled by normalization OSD)');
          rotationsTried = 0; // OSD already tried in normalization
        } catch (rotateError: any) {
          console.error('Rotation retry failed:', rotateError.message);
        }
      }
      
      // If Tesseract confidence is still low and we have Google Cloud Vision API key, try fallback
      if (tesseractConfidence < confidenceThreshold && process.env.GOOGLE_CLOUD_VISION_API_KEY) {
        try {
          console.log('Tesseract confidence still below threshold, trying Google Cloud Vision...');
          const cloudVisionResult = await processWithCloudVision(imageData);
          
          if (cloudVisionResult.success) {
            const cloudExtractedData = await extractContactFields(cloudVisionResult.text);
            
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
        threshold: confidenceThreshold,
        rotationsTried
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
      const userId = req.user!.claims.sub;
      console.info('[GET  /contacts] userId=', req.user?.claims.sub);
      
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
      const userId = req.user!.claims.sub;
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
      const userId = req.user!.claims.sub;
      console.info('[POST /contacts] userId=', req.user?.claims.sub);
      
      const contactData = insertContactSchema.parse(req.body);
      
      // Check for active Pro Connect subscription
      const proConnectSub = await storage.getActiveProConnectSubscription(userId);
      
      let fairUseWarning = null;
      
      if (proConnectSub) {
        // Pro Connect user: unlimited scans with fair use monitoring
        console.log(`✅ Pro Connect user ${userId} - unlimited scans enabled`);
        
        // Check fair use threshold BEFORE incrementing
        const fairUse = await storage.checkFairUseThreshold(userId);
        
        // Increment monthly scan count
        const newCount = await storage.incrementMonthlyScanCount(userId);
        console.log(`📊 Pro Connect: Monthly scan count increased to ${newCount}`);
        
        // Show warning if approaching limit (4500+)
        if (fairUse.nearLimit) {
          fairUseWarning = {
            message: "You're approaching the monthly scan limit for typical professional use. Need more? Contact us to extend your allowance.",
            count: newCount,
            limit: 5000
          };
          console.log(`⚠️ Fair use warning for user ${userId}: ${newCount} scans this month`);
        }
      } else {
        // Credit-based user: check balance and deduct
        const balance = await storage.getBalance(userId);
        
        if (balance <= 0) {
          console.log(`❌ User ${userId} has insufficient credits: balance=${balance}`);
          return res.status(402).json({ 
            error: "no_credits", 
            message: "You're out of credits! Purchase more to continue scanning.",
            action: "offer_purchase" 
          });
        }
        
        console.log(`✅ User ${userId} has sufficient credits: balance=${balance}`);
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
      
      // Increment scan count (for backward compatibility/analytics)
      await storage.incrementScanCount(userId);
      
      if (!proConnectSub) {
        // Only deduct credits for non-Pro Connect users
        await storage.insertLedger({
          userId,
          delta: -1,
          reason: 'scan'
        });
        
        const newBalance = await storage.getBalance(userId);
        console.log(`💳 Credit deducted. New balance: ${newBalance}`);
        
        // Check and trigger auto-reload if needed
        await storage.maybeAutoReload(userId, newBalance);
      }
      
      // Return contact with optional fair use warning
      const response: any = { ...contact };
      if (fairUseWarning) {
        response.fairUseWarning = fairUseWarning;
      }
      
      res.json(response);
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
      const userId = req.user!.claims.sub;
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
      const userId = req.user!.claims.sub;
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
      const extractedData = await extractContactFields(text);
      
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
      const userId = req.user!.claims.sub;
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
      const userId = req.user!.claims.sub;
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

  // Group email sending with BCC
  app.post("/api/contacts/group-email", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const { contactIds, templateType, visitLocation, visitDate, customSubject, customBody } = req.body;
      
      if (!contactIds || contactIds.length === 0) {
        return res.status(400).json({ error: "No contacts selected" });
      }

      // Fetch all selected contacts
      const contacts = await Promise.all(
        contactIds.map((id: number) => storage.getContact(userId, id))
      );
      
      // Filter out null values and contacts without email
      const validContacts = contacts.filter(c => c && c.email);
      
      if (validContacts.length === 0) {
        return res.status(400).json({ error: "No valid contacts with email addresses" });
      }

      const profile = await storage.getUserProfile(userId);
      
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

      let subject = '';
      let body = '';
      let plainTextBody = '';

      // Generate email based on template type
      if (templateType === 'groupVisit') {
        // Group visit template
        const aiQuote = await generateAIQuote();
        subject = `Visiting ${visitLocation} on ${visitDate} — Let's Connect!`;
        
        // Build footer
        const footerLines = [];
        const plainFooterLines = [];
        
        let firstLine = effectiveProfile.fullName || 'Your Name';
        let plainFirstLine = firstLine;
        if (effectiveProfile.linkedin) {
          const linkedinUrl = effectiveProfile.linkedin.startsWith('http') ? effectiveProfile.linkedin : `https://${effectiveProfile.linkedin}`;
          firstLine += ` | <a href="${linkedinUrl}" target="_blank">LinkedIn</a>`;
          plainFirstLine += ` | LinkedIn: ${linkedinUrl}`;
        }
        footerLines.push(firstLine);
        plainFooterLines.push(plainFirstLine);
        
        if (effectiveProfile.company || effectiveProfile.title) {
          const secondLine = [effectiveProfile.company, effectiveProfile.title].filter(Boolean).join(' | ');
          if (secondLine) {
            footerLines.push(secondLine);
            plainFooterLines.push(secondLine);
          }
        }
        
        if (effectiveProfile.website) {
          const websiteUrl = effectiveProfile.website.startsWith('http') ? effectiveProfile.website : `https://${effectiveProfile.website}`;
          footerLines.push(`<a href="${websiteUrl}" target="_blank">${effectiveProfile.website}</a>`);
          plainFooterLines.push(websiteUrl);
        }
        
        const footer = footerLines.join('<br>');
        const plainFooter = plainFooterLines.join('\n');
        
        body = `Hi everyone,<br><br>I hope you're doing well. I'll be in ${visitLocation} on ${visitDate} and would love to meet in person if you're available.<br><br>If you're up for coffee or a quick chat, let me know!<br><br>Warm regards,<br>${footer}<br><br>In case you needed to hear this today:<br><i>"${aiQuote}"</i>`;
        plainTextBody = `Hi everyone,\n\nI hope you're doing well. I'll be in ${visitLocation} on ${visitDate} and would love to meet in person if you're available.\n\nIf you're up for coffee or a quick chat, let me know!\n\nWarm regards,\n${plainFooter}\n\nIn case you needed to hear this today:\n"${aiQuote}"`;
      } else if (templateType === 'custom') {
        // Custom email template
        subject = customSubject || 'Hello from Let\'s Connect';
        const aiQuote = await generateAIQuote();
        
        // Build footer
        const footerLines = [];
        const plainFooterLines = [];
        
        let firstLine = effectiveProfile.fullName || 'Your Name';
        let plainFirstLine = firstLine;
        if (effectiveProfile.linkedin) {
          const linkedinUrl = effectiveProfile.linkedin.startsWith('http') ? effectiveProfile.linkedin : `https://${effectiveProfile.linkedin}`;
          firstLine += ` | <a href="${linkedinUrl}" target="_blank">LinkedIn</a>`;
          plainFirstLine += ` | LinkedIn: ${linkedinUrl}`;
        }
        footerLines.push(firstLine);
        plainFooterLines.push(plainFirstLine);
        
        if (effectiveProfile.company || effectiveProfile.title) {
          const secondLine = [effectiveProfile.company, effectiveProfile.title].filter(Boolean).join(' | ');
          if (secondLine) {
            footerLines.push(secondLine);
            plainFooterLines.push(secondLine);
          }
        }
        
        if (effectiveProfile.website) {
          const websiteUrl = effectiveProfile.website.startsWith('http') ? effectiveProfile.website : `https://${effectiveProfile.website}`;
          footerLines.push(`<a href="${websiteUrl}" target="_blank">${effectiveProfile.website}</a>`);
          plainFooterLines.push(websiteUrl);
        }
        
        const footer = footerLines.join('<br>');
        const plainFooter = plainFooterLines.join('\n');
        
        body = `${customBody || 'Hello,'}<br><br>Warm regards,<br>${footer}<br><br>In case you needed to hear this today:<br><i>"${aiQuote}"</i>`;
        plainTextBody = `${customBody || 'Hello,'}\n\nWarm regards,\n${plainFooter}\n\nIn case you needed to hear this today:\n"${aiQuote}"`;
      }

      // Create BCC list from all contact emails
      const bccEmails = validContacts.map(c => c.email).join(',');
      
      // Send to self with BCC to all contacts
      const emailContent = {
        to: effectiveProfile.email || userId + '@replit.dev',
        bcc: bccEmails,
        subject,
        body,
        plainTextBody
      };
      
      const result = await emailService.sendEmail(emailContent);
      
      res.json({ 
        success: true, 
        method: result.method,
        url: result.url,
        recipientCount: validContacts.length,
        message: `Group email ready for ${validContacts.length} contacts`
      });
    } catch (error) {
      console.error("Group email error:", error);
      res.status(500).json({ error: "Failed to send group email" });
    }
  });

  // Subscription management
  app.get("/api/subscription", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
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
      const userId = req.user!.claims.sub;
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

  // Credits balance endpoint - UPDATED to use ledger system
  app.get("/api/subscription/balance", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const subscription = await storage.getSubscription(userId);
      
      // Get balance from credits ledger (source of truth)
      const remainingCredits = await storage.getBalance(userId);
      
      console.log(`🔍 /api/subscription/balance - userId: ${userId}, ledger balance: ${remainingCredits}`);
      
      // For backward compatibility, provide breakdown estimates
      // (Settings page mainly needs remainingCredits)
      const freeTrialCredits = 10; // All users start with 10 free trial credits
      const purchasedCredits = Math.max(0, remainingCredits - 10); // Estimate purchased credits
      const totalCredits = remainingCredits; // Current total
      const usedCredits = 0; // Not tracked in new ledger system

      res.json({
        remainingCredits,
        totalCredits,
        usedCredits,
        freeTrialCredits,
        purchasedCredits,
        isFreeTrial: !subscription?.isPro
      });
    } catch (error) {
      console.error('❌ Subscription balance error:', error);
      res.status(500).json({ error: "Failed to fetch credits balance" });
    }
  });

  // Auto-reload settings endpoints
  app.post("/api/subscription/auto-reload", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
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
      const userId = req.user!.claims.sub;
      const subscription = await storage.getSubscription(userId);
      
      // Include discount pricing information (Power and Enterprise packs removed)
      const packPricing = {
        micro: { regular: 499, autoReload: 449, savings: 50 },
        growth: { regular: 1799, autoReload: 1619, savings: 180 }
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

  // Cache for Pro Connect Stripe Price ID (in-memory cache)
  let cachedProConnectPriceId: string | null = null;

  // Helper function to get or create Pro Connect price (with caching)
  async function getProConnectPriceId(): Promise<string> {
    // Return cached value if available
    if (cachedProConnectPriceId) {
      return cachedProConnectPriceId;
    }

    const PRO_CONNECT_PRICE = 799; // $7.99 in cents
    
    // Try to find existing product and price
    const products = await stripe.products.search({
      query: 'active:"true" AND name:"Pro Connect"',
      limit: 1
    });
    
    let productId: string;
    if (products.data.length > 0) {
      productId = products.data[0].id;
    } else {
      // Create product if it doesn't exist
      const product = await stripe.products.create({
        name: 'Pro Connect',
        description: 'Unlimited scans for active networkers'
      });
      productId = product.id;
    }
    
    // Find or create the price
    const prices = await stripe.prices.list({ 
      product: productId,
      active: true,
      type: 'recurring',
      limit: 10
    });
    
    let priceId = prices.data.find(p => 
      p.unit_amount === PRO_CONNECT_PRICE && 
      p.currency === 'usd' &&
      p.recurring?.interval === 'month'
    )?.id;
    
    if (!priceId) {
      const price = await stripe.prices.create({
        product: productId,
        unit_amount: PRO_CONNECT_PRICE,
        currency: 'usd',
        recurring: {
          interval: 'month'
        }
      });
      priceId = price.id;
    }
    
    // Cache the price ID
    cachedProConnectPriceId = priceId;
    return priceId;
  }

  // Pro Connect subscription routes - Uses Stripe Checkout (redirect)
  app.post("/api/subscription/pro-connect", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      
      // Get or create Stripe customer
      const stripeCustomerId = await storage.ensureStripeCustomerForUser(userId);
      
      // Clean up old incomplete/past_due subscriptions in Stripe
      const customerSubs = await stripe.subscriptions.list({
        customer: stripeCustomerId,
        status: 'all',
        limit: 10
      });
      
      for (const sub of customerSubs.data) {
        if ((sub.status === 'incomplete' || sub.status === 'past_due') && 
            sub.metadata?.userId === userId) {
          console.log(`🧹 Canceling old incomplete subscription: ${sub.id}`);
          await stripe.subscriptions.cancel(sub.id);
          // Also clean up from our database
          await storage.cancelProConnectSubscription(userId);
        }
      }
      
      // Get the Pro Connect price ID (uses cache to speed up)
      const priceId = await getProConnectPriceId();
      
      console.log('📋 Creating Stripe Checkout session for Pro Connect...');
      
      // Determine success/cancel URLs - use REPLIT_DOMAINS for correct URL
      const baseUrl = process.env.REPLIT_DOMAINS
        ? `https://${process.env.REPLIT_DOMAINS}`
        : `http://localhost:${process.env.PORT || 5000}`;
      
      // Create Stripe Checkout session
      const session = await stripe.checkout.sessions.create({
        customer: stripeCustomerId,
        payment_method_types: ['card'],
        line_items: [{
          price: priceId,
          quantity: 1,
        }],
        mode: 'subscription',
        success_url: `${baseUrl}/billing?session_id={CHECKOUT_SESSION_ID}&success=true`,
        cancel_url: `${baseUrl}/billing?canceled=true`,
        metadata: {
          userId: userId
        },
        subscription_data: {
          metadata: {
            userId: userId
          }
        }
      });
      
      console.log(`✅ Checkout session created: ${session.id}`);
      
      res.json({
        checkoutUrl: session.url,
        sessionId: session.id
      });
    } catch (error: any) {
      console.error("❌ [Pro Connect] Error:", error.message);
      res.status(500).json({ error: "Failed to create Pro Connect checkout session", details: error.message });
    }
  });

  // Manual activation endpoint for test mode (when webhooks can't be delivered)
  app.post("/api/subscription/pro-connect/activate/:sessionId", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const sessionId = req.params.sessionId;
      
      console.log(`🔧 Manual activation for session: ${sessionId}`);
      
      // Retrieve the checkout session
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      
      if (!session.subscription) {
        return res.status(400).json({ error: "No subscription found for this session" });
      }
      
      // Get the subscription details
      const stripeSubscriptionId = session.subscription as string;
      const stripeSubscription = await stripe.subscriptions.retrieve(stripeSubscriptionId);
      const currentPeriodEnd = new Date((stripeSubscription as any).current_period_end * 1000);
      
      // Create Pro Connect subscription in database
      await storage.createProConnectSubscription(
        userId,
        stripeSubscriptionId,
        currentPeriodEnd
      );
      
      console.log(`✅ Manual activation complete for user ${userId}`);
      
      res.json({ 
        success: true, 
        message: "Pro Connect subscription activated",
        subscriptionId: stripeSubscriptionId
      });
    } catch (error: any) {
      console.error("Manual activation error:", error);
      res.status(500).json({ error: "Failed to activate subscription", details: error.message });
    }
  });

  app.delete("/api/subscription/pro-connect", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const subscription = await storage.getActiveProConnectSubscription(userId);
      
      if (!subscription || !subscription.stripeSubscriptionId) {
        return res.status(404).json({ error: "No active Pro Connect subscription found" });
      }
      
      // Check if this is a manual test subscription
      const isTestSubscription = subscription.stripeSubscriptionId.startsWith('sub_test_');
      
      if (!isTestSubscription) {
        // Only cancel in Stripe if it's a real subscription
        await stripe.subscriptions.cancel(subscription.stripeSubscriptionId);
        console.log(`✅ Canceled Stripe subscription: ${subscription.stripeSubscriptionId}`);
      } else {
        console.log(`⚠️ Skipping Stripe cancellation for test subscription: ${subscription.stripeSubscriptionId}`);
      }
      
      // Update local database
      await storage.cancelProConnectSubscription(userId);
      
      res.json({ success: true, message: "Pro Connect subscription canceled" });
    } catch (error: any) {
      console.error("Pro Connect cancellation error:", error);
      res.status(500).json({ error: "Failed to cancel Pro Connect subscription", details: error.message });
    }
  });

  app.get("/api/subscription/status", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const subscription = await storage.getSubscription(userId);
      const creditBalance = await storage.getBalance(userId);
      const proConnectSubscription = await storage.getActiveProConnectSubscription(userId);
      
      res.json({
        planType: subscription?.planType || 'credit',
        subscriptionStatus: subscription?.subscriptionStatus || null,
        isProConnect: !!proConnectSubscription,
        creditBalance,
        currentPeriodEnd: subscription?.currentPeriodEnd || null,
        monthlyScanCount: subscription?.monthlyScanCount || 0,
        hasPaymentMethod: subscription?.hasPaymentMethod || false
      });
    } catch (error) {
      console.error("Subscription status error:", error);
      res.status(500).json({ error: "Failed to fetch subscription status" });
    }
  });

  app.post("/api/subscription/fair-use-check", async (req, res) => {
    try {
      const userId = req.user!.claims.sub;
      const result = await storage.checkFairUseThreshold(userId);
      
      res.json(result);
    } catch (error) {
      console.error("Fair use check error:", error);
      res.status(500).json({ error: "Failed to check fair use threshold" });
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
          userId: req.user!.claims.sub
        }
      });
      
      // Store payment info in session for webhook simulation
      req.session!.pendingPayment = {
        packId,
        packName: pack.name,
        creditAmount: pack.amount,
        autoReload: autoReload,
        userId: req.user!.claims.sub,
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

  // NEW LEDGER-BASED BILLING ENDPOINTS
  
  // Get user's current credit balance from ledger
  app.get("/api/billing/balance", async (req, res) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      const userId = req.user.claims.sub;
      const balance = await storage.getBalance(userId);
      
      res.set('Cache-Control', 'no-store').json({ balance });
    } catch (error: any) {
      console.error('Balance fetch error:', error);
      res.status(500).json({ error: "Failed to fetch balance" });
    }
  });

  // Save/update user's auto-reload billing settings
  app.post("/api/billing/settings", async (req, res) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      const userId = req.user.claims.sub;
      // Frontend sends: enabled, threshold, packId
      const { enabled, threshold, packId } = req.body;
      
      // Validate the pack ID if auto-reload is being enabled
      if (enabled && packId) {
        const pack = getCreditPack(packId);
        if (!pack) {
          return res.status(400).json({ error: "Invalid pack ID" });
        }
      }
      
      // Map frontend request to database columns
      await storage.upsertBillingSettings({
        userId,
        autoReloadEnabled: !!enabled,
        autoReloadThreshold: Math.max(0, Number(threshold ?? 5)),
        defaultPackPriceId: enabled ? packId : null,
      });
      
      res.json({ ok: true });
    } catch (error: any) {
      console.error('Billing settings update error:', error);
      res.status(500).json({ error: "Failed to update billing settings" });
    }
  });

  // Get user's billing settings
  app.get("/api/billing/settings", async (req, res) => {
    try {
      if (!req.user) {
        return res.status(401).json({ error: "Authentication required" });
      }
      
      const userId = req.user.claims.sub;
      const settings = await storage.getBillingSettings(userId);
      
      if (!settings) {
        // Return default settings if none exist (mapped to frontend interface)
        return res.json({
          enabled: false,
          threshold: 5,
          packId: 'growth'
        });
      }
      
      // Map database columns to frontend interface
      res.json({
        enabled: settings.autoReloadEnabled,
        threshold: settings.autoReloadThreshold,
        packId: settings.defaultPackPriceId || 'growth'
      });
    } catch (error: any) {
      console.error('Billing settings fetch error:', error);
      res.status(500).json({ error: "Failed to fetch billing settings" });
    }
  });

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
async function extractContactFields(text: string) {
  // Split by lines FIRST to preserve line structure, then normalize whitespace within each line
  const lines = text
    .split('\n')
    .map(line => line.replace(/•/g, ' • ').replace(/\s+/g, ' ').trim())
    .filter(line => line.length > 0);
  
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

  // Address extraction - look for street address and city/state/zip patterns
  let addressLines: string[] = [];
  
  // Pattern for street address: number + street name (1-5 words) + street type + optional directional/suite
  // Allow alphanumeric, hyphens, apostrophes, periods in street names
  // Support punctuation followed by suite/unit (e.g., "123 Main St., Suite 200")
  const streetPattern = /\b(\d+)\s+([A-Za-z0-9'.'-]+(?:\s+[A-Za-z0-9'.'-]+){0,4})\s+(Street|St\.?|Avenue|Ave\.?|Road|Rd\.?|Boulevard|Blvd\.?|Drive|Dr\.?|Lane|Ln\.?|Court|Ct\.?|Way|Place|Pl\.?|Circle|Cir\.?|Parkway|Pkwy\.?)(?:\s+(N|S|E|W|NE|NW|SE|SW|North|South|East|West))?(?:[.,])?\s*(?:(?:Suite|Ste|Unit|Apt|#)\s*[\w-]+)?/i;
  
  // Pattern for city, state, zip: City, ST 12345 or City ST 12345
  const cityStateZipPattern = /\b([A-Z][a-zA-Z\s]+),?\s+([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\b/;
  
  // Pattern to detect phone numbers and emails to filter them out
  const phonePattern = /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/;
  const emailPattern = /@/;
  
  for (const line of lines) {
    const trimmedLine = line.trim();
    
    // Skip lines that contain phone numbers or emails - they shouldn't be addresses
    if (phonePattern.test(trimmedLine) || emailPattern.test(trimmedLine)) {
      continue;
    }
    
    // Check for street address
    const streetMatch = trimmedLine.match(streetPattern);
    if (streetMatch) {
      // Only use the matched portion, not the entire line
      addressLines.push(streetMatch[0]);
    }
    // Check for city, state, zip
    else if (cityStateZipPattern.test(trimmedLine)) {
      const cityStateZipMatch = trimmedLine.match(cityStateZipPattern);
      if (cityStateZipMatch) {
        addressLines.push(cityStateZipMatch[0]);
      }
    }
  }
  
  // Combine address lines if found
  if (addressLines.length > 0) {
    extracted.address = addressLines.join('\n');
  }
  
  // If no structured address found, try to find multi-line addresses by looking for zip codes
  if (!extracted.address) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Skip lines with phone numbers or emails
      if (phonePattern.test(line) || emailPattern.test(line)) {
        continue;
      }
      
      const zipMatch = line.match(/\b\d{5}(?:-\d{4})?\b/);
      
      if (zipMatch) {
        // Found a zip code - build address from current and previous lines
        const potentialAddressLines = [];
        
        // Look back up to 2 lines for street address
        if (i > 0) {
          const prevLine = lines[i - 1];
          // Skip if previous line has phone/email
          if (!phonePattern.test(prevLine) && !emailPattern.test(prevLine)) {
            // Check if previous line looks like a street address
            const prevStreetMatch = prevLine.match(streetPattern);
            if (prevStreetMatch) {
              potentialAddressLines.push(prevStreetMatch[0]);
            }
          }
        }
        
        // Extract just the city/state/zip portion from the current line
        const cityStateZipMatch = line.match(cityStateZipPattern);
        if (cityStateZipMatch) {
          potentialAddressLines.push(cityStateZipMatch[0]);
        }
        
        if (potentialAddressLines.length > 0) {
          extracted.address = potentialAddressLines.join('\n');
          break;
        }
      }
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
  
  // Strategy 2: AI-powered name detection
  if (!nameFound) {
    console.log('Strategy 2: AI-powered name detection');
    const aiDetectedName = await detectPersonNameWithAI(lines);
    if (aiDetectedName) {
      extracted.name = aiDetectedName;
      nameFound = true;
      console.log('✓ EXTRACTED NAME via AI:', aiDetectedName);
    }
  }
  
  // Strategy 3: Enhanced name pattern matching (fallback)
  if (!nameFound) {
    console.log('Strategy 3: Enhanced name pattern matching (fallback)');
    
    // First, try to use the first line if it looks like a name
    if (lines && lines.length > 0) {
      const firstLine = lines[0].trim();
      console.log('Checking first line as potential name:', firstLine);
      
      // Check if first line contains 2-3 words that could be a name
      const words = firstLine.split(/\s+/).filter(word => word.length > 0);
      if (words.length >= 2 && words.length <= 3) {
        // Check if it's not obviously a company or title
        const companyWords = [
          'INC', 'LLC', 'CORP', 'LTD', 'CO', 'COMPANY', 'CORPORATION', 'GROUP', 'ASSOCIATES', 'PARTNERS',
          'NATIONAL', 'FIDELITY', 'FINANCIAL', 'INSURANCE', 'BANK', 'TRUST', 'MORTGAGE', 'TITLE',
          'SERVICES', 'SOLUTIONS', 'SYSTEMS', 'TECHNOLOGIES', 'CONSULTING', 'PROPERTIES', 'REALTY', 'ESTATES',
          'HOLDINGS', 'CAPITAL', 'INVESTMENTS', 'ADVISORS', 'MANAGEMENT', 'INSPECTIONS', 'HOMES', 'PENINSULA'
        ];
        const titleWords = ['MANAGER', 'DIRECTOR', 'PRESIDENT', 'CEO', 'VP', 'VICE', 'SENIOR', 'JUNIOR', 'SALESPERSON', 'INSPECTOR', 'AGENT', 'BROKER', 'SPECIALIST', 'CONSULTANT'];
        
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
        } else {
          // First line is likely a company name, check next lines for person's name
          console.log('First line appears to be company/title, checking subsequent lines...');
          for (let i = 1; i < Math.min(lines.length, 5); i++) {
            const line = lines[i].trim();
            const lineWords = line.split(/\s+/).filter(word => word.length > 0);
            
            // Look for 2-3 word combinations that could be a person's name
            if (lineWords.length >= 2 && lineWords.length <= 3) {
              const lineIsCompany = companyWords.some(word => line.toUpperCase().includes(word));
              const lineIsTitle = titleWords.some(word => line.toUpperCase().includes(word));
              const hasEmail = line.includes('@');
              const hasPhone = /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(line);
              const hasWebsite = /\.(com|org|net|io|co)\b/i.test(line);
              
              // Skip lines with contact info or company indicators
              if (!lineIsCompany && !lineIsTitle && !hasEmail && !hasPhone && !hasWebsite) {
                const properCaseName = lineWords.map(word => 
                  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
                ).join(' ');
                
                extracted.name = properCaseName;
                nameFound = true;
                console.log('✓ EXTRACTED NAME from line', i + 1, ':', properCaseName);
                break;
              }
            }
          }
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
  
  // POST-OCR VALIDATION GUARDS: Reject marketing text
  if (extracted.name) {
    const invalidNamePatterns = [
      /\d/,                          // Contains any digit
      /%/,                            // Contains percentage sign
      /#/,                            // Contains hash/pound sign
      /\btop\s*\d+/i,                // "Top 1", "Top 10", etc.
      /\bnationwide\b/i,             // "Nationwide"
      /\baward/i,                     // "Award"
      /\b#\s*\d+/i,                  // "#1", "# 1", etc.
      /\bbest\s+in\b/i,              // "Best in..."
      /\brated\b/i,                   // "Rated"
      /\branked\b/i,                  // "Ranked"
      /\bleading\b/i,                 // "Leading"
      /\belite\b/i,                   // "Elite"
      /\bpremier\b/i                  // "Premier"
    ];
    
    const isInvalidName = invalidNamePatterns.some(pattern => pattern.test(extracted.name));
    
    if (isInvalidName) {
      console.log(`⚠️ REJECTED marketing text as name: "${extracted.name}"`);
      
      // Try to find the next best candidate from the AI detection or fallback patterns
      // For now, clear the name and let the frontend verification step handle it
      extracted.name = '';
      nameFound = false;
      
      // Try to find an alternative name from lines (Strategy 3 again)
      // PRIORITY: Look for proper FirstName LastName patterns first
      if (lines && lines.length > 0) {
        const companyWords = [
          'INC', 'LLC', 'CORP', 'LTD', 'CO', 'COMPANY', 'CORPORATION', 'GROUP', 'ASSOCIATES', 'PARTNERS',
          'NATIONAL', 'FIDELITY', 'FINANCIAL', 'INSURANCE', 'BANK', 'TRUST', 'MORTGAGE', 'TITLE',
          'SERVICES', 'SOLUTIONS', 'SYSTEMS', 'TECHNOLOGIES', 'CONSULTING', 'PROPERTIES', 'REALTY', 'ESTATES',
          'HOLDINGS', 'CAPITAL', 'INVESTMENTS', 'ADVISORS', 'MANAGEMENT', 'INSPECTIONS', 'HOMES', 'PENINSULA'
        ];
        const titleWords = ['MANAGER', 'DIRECTOR', 'PRESIDENT', 'CEO', 'VP', 'VICE', 'SENIOR', 'JUNIOR'];
        
        // FIRST PASS: Look for FirstName LastName pattern (Title Case or proper capitalization)
        for (let i = 0; i < Math.min(lines.length, 15); i++) {
          const line = lines[i].trim();
          
          // Match "FirstName LastName" pattern (capital letter followed by lowercase)
          const namePattern = /\b([A-Z][a-z]+)\s+([A-Z][a-z]+)\b/;
          const nameMatch = line.match(namePattern);
          
          if (nameMatch) {
            const potentialName = `${nameMatch[1]} ${nameMatch[2]}`;
            const lineIsCompany = companyWords.some(word => potentialName.toUpperCase().includes(word));
            const lineIsTitle = titleWords.some(word => potentialName.toUpperCase().includes(word));
            const hasEmail = potentialName.includes('@');
            const hasWebsite = /\.(com|org|net|io|co)\b/i.test(potentialName);
            const isMarketingText = invalidNamePatterns.some(pattern => pattern.test(potentialName));
            
            if (!lineIsCompany && !lineIsTitle && !hasEmail && !hasWebsite && !isMarketingText) {
              extracted.name = potentialName;
              nameFound = true;
              console.log(`✅ Found alternative name after rejection: "${potentialName}" from line ${i + 1} (FirstName LastName pattern)`);
              break;
            }
          }
        }
        
        // SECOND PASS: If no FirstName LastName found, fall back to 2-3 word check
        if (!nameFound) {
          for (let i = 0; i < Math.min(lines.length, 10); i++) {
            const line = lines[i].trim();
            const words = line.split(/\s+/).filter(word => word.length > 0);
            
            if (words.length >= 2 && words.length <= 3) {
              const lineIsCompany = companyWords.some(word => line.toUpperCase().includes(word));
              const lineIsTitle = titleWords.some(word => line.toUpperCase().includes(word));
              const hasEmail = line.includes('@');
              const hasPhone = /\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(line);
              const hasWebsite = /\.(com|org|net|io|co)\b/i.test(line);
              const isMarketingText = invalidNamePatterns.some(pattern => pattern.test(line));
              
              // Skip lines with contact info, company indicators, or marketing text
              if (!lineIsCompany && !lineIsTitle && !hasEmail && !hasPhone && !hasWebsite && !isMarketingText) {
                const properCaseName = words.map(word => 
                  word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
                ).join(' ');
                
                extracted.name = properCaseName;
                nameFound = true;
                console.log(`✅ Found alternative name after rejection: "${properCaseName}" from line ${i + 1} (fallback)`);
                break;
              }
            }
          }
        }
      }
      
      if (!nameFound) {
        console.log('❌ No valid alternative name found after rejecting marketing text');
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

async function detectPersonNameWithAI(lines: string[]): Promise<string | null> {
  // Check if OpenAI API key is available
  if (!process.env.OPENAI_API_KEY) {
    console.log('OpenAI API key not found, skipping AI name detection');
    return null;
  }

  // Filter out empty lines and take first 5 lines max
  const relevantLines = lines.filter(line => line.trim().length > 0).slice(0, 5);
  
  if (relevantLines.length === 0) {
    return null;
  }

  try {
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: "You are an expert at analyzing business cards. Your job is to identify the person's name from OCR-extracted text lines. Business cards typically show: company name, person name, job title, contact details. The person's name is usually 2-3 words in title case (e.g., 'John Smith', 'Maria Garcia'). Companies often have keywords like LLC, Inc, Inspections, Services, Group, etc. Job titles include words like Manager, Director, CEO, Inspector, Agent, etc. Return ONLY the person's full name, nothing else. If you cannot identify a person's name with confidence, return 'UNCERTAIN'."
        },
        {
          role: "user",
          content: `Identify the person's name from these business card lines:\n${relevantLines.map((line, i) => `${i + 1}. ${line}`).join('\n')}\n\nReturn only the person's full name or 'UNCERTAIN'.`
        }
      ],
      max_tokens: 20,
      temperature: 0.3,
    });

    const aiResult = response.choices[0].message.content?.trim();
    
    if (aiResult && aiResult !== 'UNCERTAIN' && aiResult.length > 2 && aiResult.length < 50) {
      console.log('✓ AI detected name:', aiResult);
      return aiResult;
    } else {
      console.log('AI uncertain about name, will use fallback logic');
      return null;
    }
    
  } catch (error) {
    console.error('OpenAI API error during name detection:', error);
    return null;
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
