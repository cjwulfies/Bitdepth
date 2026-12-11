import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// Authenticated owner/operator accounts linked to Firebase Auth UID.
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('listener'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Server-only API credentials table (strictly one-way read-only from the web player backend).
// Public listeners can never read, insert, update, or delete rows in this table.
export const serviceCredentials = pgTable(
  'service_credentials',
  {
    id: serial('id').primaryKey(),
    serviceName: text('service_name').notNull(), // e.g. 'spotify' | 'nasa'
    credentialKey: text('credential_key').notNull(), // e.g. 'client_id' | 'client_secret' | 'api_key'
    credentialValue: text('credential_value').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    managedByUserId: integer('managed_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('service_credentials_service_key_idx').on(
      table.serviceName,
      table.credentialKey
    ),
  ]
);

export const usersRelations = relations(users, ({ many }) => ({
  managedCredentials: many(serviceCredentials),
}));

export const serviceCredentialsRelations = relations(serviceCredentials, ({ one }) => ({
  managedBy: one(users, {
    fields: [serviceCredentials.managedByUserId],
    references: [users.id],
  }),
}));

export const spotifySessionsTable = pgTable('spotify_sessions', {
  id: text('id').primaryKey(),
  accessToken: text('access_token').notNull(),
  refreshToken: text('refresh_token').notNull(),
  expiresAt: text('expires_at').notNull(),
  userId: text('user_id').notNull(),
  displayName: text('display_name').notNull(),
  product: text('product').notNull(),
  imageUrl: text('image_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

