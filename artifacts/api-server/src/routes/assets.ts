import { Router } from "express";
import { getCharacterAssets, getStructureName, resolveNames } from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";
import { logger } from "../lib/logger";

const router = Router();

const PLAYER_STRUCTURE_THRESHOLD = 1_000_000_000_000;

router.get("/characters/:characterId/assets", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params["characterId"] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const rawAssets = await getCharacterAssets(characterId);

    // Build item_id → asset map so we can walk up container chains
    const assetMap = new Map(rawAssets.map((a) => [a.item_id, a]));

    // Walk up until we find a station, structure, or solar_system location
    function resolveTopLocationId(locationId: number, locationTypeHint: string, depth = 0): { id: number; type: string } {
      if (depth > 10) return { id: locationId, type: "unknown" };
      if (locationTypeHint === "station" || locationTypeHint === "solar_system") {
        return { id: locationId, type: locationTypeHint };
      }
      if (locationTypeHint === "item") {
        const parent = assetMap.get(locationId);
        if (parent) {
          return resolveTopLocationId(parent.location_id, parent.location_type, depth + 1);
        }
        // Could be a player structure
        return { id: locationId, type: locationId > PLAYER_STRUCTURE_THRESHOLD ? "structure" : "unknown" };
      }
      // location_id is a structure or unknown
      return {
        id: locationId,
        type: locationId > PLAYER_STRUCTURE_THRESHOLD ? "structure" : "station",
      };
    }

    // Group items by resolved top-level location
    const locationGroups = new Map<
      number,
      { locationType: string; items: typeof rawAssets }
    >();

    for (const asset of rawAssets) {
      const { id: topId, type: topType } = resolveTopLocationId(
        asset.location_id,
        asset.location_type
      );
      if (!locationGroups.has(topId)) {
        locationGroups.set(topId, { locationType: topType, items: [] });
      }
      locationGroups.get(topId)!.items.push(asset);
    }

    // Resolve all type names
    const allTypeIds = [...new Set(rawAssets.map((a) => a.type_id))];
    const typeNames = await resolveNames(allTypeIds);

    // Resolve all location names
    const stationIds = [...locationGroups.entries()]
      .filter(([, g]) => g.locationType === "station" || g.locationType === "solar_system")
      .map(([id]) => id);

    const locationNames = await resolveNames(stationIds);

    // Resolve player structure names
    const structureIds = [...locationGroups.entries()]
      .filter(([, g]) => g.locationType === "structure")
      .map(([id]) => id);

    await Promise.all(
      structureIds.map(async (id) => {
        try {
          const name = await getStructureName(characterId, id);
          if (name) locationNames.set(id, name);
        } catch {
          logger.warn({ structureId: id }, "Could not resolve structure name");
        }
      })
    );

    // Build response
    const result = [...locationGroups.entries()]
      .map(([locationId, group]) => ({
        locationId,
        locationName:
          locationNames.get(locationId) ??
          (group.locationType === "structure"
            ? `Structure ${locationId}`
            : `Location ${locationId}`),
        locationType: group.locationType as "station" | "structure" | "solar_system" | "unknown",
        itemCount: group.items.length,
        totalItems: group.items.reduce((sum, i) => sum + i.quantity, 0),
        items: group.items.map((item) => ({
          itemId: item.item_id,
          typeId: item.type_id,
          typeName: typeNames.get(item.type_id) ?? `Type ${item.type_id}`,
          quantity: item.quantity,
          locationFlag: item.location_flag,
          isSingleton: item.is_singleton,
        })),
      }))
      .sort((a, b) => b.totalItems - a.totalItems);

    return res.json(result);
  } catch (err) {
    logger.error({ err, characterId }, "Failed to fetch assets");
    return res.status(500).json({ error: "Failed to fetch assets" });
  }
});

export default router;
