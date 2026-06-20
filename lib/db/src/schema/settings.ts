import { pgTable, bigint, jsonb, timestamp } from "drizzle-orm/pg-core";

export interface PreferredStation {
  category: string;
  locationId: number;
  locationName: string;
}

export interface UserSettingsData {
  homeSystemId: number | null;
  homeSystemName: string | null;
  tradeHubId: number | null;
  tradeHubName: string | null;
  preferredStations: PreferredStation[];
}

export const userSettingsTable = pgTable("user_settings", {
  primaryCharacterId: bigint("primary_character_id", { mode: "number" }).primaryKey(),
  settings: jsonb("settings").notNull().$type<UserSettingsData>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type UserSettings = typeof userSettingsTable.$inferSelect;
