import { pgTable, uuid, text, integer, bigint, jsonb, timestamp } from "drizzle-orm/pg-core";

export interface MaterialSnapshotItem {
  typeId: number;
  typeName: string;
  needed: number;
  available: number;
}

export const plannedJobsTable = pgTable("planned_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  projectId: uuid("project_id").notNull(),
  characterId: bigint("character_id", { mode: "number" }).notNull(),
  characterName: text("character_name").notNull(),
  itemTypeId: integer("item_type_id").notNull(),
  itemName: text("item_name").notNull(),
  quantity: integer("quantity").notNull(),
  stationId: bigint("station_id", { mode: "number" }),
  stationName: text("station_name"),
  status: text("status").notNull().default("pending"),
  materialSnapshot: jsonb("material_snapshot").notNull().$type<MaterialSnapshotItem[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type PlannedJob = typeof plannedJobsTable.$inferSelect;
export type InsertPlannedJob = typeof plannedJobsTable.$inferInsert;
