import { pgTable, text, serial, integer, boolean, timestamp, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const userProfiles = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  fullName: text("full_name"),
  email: text("email"),
  title: text("title"),
  company: text("company"),
  phone: text("phone"),
  website: text("website"),
  linkedin: text("linkedin"),
  leadMagnetUrl: text("lead_magnet_url"),
  leadMagnetFile: text("lead_magnet_file"), // Store file path or URL to uploaded file
  bookMeetingUrl: text("book_meeting_url"),
  profileImage: text("profile_image"), // Store profile image file path
  autoSave: boolean("auto_save").default(true), // App setting: Auto-save scanned contacts
  highQualityOCR: boolean("high_quality_ocr").default(true), // App setting: High-quality OCR processing
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  title: text("title"),
  company: text("company"),
  email: text("email"),
  phone: text("phone"),
  address: text("address"),
  website: text("website"),
  notes: text("notes"),
  meetingLocation: text("meeting_location"), // Where/when the user met this contact
  scanDate: timestamp("scan_date").defaultNow().notNull(),
  isVerified: boolean("is_verified").default(false),
  rawOcrData: json("raw_ocr_data"),
  ocrConfidence: integer("ocr_confidence"),
  profileImage: text("profile_image"), // Store contact profile image file path
});

export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  stripeCustomerId: text("stripe_customer_id"),
  isPro: boolean("is_pro").default(false),
  plan: text("plan"), // 'Micro Pack', 'Growth Pack', 'Power Pack', 'Enterprise Pack'
  isEnterprise: boolean("is_enterprise").default(false),
  trialStartDate: timestamp("trial_start_date"),
  trialEndDate: timestamp("trial_end_date"),
  purchaseDate: timestamp("purchase_date"),
  scanCount: integer("scan_count").default(0),
  exportCount: integer("export_count").default(0),
  // Payment method tracking
  hasPaymentMethod: boolean("has_payment_method").default(false),
  // Auto-reload settings
  autoReloadEnabled: boolean("auto_reload_enabled").default(false),
  autoReloadThreshold: integer("auto_reload_threshold").default(5), // Trigger when credits <= this number
  autoReloadPackId: text("auto_reload_pack_id").default('growth'), // Which pack to auto-purchase
  autoReloadAmount: integer("auto_reload_amount").default(250), // Credits to add
  autoReloadPrice: integer("auto_reload_price").default(1797), // Price in cents
  lastAutoReload: timestamp("last_auto_reload"), // Track last auto-reload
  purchasedCredits: integer("purchased_credits").default(0), // Track purchased credits separately
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailTemplates = pgTable("email_templates", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  isDefault: boolean("is_default").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailAccounts = pgTable("email_accounts", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull().references(() => users.id),
  provider: text("provider").notNull(), // 'gmail' or 'outlook'
  email: text("email").notNull(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  tokenExpiry: timestamp("token_expiry"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const webhookEvents = pgTable("webhook_events", {
  id: serial("id").primaryKey(),
  eventId: text("event_id").notNull().unique(), // Stripe event ID or PaymentIntent ID for idempotency
  eventType: text("event_type").notNull(), // payment_intent.succeeded, setup_intent.succeeded, etc.
  paymentIntentId: text("payment_intent_id"), // For payment events
  userId: integer("user_id"), // Optional - may not be available for all events
  processed: boolean("processed").default(true).notNull(),
  processingError: text("processing_error"), // Store any processing errors
  rawData: json("raw_data"), // Store the raw webhook event data for debugging
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertUserProfileSchema = createInsertSchema(userProfiles).omit({
  id: true,
  userId: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  fullName: z.string().optional(),
  email: z.string().email().optional().or(z.literal('')),
  title: z.string().optional(),
  company: z.string().optional(),
  phone: z.string().optional(),
  website: z.string().optional(),
  linkedin: z.string().optional(),
  leadMagnetUrl: z.string().optional(),
  leadMagnetFile: z.string().optional(),
  bookMeetingUrl: z.string().optional(),
});

export const insertContactSchema = createInsertSchema(contacts).omit({
  id: true,
  userId: true,
  scanDate: true,
});

export const insertSubscriptionSchema = createInsertSchema(subscriptions).omit({
  id: true,
  createdAt: true,
});

export const insertEmailTemplateSchema = createInsertSchema(emailTemplates).omit({
  id: true,
  createdAt: true,
});

export const insertEmailAccountSchema = createInsertSchema(emailAccounts).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertWebhookEventSchema = createInsertSchema(webhookEvents).omit({
  id: true,
  createdAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile = typeof userProfiles.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contacts.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertEmailTemplate = z.infer<typeof insertEmailTemplateSchema>;
export type EmailTemplate = typeof emailTemplates.$inferSelect;
export type InsertEmailAccount = z.infer<typeof insertEmailAccountSchema>;
export type EmailAccount = typeof emailAccounts.$inferSelect;
export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;
export type WebhookEvent = typeof webhookEvents.$inferSelect;
