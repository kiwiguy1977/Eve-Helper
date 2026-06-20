import { pgTable, uuid, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";

export interface BomNode {
  typeId: number;
  typeName: string;
  quantityNeeded: number;
  quantityAvailable: number;
  decision: "buy" | "manufacture" | "pi";
  piTier: number | null;
  assignedCharacterId: number | null;
  piShared?: boolean;
  children: BomNode[];
  expanded: boolean;
}

export interface ProjectData {
  bomNodes: BomNode[];
  notes: string;
  inventorySynced: boolean;
  piPlan?: Record<string, unknown>;
}

export const projectsTable = pgTable("projects", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  productTypeId: integer("product_type_id").notNull(),
  productName: text("product_name").notNull(),
  runs: integer("runs").notNull().default(1),
  me: integer("me").notNull().default(10),
  data: jsonb("data").notNull().$type<ProjectData>(),
  ownerCharacterIds: jsonb("owner_character_ids").notNull().$type<number[]>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Project = typeof projectsTable.$inferSelect;
export type InsertProject = typeof projectsTable.$inferInsert;
