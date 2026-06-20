import { Router } from "express";
import { db, userSettingsTable } from "@workspace/db";
import type { UserSettingsData } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";
import { resolveNames, getValidAccessToken } from "../lib/esi";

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
  const publicCats = categories.filter((c) => c !== "structure");
  const includeStructures = categories.includes("structure");

  try {
    const results: Array<{ id: number; name: string; category: string }> = [];

    // Public search for systems and stations
    if (publicCats.length > 0) {
      const params = new URLSearchParams({ search: q, strict: "false" });
      for (const cat of publicCats) params.append("categories", cat);

      const esiRes = await fetch(`${ESI_BASE}/search/?${params.toString()}`, {
        headers: { Accept: "application/json" },
      });

      if (esiRes.ok) {
        const data = (await esiRes.json()) as {
          solar_system?: number[];
          station?: number[];
        };
        const systemIds = data.solar_system ?? [];
        const stationIds = data.station ?? [];
        const publicIds = [...systemIds, ...stationIds].slice(0, 40);

        if (publicIds.length > 0) {
          const names = await resolveNames(publicIds);
          for (const id of publicIds) {
            results.push({
              id,
              name: names.get(id) ?? `ID ${id}`,
              category: systemIds.includes(id) ? "solar_system" : "station",
            });
          }
        }
      }
    }

    // Authenticated structure search
    if (includeStructures) {
      const primaryCharacterId = req.session.characterIds?.[0];
      if (primaryCharacterId) {
        try {
          const token = await getValidAccessToken(primaryCharacterId);
          const structParams = new URLSearchParams({ categories: "structure", search: q, strict: "false" });
          const structRes = await fetch(
            `${ESI_BASE}/characters/${primaryCharacterId}/search/?${structParams.toString()}`,
            { headers: { Accept: "application/json", Authorization: `Bearer ${token}` } }
          );

          if (structRes.ok) {
            const structData = (await structRes.json()) as { structure?: number[] };
            const structIds = (structData.structure ?? []).slice(0, 20);

            if (structIds.length > 0) {
              // Resolve structure names individually (requires auth)
              const structNames = await Promise.all(
                structIds.map(async (id) => {
                  try {
                    const r = await fetch(`${ESI_BASE}/universe/structures/${id}/`, {
                      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
                    });
                    if (!r.ok) return { id, name: `Structure ${id}` };
                    const info = (await r.json()) as { name: string };
                    return { id, name: info.name };
                  } catch {
                    return { id, name: `Structure ${id}` };
                  }
                })
              );

              for (const { id, name } of structNames) {
                results.push({ id, name, category: "structure" });
              }
            }
          }
        } catch (err) {
          logger.warn({ err }, "Structure search failed (may lack scope)");
        }
      }
    }

    results.sort((a, b) => a.name.localeCompare(b.name));
    return res.json(results.slice(0, 50));
  } catch (err) {
    logger.error({ err, q }, "Universe search failed");
    return res.status(500).json({ error: "Search failed" });
  }
});

export default router;
