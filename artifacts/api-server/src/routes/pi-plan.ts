import { Router } from "express";
import { db, projectsTable, eveCharactersTable, userSettingsTable } from "@workspace/db";
import type { BomNode } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { optimizePiPlan } from "../lib/pi-optimizer";
import { resolveNames } from "../lib/esi";

const router = Router();

function canAccess(project: { ownerCharacterIds: unknown }, sessionIds: number[]): boolean {
  const owners = project.ownerCharacterIds as number[];
  return owners.some((id) => sessionIds.includes(id));
}

function collectPiNodes(
  nodes: BomNode[]
): Array<{ typeId: number; typeName: string; quantityNeeded: number; assignedCharacterId: number | null; piShared: boolean }> {
  const result: Array<{
    typeId: number;
    typeName: string;
    quantityNeeded: number;
    assignedCharacterId: number | null;
    piShared: boolean;
  }> = [];
  for (const node of nodes) {
    if (node.decision === "pi") {
      // piShared nodes are distributed across all characters (assignedCharacterId = null = round-robin).
      result.push({
        typeId: node.typeId,
        typeName: node.typeName,
        quantityNeeded: node.quantityNeeded,
        assignedCharacterId: node.piShared ? null : (node.assignedCharacterId ?? null),
        piShared: node.piShared ?? false,
      });
    }
    if (node.children?.length) {
      result.push(...collectPiNodes(node.children));
    }
  }
  return result;
}

router.post("/projects/:id/pi-plan", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const projectId = req.params["id"] as string;
  const { cycleDuration } = req.body as { cycleDuration: 1 | 3 | 5 | 7 | 14 };

  if (!cycleDuration || ![1, 3, 5, 7, 14].includes(cycleDuration)) {
    return res.status(400).json({ error: "cycleDuration must be one of 1, 3, 5, 7, 14" });
  }

  try {
    const rows = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
    const project = rows[0];
    if (!project || !canAccess(project, sessionIds)) {
      return res.status(404).json({ error: "Project not found" });
    }

    const data = project.data as {
      bomNodes?: BomNode[];
      notes?: string;
      inventorySynced?: boolean;
      piPlan?: Record<string, unknown>;
    };

    const piNodes = collectPiNodes(data.bomNodes ?? []);
    if (piNodes.length === 0) {
      return res.status(400).json({ error: "No PI nodes found in project BOM" });
    }

    const chars = await db
      .select({
        characterId: eveCharactersTable.characterId,
        characterName: eveCharactersTable.characterName,
      })
      .from(eveCharactersTable)
      .where(inArray(eveCharactersTable.characterId, sessionIds));

    const allTypeIds = piNodes.map((n) => n.typeId);
    const typeNames = await resolveNames(allTypeIds);

    let homeSystemId: number | null = null;
    try {
      const primaryCharId = sessionIds[0];
      if (primaryCharId) {
        const settingsRows = await db
          .select()
          .from(userSettingsTable)
          .where(eq(userSettingsTable.primaryCharacterId, primaryCharId));
        if (settingsRows[0]?.settings) {
          const settings = settingsRows[0].settings as { homeSystemId?: number };
          homeSystemId = settings.homeSystemId ?? null;
        }
      }
    } catch {
      // Settings unavailable — continue without home system
    }

    const plan = await optimizePiPlan(
      {
        piNodes,
        characters: chars,
        cycleDuration,
        homeSystemId,
      },
      typeNames
    );

    const updatedData = {
      bomNodes: data.bomNodes ?? [],
      notes: data.notes ?? "",
      inventorySynced: data.inventorySynced ?? false,
      piPlan: plan as unknown as Record<string, unknown>,
    };

    await db
      .update(projectsTable)
      .set({ data: updatedData, updatedAt: new Date() })
      .where(eq(projectsTable.id, projectId));

    return res.json(plan);
  } catch (err) {
    logger.error({ err, projectId }, "Failed to generate PI plan");
    return res.status(500).json({ error: "Failed to generate PI plan" });
  }
});

router.get("/projects/:id/pi-plan", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const projectId = req.params["id"] as string;

  try {
    const rows = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
    const project = rows[0];
    if (!project || !canAccess(project, sessionIds)) {
      return res.status(404).json({ error: "Project not found" });
    }

    const data = project.data as { piPlan?: Record<string, unknown> };
    return res.json(data.piPlan ?? null);
  } catch (err) {
    logger.error({ err, projectId }, "Failed to fetch PI plan");
    return res.status(500).json({ error: "Failed to fetch PI plan" });
  }
});

export default router;
