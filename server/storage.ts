import { 
  users, 
  userProfiles,
  contacts,
  subscriptions,
  emailTemplates,
  webhookEvents,
  creditsLedger,
  usersBillingSettings,
  type User, 
  type UpsertUser,
  type UserProfile,
  type InsertUserProfile,
  type Contact,
  type InsertContact,
  type Subscription,
  type InsertSubscription,
  type EmailTemplate,
  type InsertEmailTemplate,
  type WebhookEvent,
  type InsertWebhookEvent,
  type CreditsLedger,
  type InsertCreditsLedger,
  type UsersBillingSettings,
  type InsertUsersBillingSettings
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, ilike, and, or, sql, sum } from "drizzle-orm";
import Stripe from "stripe";
import { getCreditPack } from "./credit-packs";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);

export interface IStorage {
  // Users - Reference: blueprint:javascript_log_in_with_replit
  getUser(id: string): Promise<User | undefined>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // User Profiles
  getUserProfile(userId: string): Promise<UserProfile | undefined>;
  createUserProfile(profile: InsertUserProfile & { userId: string }): Promise<UserProfile>;
  updateUserProfile(userId: string, profile: Partial<InsertUserProfile>): Promise<UserProfile>;
  
  // Contacts
  getContacts(userId: string, searchQuery?: string): Promise<Contact[]>;
  getContact(userId: string, id: number): Promise<Contact | undefined>;
  createContact(contact: InsertContact & { userId: string }): Promise<Contact>;
  updateContact(userId: string, id: number, contact: Partial<InsertContact>): Promise<Contact>;
  deleteContact(userId: string, id: number): Promise<void>;
  
  // Subscriptions
  getSubscription(userId: string): Promise<Subscription | undefined>;
  createSubscription(subscription: InsertSubscription): Promise<Subscription>;
  updateSubscription(userId: string, subscription: Partial<InsertSubscription>): Promise<Subscription>;
  incrementScanCount(userId: string): Promise<void>;
  incrementExportCount(userId: string): Promise<void>;
  checkAutoReload(userId: string): Promise<boolean>; // Check if auto-reload should trigger
  triggerAutoReload(userId: string): Promise<boolean>; // Execute auto-reload purchase
  
  // Pro Connect subscription management
  createProConnectSubscription(userId: string, stripeSubscriptionId: string, currentPeriodEnd: Date): Promise<Subscription>;
  cancelProConnectSubscription(userId: string): Promise<Subscription>;
  getActiveProConnectSubscription(userId: string): Promise<Subscription | null>; // Returns active Pro Connect subscription or null
  getIncompleteProConnectSubscription(userId: string): Promise<Subscription | null>; // Returns incomplete/past_due Pro Connect subscription or null
  incrementMonthlyScanCount(userId: string): Promise<number>; // Increment and return new count
  resetMonthlyScanCount(userId: string): Promise<void>; // Reset count to 0 (for billing period reset)
  checkFairUseThreshold(userId: string): Promise<{ count: number; nearLimit: boolean }>; // Check if approaching 5k limit
  
  // Credits Ledger - new ledger-based credit system
  getBalance(userId: string): Promise<number>; // Get current credit balance from ledger
  insertLedger(entry: InsertCreditsLedger): Promise<CreditsLedger>; // Add entry to ledger
  ledgerEventExists(stripeEventId: string): Promise<boolean>; // Check if Stripe event already processed
  hasAnyLedgerEntries(userId: string): Promise<boolean>; // Check if user has any ledger entries (for new user detection)
  ensureStripeCustomerForUser(userId: string): Promise<string>; // Get or create Stripe customer ID
  maybeAutoReload(userId: string, currentBalance: number): Promise<void>; // Check and trigger auto-reload if needed (ledger-based)
  
  // Billing Settings - auto-reload preferences
  getBillingSettings(userId: string): Promise<UsersBillingSettings | undefined>;
  upsertBillingSettings(settings: InsertUsersBillingSettings): Promise<UsersBillingSettings>;
  clearPendingAutoReload(userId: string): Promise<void>; // Clear pending auto-reload flag after successful webhook processing
  
  // Email Templates
  getEmailTemplates(userId: string): Promise<EmailTemplate[]>;
  getDefaultEmailTemplate(userId: string): Promise<EmailTemplate | undefined>;
  createEmailTemplate(template: InsertEmailTemplate): Promise<EmailTemplate>;
  
  
  // Webhook Events (for idempotency protection)
  isWebhookProcessed(eventId: string): Promise<boolean>;
  recordWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent>;
  markWebhookProcessed(eventId: string, error?: string): Promise<void>;
  
  // Admin Statistics
  getAdminStats(): Promise<{
    totalUsers: number;
    trialUsers: number;
    paidUsers: number;
    totalRevenue: number;
    totalScans: number;
    totalExports: number;
    avgScansPerUser: number;
    recentSignups: number;
    autoReloadUsers: number;
    topUsers: Array<{
      id: string;
      email: string | null;
      scanCount: number;
      purchasedCredits: number;
      createdAt: string;
    }>;
    recentActivity: Array<{
      type: string;
      count: number;
      date: string;
    }>;
  }>;
}

export class DatabaseStorage implements IStorage {
  // Reference: blueprint:javascript_log_in_with_replit
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getUserProfile(userId: string): Promise<UserProfile | undefined> {
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
    return profile || undefined;
  }

  async createUserProfile(profile: InsertUserProfile & { userId: string }): Promise<UserProfile> {
    const [newProfile] = await db
      .insert(userProfiles)
      .values({ ...profile, updatedAt: new Date() })
      .returning();
    return newProfile;
  }

  async updateUserProfile(userId: string, profile: Partial<InsertUserProfile>): Promise<UserProfile> {
    const existingProfile = await this.getUserProfile(userId);
    if (existingProfile) {
      const [updated] = await db
        .update(userProfiles)
        .set({ ...profile, updatedAt: new Date() })
        .where(eq(userProfiles.id, existingProfile.id))
        .returning();
      return updated;
    } else {
      return this.createUserProfile({ ...profile, userId });
    }
  }

  async getContacts(userId: string, searchQuery?: string): Promise<Contact[]> {
    const baseWhere = eq(contacts.userId, userId);
    
    if (searchQuery) {
      const searchPattern = `%${searchQuery}%`;
      return await db.select()
        .from(contacts)
        .where(
          and(
            baseWhere,
            or(
              ilike(contacts.name, searchPattern),
              ilike(contacts.title, searchPattern),
              ilike(contacts.company, searchPattern),
              ilike(contacts.email, searchPattern),
              ilike(contacts.phone, searchPattern),
              ilike(contacts.address, searchPattern),
              ilike(contacts.meetingLocation, searchPattern)
            )
          )
        )
        .orderBy(desc(contacts.scanDate));
    }
    
    return await db.select()
      .from(contacts)
      .where(baseWhere)
      .orderBy(desc(contacts.scanDate));
  }

  async getContact(userId: string, id: number): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(
      and(eq(contacts.userId, userId), eq(contacts.id, id))
    );
    return contact || undefined;
  }

  async createContact(contact: InsertContact & { userId: string }): Promise<Contact> {
    const [newContact] = await db
      .insert(contacts)
      .values(contact)
      .returning();
    return newContact;
  }

  async updateContact(userId: string, id: number, contact: Partial<InsertContact>): Promise<Contact> {
    const [updated] = await db
      .update(contacts)
      .set(contact)
      .where(and(eq(contacts.userId, userId), eq(contacts.id, id)))
      .returning();
    return updated;
  }

  async deleteContact(userId: string, id: number): Promise<void> {
    await db.delete(contacts).where(and(eq(contacts.userId, userId), eq(contacts.id, id)));
  }

  async getSubscription(userId: string): Promise<Subscription | undefined> {
    const [subscription] = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
    return subscription || undefined;
  }

  async createSubscription(subscription: InsertSubscription): Promise<Subscription> {
    const [newSubscription] = await db
      .insert(subscriptions)
      .values(subscription)
      .returning();
    return newSubscription;
  }

  async updateSubscription(userId: string, subscription: Partial<InsertSubscription>): Promise<Subscription> {
    const existingSubscription = await this.getSubscription(userId);
    if (existingSubscription) {
      const [updated] = await db
        .update(subscriptions)
        .set(subscription)
        .where(eq(subscriptions.id, existingSubscription.id))
        .returning();
      return updated;
    } else {
      return this.createSubscription({ ...subscription, userId } as InsertSubscription);
    }
  }

  async incrementScanCount(userId: string): Promise<void> {
    const subscription = await this.getSubscription(userId);
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ scanCount: (subscription.scanCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async incrementExportCount(userId: string): Promise<void> {
    const subscription = await this.getSubscription(userId);
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ exportCount: (subscription.exportCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async getEmailTemplates(userId: string): Promise<EmailTemplate[]> {
    return await db.select().from(emailTemplates).where(eq(emailTemplates.userId, userId));
  }

  async getDefaultEmailTemplate(userId: string): Promise<EmailTemplate | undefined> {
    const [template] = await db
      .select()
      .from(emailTemplates)
      .where(and(eq(emailTemplates.userId, userId), eq(emailTemplates.isDefault, true)))
      .limit(1);
    return template || undefined;
  }

  async createEmailTemplate(template: InsertEmailTemplate): Promise<EmailTemplate> {
    const [newTemplate] = await db
      .insert(emailTemplates)
      .values(template)
      .returning();
    return newTemplate;
  }


  async createProConnectSubscription(userId: string, stripeSubscriptionId: string, currentPeriodEnd: Date): Promise<Subscription> {
    return await this.updateSubscription(userId, {
      stripeSubscriptionId,
      planType: 'pro_connect',
      subscriptionStatus: 'incomplete',
      currentPeriodEnd,
      monthlyScanCount: 0,
    });
  }

  async cancelProConnectSubscription(userId: string): Promise<Subscription> {
    return await this.updateSubscription(userId, {
      subscriptionStatus: 'canceled',
      planType: 'credit',
    });
  }

  async getActiveProConnectSubscription(userId: string): Promise<Subscription | null> {
    const subscription = await this.getSubscription(userId);
    if (!subscription) {
      return null;
    }
    
    // Only return if truly active (not incomplete or past_due)
    if (subscription.planType === 'pro_connect' && subscription.subscriptionStatus === 'active') {
      return subscription;
    }
    
    return null;
  }

  async getIncompleteProConnectSubscription(userId: string): Promise<Subscription | null> {
    const subscription = await this.getSubscription(userId);
    if (!subscription) {
      return null;
    }
    
    if (subscription.planType === 'pro_connect' && 
        (subscription.subscriptionStatus === 'incomplete' || subscription.subscriptionStatus === 'past_due')) {
      return subscription;
    }
    
    return null;
  }

  async incrementMonthlyScanCount(userId: string): Promise<number> {
    const subscription = await this.getSubscription(userId);
    if (!subscription) {
      return 0;
    }
    
    const newCount = (subscription.monthlyScanCount || 0) + 1;
    await db
      .update(subscriptions)
      .set({ monthlyScanCount: newCount })
      .where(eq(subscriptions.id, subscription.id));
    
    return newCount;
  }

  async resetMonthlyScanCount(userId: string): Promise<void> {
    const subscription = await this.getSubscription(userId);
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ monthlyScanCount: 0 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async checkFairUseThreshold(userId: string): Promise<{ count: number; nearLimit: boolean }> {
    const subscription = await this.getSubscription(userId);
    const count = subscription?.monthlyScanCount || 0;
    const FAIR_USE_LIMIT = 5000;
    const WARNING_THRESHOLD = 4500;
    
    return {
      count,
      nearLimit: count >= WARNING_THRESHOLD,
    };
  }

  async checkAutoReload(userId: string): Promise<boolean> {
    // DEPRECATED: Old subscription-based auto-reload check
    // This is kept for backward compatibility but should not be used
    // Use maybeAutoReload() instead which uses the new ledger system
    const subscription = await this.getSubscription(userId);
    if (!subscription || !subscription.autoReloadEnabled) {
      return false;
    }

    const freeTrialCredits = 10;
    const purchasedCredits = subscription.purchasedCredits || 0;
    const totalCredits = freeTrialCredits + purchasedCredits;
    const usedCredits = subscription.scanCount || 0;
    const remainingCredits = Math.max(0, totalCredits - usedCredits);

    return remainingCredits <= (subscription.autoReloadThreshold || 5);
  }

  async triggerAutoReload(userId: string): Promise<boolean> {
    // DEPRECATED: Old subscription-based auto-reload trigger
    // This is kept for backward compatibility but should not be used
    // Use maybeAutoReload() instead which uses the new ledger system
    const subscription = await this.getSubscription(userId);
    if (!subscription || !subscription.autoReloadEnabled) {
      return false;
    }

    try {
      console.log(`Auto-reload triggered: Adding ${subscription.autoReloadAmount} credits for $${subscription.autoReloadPrice! / 100}`);
      
      const newPurchasedCredits = (subscription.purchasedCredits || 0) + (subscription.autoReloadAmount || 250);
      
      await this.updateSubscription(userId, {
        lastAutoReload: new Date(),
        purchasedCredits: newPurchasedCredits
      });

      return true;
    } catch (error) {
      console.error('Auto-reload failed:', error);
      return false;
    }
  }

  // Webhook Events implementation
  async isWebhookProcessed(eventId: string): Promise<boolean> {
    const [event] = await db.select().from(webhookEvents).where(eq(webhookEvents.eventId, eventId)).limit(1);
    return !!event;
  }

  async recordWebhookEvent(event: InsertWebhookEvent): Promise<WebhookEvent> {
    const [newEvent] = await db
      .insert(webhookEvents)
      .values(event)
      .returning();
    return newEvent;
  }

  async markWebhookProcessed(eventId: string, error?: string): Promise<void> {
    await db
      .update(webhookEvents)
      .set({ 
        processed: true,
        processingError: error || null
      })
      .where(eq(webhookEvents.eventId, eventId));
  }

  // Credits Ledger implementations
  async getBalance(userId: string): Promise<number> {
    const result = await db
      .select({ total: sql<number>`COALESCE(SUM(${creditsLedger.delta}), 0)` })
      .from(creditsLedger)
      .where(eq(creditsLedger.userId, userId));
    
    return result[0]?.total ?? 0;
  }

  async insertLedger(entry: InsertCreditsLedger): Promise<CreditsLedger> {
    const [newEntry] = await db
      .insert(creditsLedger)
      .values(entry)
      .returning();
    return newEntry;
  }

  async ledgerEventExists(stripeEventId: string): Promise<boolean> {
    const [entry] = await db
      .select()
      .from(creditsLedger)
      .where(eq(creditsLedger.stripeEventId, stripeEventId))
      .limit(1);
    return !!entry;
  }

  async hasAnyLedgerEntries(userId: string): Promise<boolean> {
    const [entry] = await db
      .select()
      .from(creditsLedger)
      .where(eq(creditsLedger.userId, userId))
      .limit(1);
    return !!entry;
  }

  async ensureStripeCustomerForUser(userId: string): Promise<string> {
    const subscription = await this.getSubscription(userId);
    
    // If customer ID already exists, return it
    if (subscription?.stripeCustomerId) {
      return subscription.stripeCustomerId;
    }
    
    // Get user profile for email
    const user = await this.getUser(userId);
    const profile = await this.getUserProfile(userId);
    
    // Create Stripe customer
    const customer = await stripe.customers.create({
      email: user?.email || profile?.email || undefined,
      metadata: {
        userId: userId
      }
    });
    
    // Update subscription with new customer ID
    if (subscription) {
      await this.updateSubscription(userId, {
        stripeCustomerId: customer.id
      });
    } else {
      // Create subscription record if it doesn't exist
      await this.createSubscription({
        userId,
        stripeCustomerId: customer.id,
        planType: 'credit'
      });
    }
    
    return customer.id;
  }

  // Billing Settings implementations
  async getBillingSettings(userId: string): Promise<UsersBillingSettings | undefined> {
    const [settings] = await db
      .select()
      .from(usersBillingSettings)
      .where(eq(usersBillingSettings.userId, userId))
      .limit(1);
    return settings || undefined;
  }

  async upsertBillingSettings(settings: InsertUsersBillingSettings): Promise<UsersBillingSettings> {
    const [result] = await db
      .insert(usersBillingSettings)
      .values({ ...settings, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: usersBillingSettings.userId,
        set: {
          ...settings,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result;
  }

  async maybeAutoReload(userId: string, currentBalance: number): Promise<void> {
    try {
      // Get billing settings
      const billingSettings = await this.getBillingSettings(userId);
      
      // Check if auto-reload is enabled and balance is below threshold
      if (!billingSettings || !billingSettings.autoReloadEnabled) {
        console.log(`⚡ Auto-reload disabled for user ${userId}`);
        return;
      }

      if (currentBalance > billingSettings.autoReloadThreshold) {
        console.log(`⚡ Balance ${currentBalance} above threshold ${billingSettings.autoReloadThreshold}, no auto-reload needed`);
        return;
      }

      // Get the pack details
      const packId = billingSettings.defaultPackPriceId;
      if (!packId) {
        console.error(`❌ No pack ID configured for auto-reload for user ${userId}`);
        return;
      }
      
      const pack = getCreditPack(packId);
      if (!pack) {
        console.error(`❌ Invalid pack ID for auto-reload: ${packId}`);
        return;
      }

      // Get subscription to check for Stripe customer ID
      const subscription = await this.getSubscription(userId);
      if (!subscription?.stripeCustomerId) {
        console.error(`❌ No Stripe customer ID found for user ${userId}`);
        return;
      }

      if (!subscription.hasPaymentMethod) {
        console.error(`❌ No payment method saved for user ${userId}`);
        return;
      }

      // ATOMIC IDEMPOTENCY CHECK: Prevent duplicate auto-reload charges
      // Atomically set pending timestamp ONLY if no pending reload exists or it's older than 5 minutes
      const FIVE_MINUTES_AGO = new Date(Date.now() - 5 * 60 * 1000);
      
      const updateResult = await db
        .update(usersBillingSettings)
        .set({ pendingAutoReloadAt: new Date() })
        .where(
          and(
            eq(usersBillingSettings.userId, userId),
            or(
              sql`${usersBillingSettings.pendingAutoReloadAt} IS NULL`,
              sql`${usersBillingSettings.pendingAutoReloadAt} < ${FIVE_MINUTES_AGO}`
            )
          )
        )
        .returning();

      // If update failed (0 rows affected), another request already set the pending flag
      if (!updateResult || updateResult.length === 0) {
        console.log(`⚡ Auto-reload already pending for user ${userId}, skipping duplicate (atomic check)`);
        return;
      }

      console.log(`⚡ Auto-reload triggered for user ${userId}: ${pack.name} (${pack.amount} credits) for $${pack.autoReloadPrice / 100}`);

      // Get the customer's default payment method
      const customer = await stripe.customers.retrieve(subscription.stripeCustomerId);
      
      if (customer.deleted) {
        console.error(`❌ Stripe customer ${subscription.stripeCustomerId} was deleted`);
        return;
      }

      const defaultPaymentMethodId = customer.invoice_settings?.default_payment_method;
      
      if (!defaultPaymentMethodId) {
        console.error(`❌ No default payment method found for customer ${subscription.stripeCustomerId}`);
        return;
      }

      // Create a PaymentIntent with off_session payment
      // The metadata will help the webhook identify this as an auto-reload purchase
      const paymentIntent = await stripe.paymentIntents.create({
        amount: pack.autoReloadPrice,
        currency: 'usd',
        customer: subscription.stripeCustomerId,
        payment_method: defaultPaymentMethodId as string,
        off_session: true,
        confirm: true,
        metadata: {
          userId,
          packId: pack.id,
          autoReload: 'true', // Must match webhook handler expectation
          credits: pack.amount.toString()
        }
      });

      console.log(`✅ Auto-reload payment initiated: ${paymentIntent.id}`);
      
    } catch (error: any) {
      // Handle payment failures gracefully
      // Clear pending flag so user isn't locked out
      await this.clearPendingAutoReload(userId);
      
      if (error.type === 'StripeCardError') {
        console.error(`❌ Auto-reload payment failed for user ${userId}: ${error.message}`);
        // TODO: Notify user that auto-reload failed (email/notification)
      } else {
        console.error(`❌ Auto-reload error for user ${userId}:`, error);
      }
    }
  }

  async clearPendingAutoReload(userId: string): Promise<void> {
    const settings = await this.getBillingSettings(userId);
    if (!settings) return;

    await db
      .update(usersBillingSettings)
      .set({ pendingAutoReloadAt: null })
      .where(eq(usersBillingSettings.userId, userId));
    
    console.log(`✅ Cleared pending auto-reload flag for user ${userId}`);
  }

  async getAdminStats() {
    try {
      // Get user statistics
      const usersResult = await db.select().from(users);
      const subscriptionsResult = await db.select().from(subscriptions);
      const contactsResult = await db.select().from(contacts);
      
      const totalUsers = usersResult.length;
      const paidUsers = subscriptionsResult.filter(s => (s.purchasedCredits || 0) > 0).length;
      const trialUsers = totalUsers - paidUsers;
      
      // Calculate revenue from purchased credits (estimate based on average pack price)
      const totalPurchasedCredits = subscriptionsResult.reduce((sum, s) => sum + (s.purchasedCredits || 0), 0);
      const avgPricePerCredit = 0.07; // Rough estimate based on Growth pack pricing
      const totalRevenue = Math.round(totalPurchasedCredits * avgPricePerCredit * 100); // in cents
      
      // Usage statistics
      const totalScans = subscriptionsResult.reduce((sum, s) => sum + (s.scanCount || 0), 0);
      const totalExports = subscriptionsResult.reduce((sum, s) => sum + (s.exportCount || 0), 0);
      const avgScansPerUser = totalUsers > 0 ? totalScans / totalUsers : 0;
      
      // Recent signups (last 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
      const recentSignups = subscriptionsResult.filter(s => 
        s.createdAt && new Date(s.createdAt) >= sevenDaysAgo
      ).length;
      
      // Auto-reload users
      const autoReloadUsers = subscriptionsResult.filter(s => s.autoReloadEnabled).length;
      
      // Top users by activity (join with users table for email)
      const topUsersData = await db
        .select({
          id: users.id,
          email: users.email,
          scanCount: subscriptions.scanCount,
          purchasedCredits: subscriptions.purchasedCredits,
          createdAt: subscriptions.createdAt
        })
        .from(subscriptions)
        .leftJoin(users, eq(subscriptions.userId, users.id))
        .orderBy(desc(subscriptions.scanCount))
        .limit(5);
      
      const topUsers = topUsersData.map(user => ({
        id: user.id || '',
        email: user.email || 'Unknown',
        scanCount: user.scanCount || 0,
        purchasedCredits: user.purchasedCredits || 0,
        createdAt: user.createdAt?.toISOString() || new Date().toISOString()
      }));
      
      // Recent activity placeholder (could be enhanced with activity logging)
      const recentActivity = [
        { type: 'scans', count: totalScans, date: new Date().toISOString() },
        { type: 'signups', count: recentSignups, date: new Date().toISOString() },
        { type: 'exports', count: totalExports, date: new Date().toISOString() }
      ];
      
      return {
        totalUsers,
        trialUsers,
        paidUsers,
        totalRevenue,
        totalScans,
        totalExports,
        avgScansPerUser: Math.round(avgScansPerUser * 10) / 10,
        recentSignups,
        autoReloadUsers,
        topUsers,
        recentActivity
      };
    } catch (error) {
      console.error('Error getting admin stats:', error);
      throw error;
    }
  }
}

export const storage = new DatabaseStorage();
