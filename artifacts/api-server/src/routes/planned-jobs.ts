import { Router } from "express";
import { db, projectsTable, plannedJobsTable, userSettingsTable } from "@workspace/db";
import type { BomNode, MaterialSnapshotItem } from "@workspace/db";
import { eq, and, inArray } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { getCharacterAssets, getValidAccessToken } from "../lib/esi";

const router = Router();

const PLAYER_STRUCTURE_THRESHOLD = 1_000_000_000_000;

function canAccess(project: { ownerCharacterIds: unknown }, sessionIds: number[]): boolean {
  const owners = project.ownerCharacterIds as number[];
  return owners.some((id) => sessionIds.includes(id));
}

function collectManufactureNodes(nodes: BomNode[]): BomNode[] {
  const result: BomNode[] = [];
  for (const node of nodes) {
    if (node.decision === "manufacture" && node.assignedCharacterId !== null) {
      result.push(node);
    }
    if (node.children.length > 0) {
      result.push(...collectManufactureNodes(node.children));
    }
  }
  return result;
}

function resolveTopLocation(
  locationId: number,
  locationType: string,
  assetMap: Map<number, { location_id: number; location_type: string }>
): number {
  let depth = 0;
  let curId = locationId;
  let curType = locationType;

  while (depth < 10) {
    if (curType === "station" || curType === "solar_system") return curId;
    if (curType === "item") {
      const parent = assetMap.get(curId);
      if (parent) {
        curId = parent.location_id;
        curType = parent.location_type;
        depth++;
        continue;
      }
      return curId;
    }
    return curId;
  }
  return curId;
}

interface AssetsByLocation {
  [locationId: number]: { [typeId: number]: number };
}

async function buildAssetIndex(characterId: number): Promise<AssetsByLocation> {
  try {
    const rawAssets = await getCharacterAssets(characterId);
    const assetMap = new Map(rawAssets.map((a) => [a.item_id, a]));
    const index: AssetsByLocation = {};

    for (const asset of rawAssets) {
      const topId = resolveTopLocation(
        asset.location_id,
        asset.location_type,
        assetMap as Map<number, { location_id: number; location_type: string }>
      );
      if (!index[topId]) index[topId] = {};
      index[topId][asset.type_id] = (index[topId][asset.type_id] ?? 0) + asset.quantity;

      if (asset.location_id > PLAYER_STRUCTURE_THRESHOLD) {
        if (!index[asset.location_id]) index[asset.location_id] = {};
        index[asset.location_id][asset.type_id] = (index[asset.location_id][asset.type_id] ?? 0) + asset.quantity;
      }
    }

    return index;
  } catch (err) {
    logger.warn({ err, characterId }, "Could not fetch assets for character");
    return {};
  }
}

async function getMarketPrices(): Promise<Map<number, number>> {
  const priceMap = new Map<number, number>();
  try {
    const res = await fetch("https://esi.evetech.net/latest/markets/prices/?datasource=tranquility", {
      headers: { Accept: "application/json", "User-Agent": "EVE-Companion/1.0" },
    });
    if (res.ok) {
      const data = (await res.json()) as { type_id: number; average_price?: number; adjusted_price?: number }[];
      for (const entry of data) {
        priceMap.set(entry.type_id, entry.average_price ?? entry.adjusted_price ?? 0);
      }
    }
  } catch (err) {
    logger.warn({ err }, "Failed to fetch market prices");
  }
  return priceMap;
}

async function getCharacterName(characterId: number): Promise<string> {
  try {
    await getValidAccessToken(characterId);
    const { db: localDb, eveCharactersTable } = await import("@workspace/db");
    const { eq: eqFn } = await import("drizzle-orm");
    const [char] = await localDb.select({ characterName: eveCharactersTable.characterName })
      .from(eveCharactersTable)
      .where(eqFn(eveCharactersTable.characterId, characterId));
    return char?.characterName ?? `Character ${characterId}`;
  } catch {
    return `Character ${characterId}`;
  }
}

router.post("/projects/:id/generate-jobs", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;

  try {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(project, sessionIds)) return res.status(403).json({ error: "Not authorized" });

    const bomNodes = (project.data as { bomNodes: BomNode[] }).bomNodes ?? [];
    const manufactureNodes = collectManufactureNodes(bomNodes);

    if (manufactureNodes.length === 0) {
      return res.status(400).json({ error: "No manufacture nodes with assigned characters found" });
    }

    const primaryCharacterId = sessionIds[0];

    const [settingsRow] = await db
      .select()
      .from(userSettingsTable)
      .where(eq(userSettingsTable.primaryCharacterId, primaryCharacterId));

    const settings = (settingsRow?.settings ?? {}) as {
      preferredStations?: { category: string; locationId: number; locationName: string }[];
      tradeHubId?: number;
      tradeHubName?: string;
    };

    const preferredStations = settings.preferredStations ?? [];

    const characterIds = [...new Set(manufactureNodes.map((n) => n.assignedCharacterId!))];
    const assetIndices = new Map<number, AssetsByLocation>();

    await Promise.all(
      characterIds.map(async (cid) => {
        const index = await buildAssetIndex(cid);
        assetIndices.set(cid, index);
      })
    );

    const characterNames = new Map<number, string>();
    await Promise.all(
      characterIds.map(async (cid) => {
        try {
          const { db: localDb, eveCharactersTable } = await import("@workspace/db");
          const { eq: eqFn } = await import("drizzle-orm");
          const [char] = await localDb.select({ characterName: eveCharactersTable.characterName })
            .from(eveCharactersTable)
            .where(eqFn(eveCharactersTable.characterId, cid));
          characterNames.set(cid, char?.characterName ?? `Character ${cid}`);
        } catch {
          characterNames.set(cid, `Character ${cid}`);
        }
      })
    );

    await db
      .delete(plannedJobsTable)
      .where(
        and(
          eq(plannedJobsTable.projectId, id),
          inArray(plannedJobsTable.status, ["pending", "ready"])
        )
      );

    // Group nodes by character so each character's jobs share a single running
    // inventory pool. This prevents two jobs that need the same material from
    // both claiming the full on-hand quantity — the second job only sees what
    // is left after the first job's allocation.
    const nodesByChar = new Map<number, typeof manufactureNodes>();
    for (const node of manufactureNodes) {
      const cid = node.assignedCharacterId!;
      if (!nodesByChar.has(cid)) nodesByChar.set(cid, []);
      nodesByChar.get(cid)!.push(node);
    }

    const station = preferredStations[0] ?? null;
    const stationId = station?.locationId ?? null;
    const stationName = station?.locationName ?? null;

    const newJobs: Array<{
      projectId: string;
      characterId: number;
      characterName: string;
      itemTypeId: number;
      itemName: string;
      quantity: number;
      stationId: number | null;
      stationName: string | null;
      status: string;
      materialSnapshot: MaterialSnapshotItem[];
    }> = [];

    for (const [characterId, nodes] of nodesByChar) {
      const characterName = characterNames.get(characterId) ?? `Character ${characterId}`;
      const assetIndex = assetIndices.get(characterId) ?? {};
      const rawInventory = stationId ? (assetIndex[stationId] ?? {}) : {};

      // Mutable running inventory — each job consumes from it in order so that
      // combined demand across jobs never double-counts available stock.
      const runningInventory = new Map<number, number>(
        Object.entries(rawInventory).map(([k, v]) => [parseInt(k), v as number])
      );

      for (const node of nodes) {
        const materials: MaterialSnapshotItem[] = (node.children ?? []).map((child) => {
          const onHand = runningInventory.get(child.typeId) ?? 0;
          const allocated = Math.min(onHand, child.quantityNeeded);
          // Consume this allocation from the shared pool for subsequent jobs.
          runningInventory.set(child.typeId, onHand - allocated);
          return {
            typeId: child.typeId,
            typeName: child.typeName,
            needed: child.quantityNeeded,
            available: allocated,
          };
        });

        const allReady = materials.length > 0 && materials.every((m) => m.available >= m.needed);
        const status = allReady ? "ready" : "pending";

        newJobs.push({
          projectId: id,
          characterId,
          characterName,
          itemTypeId: node.typeId,
          itemName: node.typeName,
          quantity: node.quantityNeeded,
          stationId,
          stationName,
          status,
          materialSnapshot: materials,
        });
      }
    }

    const inserted = await db.insert(plannedJobsTable).values(newJobs).returning();

    return res.json({
      created: inserted.length,
      jobs: inserted.map((j) => ({
        id: j.id,
        itemName: j.itemName,
        characterName: j.characterName,
        stationName: j.stationName,
        status: j.status,
        materialsCount: (j.materialSnapshot as MaterialSnapshotItem[]).length,
        deficitCount: (j.materialSnapshot as MaterialSnapshotItem[]).filter(
          (m) => m.available < m.needed
        ).length,
      })),
    });
  } catch (err) {
    logger.error({ err, id }, "Failed to generate planned jobs");
    return res.status(500).json({ error: "Failed to generate planned jobs" });
  }
});

router.get("/projects/:id/jobs", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;

  try {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(project, sessionIds)) return res.status(403).json({ error: "Not authorized" });

    const jobs = await db
      .select()
      .from(plannedJobsTable)
      .where(eq(plannedJobsTable.projectId, id));

    return res.json(
      jobs.map((j) => ({
        id: j.id,
        projectId: j.projectId,
        characterId: Number(j.characterId),
        characterName: j.characterName,
        itemTypeId: j.itemTypeId,
        itemName: j.itemName,
        quantity: j.quantity,
        stationId: j.stationId !== null ? Number(j.stationId) : null,
        stationName: j.stationName,
        status: j.status,
        materialSnapshot: j.materialSnapshot as MaterialSnapshotItem[],
        createdAt: j.createdAt,
        updatedAt: j.updatedAt,
      }))
    );
  } catch (err) {
    logger.error({ err, id }, "Failed to list planned jobs");
    return res.status(500).json({ error: "Failed to list planned jobs" });
  }
});

router.patch("/jobs/:jobId", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const jobId = req.params["jobId"] as string;

  const { status } = req.body as { status: string };
  const validStatuses = ["pending", "ready", "started", "completed"];
  if (!status || !validStatuses.includes(status)) {
    return res.status(400).json({ error: `status must be one of: ${validStatuses.join(", ")}` });
  }

  try {
    const [job] = await db.select().from(plannedJobsTable).where(eq(plannedJobsTable.id, jobId));
    if (!job) return res.status(404).json({ error: "Job not found" });

    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, job.projectId));
    if (!project || !canAccess(project, sessionIds)) {
      return res.status(403).json({ error: "Not authorized" });
    }

    const [updated] = await db
      .update(plannedJobsTable)
      .set({ status, updatedAt: new Date() })
      .where(eq(plannedJobsTable.id, jobId))
      .returning();

    return res.json({
      id: updated.id,
      status: updated.status,
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    logger.error({ err, jobId }, "Failed to update job status");
    return res.status(500).json({ error: "Failed to update job status" });
  }
});

router.get("/projects/:id/shopping-list", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;

  try {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(project, sessionIds)) return res.status(403).json({ error: "Not authorized" });

    const jobs = await db
      .select()
      .from(plannedJobsTable)
      .where(
        and(
          eq(plannedJobsTable.projectId, id),
          inArray(plannedJobsTable.status, ["pending", "ready", "started"])
        )
      );

    const deficitMap = new Map<number, { typeName: string; totalNeeded: number; totalAvailable: number }>();

    // Aggregate ALL materials across all jobs (not just deficit rows).
    // This gives a complete picture so aggregate shortages are never missed —
    // a material that is fine for Job A but short for Job B will still surface
    // correctly because both jobs contribute to the totals.
    for (const job of jobs) {
      const snapshot = job.materialSnapshot as MaterialSnapshotItem[];
      for (const mat of snapshot) {
        const existing = deficitMap.get(mat.typeId);
        if (existing) {
          existing.totalNeeded += mat.needed;
          existing.totalAvailable += mat.available;
        } else {
          deficitMap.set(mat.typeId, {
            typeName: mat.typeName,
            totalNeeded: mat.needed,
            totalAvailable: mat.available,
          });
        }
      }
    }

    const prices = await getMarketPrices();

    // Filter to only items where aggregate demand exceeds aggregate supply.
    const items = [...deficitMap.entries()]
      .map(([typeId, { typeName, totalNeeded, totalAvailable }]) => {
        const deficit = Math.max(0, totalNeeded - totalAvailable);
        const unitPrice = prices.get(typeId) ?? 0;
        return {
          typeId,
          typeName,
          totalNeeded,
          totalAvailable,
          deficit,
          estimatedIsk: deficit * unitPrice,
          unitPrice,
        };
      })
      .filter((item) => item.deficit > 0);

    items.sort((a, b) => b.estimatedIsk - a.estimatedIsk);

    const totalEstimatedIsk = items.reduce((sum, item) => sum + item.estimatedIsk, 0);

    return res.json({ items, totalEstimatedIsk });
  } catch (err) {
    logger.error({ err, id }, "Failed to get shopping list");
    return res.status(500).json({ error: "Failed to get shopping list" });
  }
});

router.delete("/projects/:id/jobs", requireAuth, async (req, res) => {
  const sessionIds = req.session.characterIds ?? [];
  const id = req.params["id"] as string;

  try {
    const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
    if (!project) return res.status(404).json({ error: "Project not found" });
    if (!canAccess(project, sessionIds)) return res.status(403).json({ error: "Not authorized" });

    const deleted = await db
      .delete(plannedJobsTable)
      .where(
        and(
          eq(plannedJobsTable.projectId, id),
          inArray(plannedJobsTable.status, ["pending", "ready"])
        )
      )
      .returning({ id: plannedJobsTable.id });

    return res.json({ deleted: deleted.length });
  } catch (err) {
    logger.error({ err, id }, "Failed to clear planned jobs");
    return res.status(500).json({ error: "Failed to clear planned jobs" });
  }
});

export default router;
