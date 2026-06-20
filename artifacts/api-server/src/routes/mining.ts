import { Router } from "express";
import { db, miningAssignmentsTable } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { recommendSystems } from "../lib/mining-recommender";
import type { MineralRequirement } from "../lib/mining-recommender";
import { MINERAL_NAMES, MINERAL_IDS } from "../lib/ore-sde";

const router = Router();

function sessionCharIds(req: Express.Request): number[] {
  return (req.session as { characterIds?: number[] }).characterIds ?? [];
}

router.get("/mining/minerals", requireAuth, (_req, res) => {
  const minerals = MINERAL_IDS.map((id) => ({ typeId: id, name: MINERAL_NAMES[id] }));
  return res.json(minerals);
});

router.get("/mining/recommend", requireAuth, async (req, res) => {
  const fromSystemId = parseInt((req.query["fromSystemId"] as string) ?? "0", 10);
  if (!fromSystemId) {
    return res.status(400).json({ error: "fromSystemId is required" });
  }

  const mineralsParam = (req.query["minerals"] as string) ?? "";
  const minerals: MineralRequirement[] = [];
  for (const part of mineralsParam.split(",")) {
    const [typeIdStr, qtyStr] = part.split(":");
    const typeId = parseInt(typeIdStr, 10);
    const quantity = parseInt(qtyStr ?? "1", 10);
    if (typeId && quantity > 0 && MINERAL_NAMES[typeId]) {
      minerals.push({ typeId, typeName: MINERAL_NAMES[typeId], quantity });
    }
  }

  if (!minerals.length) {
    return res.status(400).json({ error: "At least one mineral requirement must be specified (minerals=typeId:qty,...)" });
  }

  const maxJumps = Math.min(parseInt((req.query["maxJumps"] as string) ?? "5", 10), 8);

  try {
    const systems = await recommendSystems(fromSystemId, minerals, maxJumps);
    return res.json(systems);
  } catch (err) {
    logger.error({ err }, "Mining recommendation failed");
    return res.status(500).json({ error: "Mining recommendation failed" });
  }
});

router.get("/mining/assignments", requireAuth, async (req, res) => {
  const charIds = sessionCharIds(req);
  if (!charIds.length) return res.json([]);

  const projectId = (req.query["projectId"] as string) ?? null;

  try {
    const rows = await db
      .select()
      .from(miningAssignmentsTable)
      .where(
        projectId
          ? and(
              eq(miningAssignmentsTable.projectId, projectId),
            )
          : undefined
      );

    const owned = rows.filter((r) => {
      const owners = r.ownerCharacterIds as number[];
      return owners.some((id) => charIds.includes(id));
    });
    return res.json(owned);
  } catch (err) {
    logger.error({ err }, "Failed to list mining assignments");
    return res.status(500).json({ error: "Failed to list assignments" });
  }
});

router.post("/mining/assignments", requireAuth, async (req, res) => {
  const charIds = sessionCharIds(req);
  if (!charIds.length) return res.status(401).json({ error: "Not authenticated" });

  const body = req.body as {
    projectId?: string;
    characterId?: number;
    characterName?: string;
    systemId: number;
    systemName: string;
    oreTypeId: number;
    oreName: string;
    mineralTypeId: number;
    mineralName: string;
    quantityTarget: number;
  };

  if (!body.systemId || !body.oreTypeId || !body.mineralTypeId || !body.quantityTarget) {
    return res.status(400).json({ error: "systemId, oreTypeId, mineralTypeId, quantityTarget are required" });
  }

  try {
    const [row] = await db
      .insert(miningAssignmentsTable)
      .values({
        projectId: body.projectId ?? null,
        characterId: body.characterId ?? null,
        characterName: body.characterName ?? null,
        systemId: body.systemId,
        systemName: body.systemName,
        oreTypeId: body.oreTypeId,
        oreName: body.oreName,
        mineralTypeId: body.mineralTypeId,
        mineralName: body.mineralName,
        quantityTarget: body.quantityTarget,
        quantityDone: 0,
        status: "planned",
        ownerCharacterIds: charIds,
      })
      .returning();
    return res.status(201).json(row);
  } catch (err) {
    logger.error({ err }, "Failed to create mining assignment");
    return res.status(500).json({ error: "Failed to create assignment" });
  }
});

router.patch("/mining/assignments/:id", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const charIds = sessionCharIds(req);

  const [existing] = await db
    .select()
    .from(miningAssignmentsTable)
    .where(eq(miningAssignmentsTable.id, id));

  if (!existing) return res.status(404).json({ error: "Assignment not found" });

  const owners = existing.ownerCharacterIds as number[];
  if (!owners.some((oid) => charIds.includes(oid))) {
    return res.status(403).json({ error: "Forbidden" });
  }

  const body = req.body as { status?: string; quantityDone?: number };

  const updates: Partial<typeof existing> = { updatedAt: new Date() };
  if (body.status !== undefined) updates.status = body.status;
  if (body.quantityDone !== undefined) updates.quantityDone = body.quantityDone;

  try {
    const [updated] = await db
      .update(miningAssignmentsTable)
      .set(updates)
      .where(eq(miningAssignmentsTable.id, id))
      .returning();
    return res.json(updated);
  } catch (err) {
    logger.error({ err }, "Failed to update mining assignment");
    return res.status(500).json({ error: "Failed to update assignment" });
  }
});

router.delete("/mining/assignments/:id", requireAuth, async (req, res) => {
  const id = req.params["id"] as string;
  const charIds = sessionCharIds(req);

  const [existing] = await db
    .select()
    .from(miningAssignmentsTable)
    .where(eq(miningAssignmentsTable.id, id));

  if (!existing) return res.status(404).json({ error: "Assignment not found" });

  const owners = existing.ownerCharacterIds as number[];
  if (!owners.some((oid) => charIds.includes(oid))) {
    return res.status(403).json({ error: "Forbidden" });
  }

  try {
    await db.delete(miningAssignmentsTable).where(eq(miningAssignmentsTable.id, id));
    return res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "Failed to delete mining assignment");
    return res.status(500).json({ error: "Failed to delete assignment" });
  }
});

export default router;
