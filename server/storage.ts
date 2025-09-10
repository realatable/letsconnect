import { 
  users, 
  userProfiles,
  contacts,
  subscriptions,
  emailTemplates,
  emailAccounts,
  webhookEvents,
  type User, 
  type InsertUser,
  type UserProfile,
  type InsertUserProfile,
  type Contact,
  type InsertContact,
  type Subscription,
  type InsertSubscription,
  type EmailTemplate,
  type InsertEmailTemplate,
  type EmailAccount,
  type InsertEmailAccount,
  type WebhookEvent,
  type InsertWebhookEvent
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, ilike, and, or } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // User Profiles
  getUserProfile(userId: number): Promise<UserProfile | undefined>;
  createUserProfile(profile: InsertUserProfile & { userId: number }): Promise<UserProfile>;
  updateUserProfile(userId: number, profile: Partial<InsertUserProfile>): Promise<UserProfile>;
  
  // Contacts
  getContacts(userId: number, searchQuery?: string): Promise<Contact[]>;
  getContact(userId: number, id: number): Promise<Contact | undefined>;
  createContact(contact: InsertContact & { userId: number }): Promise<Contact>;
  updateContact(userId: number, id: number, contact: Partial<InsertContact>): Promise<Contact>;
  deleteContact(userId: number, id: number): Promise<void>;
  
  // Subscriptions
  getSubscription(userId: number): Promise<Subscription | undefined>;
  createSubscription(subscription: InsertSubscription): Promise<Subscription>;
  updateSubscription(userId: number, subscription: Partial<InsertSubscription>): Promise<Subscription>;
  incrementScanCount(userId: number): Promise<void>;
  incrementExportCount(userId: number): Promise<void>;
  checkAutoReload(userId: number): Promise<boolean>; // Check if auto-reload should trigger
  triggerAutoReload(userId: number): Promise<boolean>; // Execute auto-reload purchase
  
  // Email Templates
  getEmailTemplates(userId: number): Promise<EmailTemplate[]>;
  getDefaultEmailTemplate(userId: number): Promise<EmailTemplate | undefined>;
  createEmailTemplate(template: InsertEmailTemplate): Promise<EmailTemplate>;
  
  // Email Accounts (OAuth)
  getEmailAccounts(userId: number): Promise<EmailAccount[]>;
  getActiveEmailAccount(userId: number): Promise<EmailAccount | undefined>;
  createEmailAccount(account: InsertEmailAccount): Promise<EmailAccount>;
  updateEmailAccount(userId: number, id: number, account: Partial<InsertEmailAccount>): Promise<EmailAccount>;
  deleteEmailAccount(userId: number, id: number): Promise<void>;
  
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
      id: number;
      username: string;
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
  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async getUserProfile(userId: number): Promise<UserProfile | undefined> {
    const [profile] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1);
    return profile || undefined;
  }

  async createUserProfile(profile: InsertUserProfile & { userId: number }): Promise<UserProfile> {
    const [newProfile] = await db
      .insert(userProfiles)
      .values(profile)
      .returning();
    return newProfile;
  }

  async updateUserProfile(userId: number, profile: Partial<InsertUserProfile>): Promise<UserProfile> {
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

  async getContacts(userId: number, searchQuery?: string): Promise<Contact[]> {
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

  async getContact(userId: number, id: number): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(
      and(eq(contacts.userId, userId), eq(contacts.id, id))
    );
    return contact || undefined;
  }

  async createContact(contact: InsertContact & { userId: number }): Promise<Contact> {
    const [newContact] = await db
      .insert(contacts)
      .values(contact)
      .returning();
    return newContact;
  }

  async updateContact(userId: number, id: number, contact: Partial<InsertContact>): Promise<Contact> {
    const [updated] = await db
      .update(contacts)
      .set(contact)
      .where(and(eq(contacts.userId, userId), eq(contacts.id, id)))
      .returning();
    return updated;
  }

  async deleteContact(userId: number, id: number): Promise<void> {
    await db.delete(contacts).where(and(eq(contacts.userId, userId), eq(contacts.id, id)));
  }

  async getSubscription(userId: number): Promise<Subscription | undefined> {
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

  async updateSubscription(userId: number, subscription: Partial<InsertSubscription>): Promise<Subscription> {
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

  async incrementScanCount(userId: number): Promise<void> {
    const subscription = await this.getSubscription(userId);
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ scanCount: (subscription.scanCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async incrementExportCount(userId: number): Promise<void> {
    const subscription = await this.getSubscription(userId);
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ exportCount: (subscription.exportCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async getEmailTemplates(userId: number): Promise<EmailTemplate[]> {
    return await db.select().from(emailTemplates).where(eq(emailTemplates.userId, userId));
  }

  async getDefaultEmailTemplate(userId: number): Promise<EmailTemplate | undefined> {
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

  async getEmailAccounts(userId: number): Promise<EmailAccount[]> {
    return await db.select().from(emailAccounts).where(eq(emailAccounts.userId, userId)).orderBy(desc(emailAccounts.createdAt));
  }

  async getActiveEmailAccount(userId: number): Promise<EmailAccount | undefined> {
    const [account] = await db.select().from(emailAccounts).where(
      and(eq(emailAccounts.userId, userId), eq(emailAccounts.isActive, true))
    );
    return account || undefined;
  }

  async createEmailAccount(account: InsertEmailAccount): Promise<EmailAccount> {
    // Deactivate other accounts for this user when adding a new one
    if (account.userId) {
      await db.update(emailAccounts).set({ isActive: false }).where(eq(emailAccounts.userId, account.userId));
    }
    
    const [emailAccount] = await db
      .insert(emailAccounts)
      .values({ ...account, isActive: true })
      .returning();
    return emailAccount;
  }

  async updateEmailAccount(userId: number, id: number, account: Partial<InsertEmailAccount>): Promise<EmailAccount> {
    const [emailAccount] = await db
      .update(emailAccounts)
      .set({ ...account, updatedAt: new Date() })
      .where(and(eq(emailAccounts.userId, userId), eq(emailAccounts.id, id)))
      .returning();
    return emailAccount;
  }

  async deleteEmailAccount(userId: number, id: number): Promise<void> {
    await db.delete(emailAccounts).where(and(eq(emailAccounts.userId, userId), eq(emailAccounts.id, id)));
  }

  async checkAutoReload(userId: number): Promise<boolean> {
    const subscription = await this.getSubscription(userId);
    if (!subscription || !subscription.autoReloadEnabled) {
      return false;
    }

    // Get current credit balance including purchased credits
    const freeTrialCredits = 10;
    const purchasedCredits = subscription.purchasedCredits || 0;
    const totalCredits = freeTrialCredits + purchasedCredits;
    const usedCredits = subscription.scanCount || 0;
    const remainingCredits = Math.max(0, totalCredits - usedCredits);

    // Check if we should trigger auto-reload
    return remainingCredits <= (subscription.autoReloadThreshold || 5);
  }

  async triggerAutoReload(userId: number): Promise<boolean> {
    const subscription = await this.getSubscription(userId);
    if (!subscription || !subscription.autoReloadEnabled) {
      return false;
    }

    try {
      // In real implementation, this would trigger Stripe payment
      // For demo purposes, we'll simulate adding credits
      console.log(`Auto-reload triggered: Adding ${subscription.autoReloadAmount} credits for $${subscription.autoReloadPrice! / 100}`);
      
      // Add the purchased credits to the existing purchased credits
      const newPurchasedCredits = (subscription.purchasedCredits || 0) + (subscription.autoReloadAmount || 250);
      
      // Update subscription with auto-reload timestamp and new purchased credits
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
      
      // Top users by activity (join with users table for username)
      const topUsersData = await db
        .select({
          id: users.id,
          username: users.username,
          scanCount: subscriptions.scanCount,
          purchasedCredits: subscriptions.purchasedCredits,
          createdAt: subscriptions.createdAt
        })
        .from(subscriptions)
        .leftJoin(users, eq(subscriptions.id, users.id))
        .orderBy(desc(subscriptions.scanCount))
        .limit(5);
      
      const topUsers = topUsersData.map(user => ({
        id: user.id || 0,
        username: user.username || 'Unknown',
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
