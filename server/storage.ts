import { 
  users, 
  userProfiles,
  contacts,
  subscriptions,
  emailTemplates,
  emailAccounts,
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
  type InsertEmailAccount
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, ilike, and, or } from "drizzle-orm";

export interface IStorage {
  // Users
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // User Profiles
  getUserProfile(): Promise<UserProfile | undefined>;
  createUserProfile(profile: InsertUserProfile): Promise<UserProfile>;
  updateUserProfile(profile: Partial<InsertUserProfile>): Promise<UserProfile>;
  
  // Contacts
  getContacts(searchQuery?: string): Promise<Contact[]>;
  getContact(id: number): Promise<Contact | undefined>;
  createContact(contact: InsertContact): Promise<Contact>;
  updateContact(id: number, contact: Partial<InsertContact>): Promise<Contact>;
  deleteContact(id: number): Promise<void>;
  
  // Subscriptions
  getSubscription(): Promise<Subscription | undefined>;
  createSubscription(subscription: InsertSubscription): Promise<Subscription>;
  updateSubscription(subscription: Partial<InsertSubscription>): Promise<Subscription>;
  incrementScanCount(): Promise<void>;
  incrementExportCount(): Promise<void>;
  checkAutoReload(): Promise<boolean>; // Check if auto-reload should trigger
  triggerAutoReload(): Promise<boolean>; // Execute auto-reload purchase
  
  // Email Templates
  getEmailTemplates(): Promise<EmailTemplate[]>;
  getDefaultEmailTemplate(): Promise<EmailTemplate | undefined>;
  createEmailTemplate(template: InsertEmailTemplate): Promise<EmailTemplate>;
  
  // Email Accounts (OAuth)
  getEmailAccounts(): Promise<EmailAccount[]>;
  getActiveEmailAccount(): Promise<EmailAccount | undefined>;
  createEmailAccount(account: InsertEmailAccount): Promise<EmailAccount>;
  updateEmailAccount(id: number, account: Partial<InsertEmailAccount>): Promise<EmailAccount>;
  deleteEmailAccount(id: number): Promise<void>;
  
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

  async getUserProfile(): Promise<UserProfile | undefined> {
    const [profile] = await db.select().from(userProfiles).limit(1);
    return profile || undefined;
  }

  async createUserProfile(profile: InsertUserProfile): Promise<UserProfile> {
    const [newProfile] = await db
      .insert(userProfiles)
      .values(profile)
      .returning();
    return newProfile;
  }

  async updateUserProfile(profile: Partial<InsertUserProfile>): Promise<UserProfile> {
    const existingProfile = await this.getUserProfile();
    if (existingProfile) {
      const [updated] = await db
        .update(userProfiles)
        .set({ ...profile, updatedAt: new Date() })
        .where(eq(userProfiles.id, existingProfile.id))
        .returning();
      return updated;
    } else {
      return this.createUserProfile(profile as InsertUserProfile);
    }
  }

  async getContacts(searchQuery?: string): Promise<Contact[]> {
    if (searchQuery) {
      const searchPattern = `%${searchQuery}%`;
      return await db.select()
        .from(contacts)
        .where(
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
        .orderBy(desc(contacts.scanDate));
    }
    
    return await db.select()
      .from(contacts)
      .orderBy(desc(contacts.scanDate));
  }

  async getContact(id: number): Promise<Contact | undefined> {
    const [contact] = await db.select().from(contacts).where(eq(contacts.id, id));
    return contact || undefined;
  }

  async createContact(contact: InsertContact): Promise<Contact> {
    const [newContact] = await db
      .insert(contacts)
      .values(contact)
      .returning();
    return newContact;
  }

  async updateContact(id: number, contact: Partial<InsertContact>): Promise<Contact> {
    const [updated] = await db
      .update(contacts)
      .set(contact)
      .where(eq(contacts.id, id))
      .returning();
    return updated;
  }

  async deleteContact(id: number): Promise<void> {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async getSubscription(): Promise<Subscription | undefined> {
    const [subscription] = await db.select().from(subscriptions).limit(1);
    return subscription || undefined;
  }

  async createSubscription(subscription: InsertSubscription): Promise<Subscription> {
    const [newSubscription] = await db
      .insert(subscriptions)
      .values(subscription)
      .returning();
    return newSubscription;
  }

  async updateSubscription(subscription: Partial<InsertSubscription>): Promise<Subscription> {
    const existingSubscription = await this.getSubscription();
    if (existingSubscription) {
      const [updated] = await db
        .update(subscriptions)
        .set(subscription)
        .where(eq(subscriptions.id, existingSubscription.id))
        .returning();
      return updated;
    } else {
      return this.createSubscription(subscription as InsertSubscription);
    }
  }

  async incrementScanCount(): Promise<void> {
    const subscription = await this.getSubscription();
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ scanCount: (subscription.scanCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async incrementExportCount(): Promise<void> {
    const subscription = await this.getSubscription();
    if (subscription) {
      await db
        .update(subscriptions)
        .set({ exportCount: (subscription.exportCount || 0) + 1 })
        .where(eq(subscriptions.id, subscription.id));
    }
  }

  async getEmailTemplates(): Promise<EmailTemplate[]> {
    return await db.select().from(emailTemplates);
  }

  async getDefaultEmailTemplate(): Promise<EmailTemplate | undefined> {
    const [template] = await db
      .select()
      .from(emailTemplates)
      .where(eq(emailTemplates.isDefault, true))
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

  async getEmailAccounts(): Promise<EmailAccount[]> {
    return await db.select().from(emailAccounts).orderBy(desc(emailAccounts.createdAt));
  }

  async getActiveEmailAccount(): Promise<EmailAccount | undefined> {
    const [account] = await db.select().from(emailAccounts).where(eq(emailAccounts.isActive, true));
    return account || undefined;
  }

  async createEmailAccount(account: InsertEmailAccount): Promise<EmailAccount> {
    // Deactivate other accounts when adding a new one
    await db.update(emailAccounts).set({ isActive: false });
    
    const [emailAccount] = await db
      .insert(emailAccounts)
      .values({ ...account, isActive: true })
      .returning();
    return emailAccount;
  }

  async updateEmailAccount(id: number, account: Partial<InsertEmailAccount>): Promise<EmailAccount> {
    const [emailAccount] = await db
      .update(emailAccounts)
      .set({ ...account, updatedAt: new Date() })
      .where(eq(emailAccounts.id, id))
      .returning();
    return emailAccount;
  }

  async deleteEmailAccount(id: number): Promise<void> {
    await db.delete(emailAccounts).where(eq(emailAccounts.id, id));
  }

  async checkAutoReload(): Promise<boolean> {
    const subscription = await this.getSubscription();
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

  async triggerAutoReload(): Promise<boolean> {
    const subscription = await this.getSubscription();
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
      await this.updateSubscription({
        lastAutoReload: new Date(),
        purchasedCredits: newPurchasedCredits
      });

      return true;
    } catch (error) {
      console.error('Auto-reload failed:', error);
      return false;
    }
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
