import { pgTable, uuid, text, integer, bigint, jsonb, timestamp } from "drizzle-orm/pg-core";

export const miningAssignmentsTable = pgTable("mining_assignments", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id"),
  characterId: bigint("character_id", { mode: "number" }),
  characterName: text("character_name"),
  systemId: integer("system_id").notNull(),
  systemName: text("system_name").notNull(),
  oreTypeId: integer("ore_type_id").notNull(),
  oreName: text("ore_name").notNull(),
  mineralTypeId: integer("mineral_type_id").notNull(),
  mineralName: text("mineral_name").notNull(),
  quantityTarget: integer("quantity_target").notNull(),
  quantityDone: integer("quantity_done").notNull().default(0),
  status: text("status").notNull().default("planned"),
  ownerCharacterIds: jsonb("owner_character_ids").notNull().$type<number[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type MiningAssignment = typeof miningAssignmentsTable.$inferSelect;
export type InsertMiningAssignment = typeof miningAssignmentsTable.$inferInsert;
