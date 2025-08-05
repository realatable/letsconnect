import { pgTable, serial, text, timestamp, boolean, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";

export const teamMembers = pgTable("team_members", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull(), // Links to subscriptions table
  email: text("email").notNull(),
  name: text("name"),
  role: text("role").notNull().default("Member"), // Admin, Manager, Member
  status: text("status").notNull().default("Invited"), // Invited, Active, Suspended
  invitedBy: integer("invited_by"), // Who invited this member
  joinedAt: timestamp("joined_at"),
  lastActive: timestamp("last_active"),
  scansUsed: integer("scans_used").default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const teamInvitations = pgTable("team_invitations", {
  id: serial("id").primaryKey(),
  organizationId: integer("organization_id").notNull(),
  email: text("email").notNull(),
  invitedBy: integer("invited_by").notNull(),
  role: text("role").notNull().default("Member"),
  token: text("token").notNull(), // Unique invitation token
  expiresAt: timestamp("expires_at").notNull(),
  acceptedAt: timestamp("accepted_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertTeamMemberSchema = createInsertSchema(teamMembers).omit({
  id: true,
  createdAt: true,
});

export const insertTeamInvitationSchema = createInsertSchema(teamInvitations).omit({
  id: true,
  createdAt: true,
});

export type TeamMember = typeof teamMembers.$inferSelect;
export type TeamInvitation = typeof teamInvitations.$inferSelect;
export type InsertTeamMember = typeof insertTeamMemberSchema._type;
export type InsertTeamInvitation = typeof insertTeamInvitationSchema._type;