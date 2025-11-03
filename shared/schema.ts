import { pgTable, text, serial, integer, boolean, timestamp, json, varchar, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";

// Session storage table for Replit Auth
// Reference: blueprint:javascript_log_in_with_replit
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: json("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// User storage table for Replit Auth
// Reference: blueprint:javascript_log_in_with_replit
// Changed from serial id to text to support Replit Auth's sub claim (string-based user ID)
export const users = pgTable("users", {
  id: text("id").primaryKey(), // Replit Auth sub claim (e.g., '927070657')
  email: text("email"),
  emailVerified: boolean("email_verified").default(false), // Track if email is verified by OAuth provider
  firstName: text("first_name"),
  lastName: text("last_name"),
  profileImageUrl: text("profile_image_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const userProfiles = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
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
  updatedAt: timestamp("updated_at").notNull(),
});

export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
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
  userId: text("user_id").notNull().references(() => users.id),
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
  // Pro Connect subscription fields
  stripeSubscriptionId: text("stripe_subscription_id"), // Stripe recurring subscription ID
  planType: text("plan_type").default('credit'), // 'credit' for pay-as-you-go, 'pro_connect' for unlimited subscription
  subscriptionStatus: text("subscription_status"), // 'active', 'canceled', 'past_due', 'incomplete', etc.
  currentPeriodEnd: timestamp("current_period_end"), // When the subscription renews
  monthlyScanCount: integer("monthly_scan_count").default(0), // Track scans per billing period for fair use (Pro Connect only)
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const emailTemplates = pgTable("email_templates", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id),
  name: text("name").notNull(),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  isDefault: boolean("is_default").default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});


export const webhookEvents = pgTable("webhook_events", {
  id: serial("id").primaryKey(),
  eventId: text("event_id").notNull().unique(), // Stripe event ID or PaymentIntent ID for idempotency
  eventType: text("event_type").notNull(), // payment_intent.succeeded, setup_intent.succeeded, etc.
  paymentIntentId: text("payment_intent_id"), // For payment events
  userId: text("user_id"), // Optional - may not be available for all events
  processed: boolean("processed").default(true).notNull(),
  processingError: text("processing_error"), // Store any processing errors
  rawData: json("raw_data"), // Store the raw webhook event data for debugging
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Credits ledger: append-only audit trail for all credit movements
export const creditsLedger = pgTable("credits_ledger", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  delta: integer("delta").notNull(), // +add (purchase, free trial) / -spend (scan)
  reason: text("reason").notNull(), // 'free_trial', 'pack:micro', 'pack:growth', 'scan', 'autoreload:growth', 'refund'
  stripeEventId: text("stripe_event_id").unique(), // For webhook idempotency - prevents double-processing
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// Per-user auto-reload settings
export const usersBillingSettings = pgTable("users_billing_settings", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  autoReloadEnabled: boolean("auto_reload_enabled").notNull().default(false),
  autoReloadThreshold: integer("auto_reload_threshold").notNull().default(5), // Trigger when balance <= this
  defaultPackPriceId: text("default_pack_price_id"), // Stripe price ID (e.g., 'price_micro', 'price_growth')
  pendingAutoReloadAt: timestamp("pending_auto_reload_at"), // Timestamp of last auto-reload attempt for idempotency
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Zod schemas for Replit Auth users
export const upsertUserSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  emailVerified: z.boolean().optional(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  profileImageUrl: z.string().nullable(),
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


export const insertWebhookEventSchema = createInsertSchema(webhookEvents).omit({
  id: true,
  createdAt: true,
});

export const insertCreditsLedgerSchema = createInsertSchema(creditsLedger).omit({
  id: true,
  createdAt: true,
});

export const insertUsersBillingSettingsSchema = createInsertSchema(usersBillingSettings).omit({
  updatedAt: true,
});

export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile = typeof userProfiles.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Contact = typeof contacts.$inferSelect;
export type InsertSubscription = z.infer<typeof insertSubscriptionSchema>;
export type Subscription = typeof subscriptions.$inferSelect;
export type InsertEmailTemplate = z.infer<typeof insertEmailTemplateSchema>;
export type EmailTemplate = typeof emailTemplates.$inferSelect;
export type InsertWebhookEvent = z.infer<typeof insertWebhookEventSchema>;
export type WebhookEvent = typeof webhookEvents.$inferSelect;
export type InsertCreditsLedger = z.infer<typeof insertCreditsLedgerSchema>;
export type CreditsLedger = typeof creditsLedger.$inferSelect;
export type InsertUsersBillingSettings = z.infer<typeof insertUsersBillingSettingsSchema>;
export type UsersBillingSettings = typeof usersBillingSettings.$inferSelect;
