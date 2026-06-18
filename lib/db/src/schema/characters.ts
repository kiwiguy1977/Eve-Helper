import { pgTable, bigint, text, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const eveCharactersTable = pgTable("eve_characters", {
  characterId: bigint("character_id", { mode: "number" }).primaryKey(),
  characterName: text("character_name").notNull(),
  corporationId: bigint("corporation_id", { mode: "number" }).notNull(),
  allianceId: bigint("alliance_id", { mode: "number" }),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  tokenExpiry: timestamp("token_expiry", { withTimezone: true }).notNull(),
  scopes: text("scopes").notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertEveCharacterSchema = createInsertSchema(eveCharactersTable).omit({ addedAt: true });
export type InsertEveCharacter = z.infer<typeof insertEveCharacterSchema>;
export type EveCharacter = typeof eveCharactersTable.$inferSelect;
