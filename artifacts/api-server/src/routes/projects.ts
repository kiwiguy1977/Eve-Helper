import { Router } from "express";
import { db, projectsTable } from "@workspace/db";
import type { ProjectData, BomNode } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { getBlueprintForProduct } from "../lib/sde";
import { resolveNames } from "../lib/esi";

const router = Router();

function canAccess(project: { ownerCharacterIds: unknown }, sessionIds: number[]): boolean {
  const owners = project.ownerCharacterIds as number[];
  return owners.some((id) => sessionIds.includes(id));
}

router.get("/projects", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  try {
    const all = await db.select().from(projectsTable);
    const rows = all.filter((p) => canAccess(p, sessionIds));
    return res.json(
      rows.map((p) => ({
        id: p.id,
        name: p.name,
        productTypeId: p.productTypeId,
        productName: p.productName,
        runs: p.runs,
        me: p.me,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }))
    );
  } catch (err) {
    logger.error({ err }, "Failed to list projects");
    return res.status(500).json({ error: "Failed to list projects" });
  }
});

router.post("/projects", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const { name, productTypeId, runs: rawRuns, me: rawMe } = req.body as {
    name: string;
    productTypeId: number;
    runs?: number;
    me?: number;
  };
  if (!name || !productTypeId) {
    return res.status(400).json({ error: "name and productTypeId required" });
  }
  const runs = Math.max(1, rawRuns ?? 1);
  const me = Math.min(10, Math.max(0, rawMe ?? 10));

  try {
    const names = await resolveNames([productTypeId]);
    const productName = names.get(productTypeId) ?? `Type ${productTypeId}`;

    const blueprint = await getBlueprintForProduct(productTypeId);
    let bomNodes: BomNode[] = [];

    if (blueprint) {
      const materialIds = blueprint.materials.map((m) => m.typeId);
      const matNames = await resolveNames(materialIds);
      const runsNeeded = Math.ceil(runs / blueprint.productQuantity);
      bomNodes = blueprint.materials.map((m): BomNode => ({
        typeId: m.typeId,
        typeName: matNames.get(m.typeId) ?? `Type ${m.typeId}`,
        quantityNeeded: Math.max(1, Math.ceil(m.quantity * runsNeeded * (1 - me / 100))),
        quantityAvailable: 0,
        decision: "buy",
        piTier: null,
        assignedCharacterId: null,
        children: [],
        expanded: false,
      }));
    }

    const data: ProjectData = { bomNodes, notes: "", inventorySynced: false };
    const [project] = await db
      .insert(projectsTable)
      .values({
        name,
        productTypeId,
        productName,
        runs,
        me,
        data: data as unknown as ProjectData,
        ownerCharacterIds: sessionIds as unknown as number[],
      })
      .returning();
    return res.status(201).json(project);
  } catch (err) {
    logger.error({ err }, "Failed to create project");
    return res.status(500).json({ error: "Failed to create project" });
  }
});

router.get("/projects/:id", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;
  try {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(project, sessionIds)) return res.status(403).json({ error: "Not authorized" });
    return res.json(project);
  } catch (err) {
    logger.error({ err, id }, "Failed to get project");
    return res.status(500).json({ error: "Failed to get project" });
  }
});

router.put("/projects/:id", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;
  try {
    const [existing] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!existing) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(existing, sessionIds)) return res.status(403).json({ error: "Not authorized" });

    const { name, runs, me, data } = req.body as {
      name?: string;
      runs?: number;
      me?: number;
      data?: unknown;
    };

    const [updated] = await db
      .update(projectsTable)
      .set({
        ...(name !== undefined ? { name } : {}),
        ...(runs !== undefined ? { runs: Math.max(1, runs) } : {}),
        ...(me !== undefined ? { me: Math.min(10, Math.max(0, me)) } : {}),
        ...(data !== undefined ? { data: data as unknown as ProjectData } : {}),
        updatedAt: new Date(),
      })
      .where(eq(projectsTable.id, id))
      .returning();
    return res.json(updated);
  } catch (err) {
    logger.error({ err, id }, "Failed to update project");
    return res.status(500).json({ error: "Failed to update project" });
  }
});

router.delete("/projects/:id", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;
  try {
    const [existing] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!existing) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(existing, sessionIds)) return res.status(403).json({ error: "Not authorized" });
    await db.delete(projectsTable).where(eq(projectsTable.id, id));
    return res.json({ success: true });
  } catch (err) {
    logger.error({ err, id }, "Failed to delete project");
    return res.status(500).json({ error: "Failed to delete project" });
  }
});

export default router;
