import { Router } from "express";
import { db, userSettingsTable } from "@workspace/db";
import type { UserSettingsData } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { resolveNames } from "../lib/esi";

const router = Router();

const DEFAULT_SETTINGS: UserSettingsData = {
  homeSystemId: null,
  homeSystemName: null,
  tradeHubId: 60003760,
  tradeHubName: "Jita IV - Moon 4 - Caldari Navy Assembly Plant",
  preferredStations: [],
};

router.get("/settings", requireAuth, async (req, res) => {
  const primaryCharacterId = req.session.characterIds?.[0];
  if (!primaryCharacterId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  try {
    const [row] = await db
      .select()
      .from(userSettingsTable)
      .where(eq(userSettingsTable.primaryCharacterId, primaryCharacterId));
    return res.json(row ? row.settings : DEFAULT_SETTINGS);
  } catch (err) {
    logger.error({ err }, "Failed to get settings");
    return res.status(500).json({ error: "Failed to get settings" });
  }
});

router.put("/settings", requireAuth, async (req, res) => {
  const primaryCharacterId = req.session.characterIds?.[0];
  if (!primaryCharacterId) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  try {
    const body = req.body as UserSettingsData;
    await db
      .insert(userSettingsTable)
      .values({ primaryCharacterId, settings: body })
      .onConflictDoUpdate({
        target: userSettingsTable.primaryCharacterId,
        set: { settings: body, updatedAt: new Date() },
      });
    return res.json(body);
  } catch (err) {
    logger.error({ err }, "Failed to save settings");
    return res.status(500).json({ error: "Failed to save settings" });
  }
});

const ESI_BASE = "https://esi.evetech.net/latest";

router.get("/universe/search", requireAuth, async (req, res) => {
  const q = ((req.query["q"] as string) ?? "").trim();
  const category = ((req.query["category"] as string) ?? "solar_system,station").trim();

  if (q.length < 3) return res.json([]);

  const categories = category.split(",").map((c) => c.trim()).filter(Boolean);

  try {
    const params = new URLSearchParams({ search: q, strict: "false" });
    for (const cat of categories) params.append("categories", cat);

    const esiRes = await fetch(`${ESI_BASE}/search/?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    if (!esiRes.ok) return res.json([]);

    const data = (await esiRes.json()) as {
      solar_system?: number[];
      station?: number[];
    };

    const systemIds = data.solar_system ?? [];
    const stationIds = data.station ?? [];
    const ids = [...systemIds, ...stationIds].slice(0, 50);

    if (ids.length === 0) return res.json([]);

    const names = await resolveNames(ids);

    const results = ids
      .map((id) => ({
        id,
        name: names.get(id) ?? `ID ${id}`,
        category: systemIds.includes(id) ? "solar_system" : "station",
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return res.json(results);
  } catch (err) {
    logger.error({ err, q }, "Universe search failed");
    return res.status(500).json({ error: "Search failed" });
  }
});

export default router;
