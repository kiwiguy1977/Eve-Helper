import { Router } from "express";
import { getBlueprintForProduct, getSdeCache } from "../lib/sde";
import { resolveNames } from "../lib/esi";
import { logger } from "../lib/logger";

const router = Router();

router.get("/blueprints/search", async (req, res) => {
  const query = ((req.query["q"] as string) ?? "").trim();
  if (query.length < 2) return res.json([]);

  try {
    const esiRes = await fetch("https://esi.evetech.net/latest/universe/ids/?language=en", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": "EVE-Companion/1.0",
      },
      body: JSON.stringify([query]),
    });

    if (!esiRes.ok) return res.json([]);

    const esiData = (await esiRes.json()) as {
      inventory_types?: Array<{ id: number; name: string }>;
    };
    const types = esiData.inventory_types ?? [];

    const sde = await getSdeCache();
    const results = types
      .filter((t) => sde.has(t.id))
      .slice(0, 20)
      .map((t) => ({ typeId: t.id, typeName: t.name }));

    return res.json(results);
  } catch (err) {
    logger.error({ err, query }, "Blueprint search failed");
    return res.status(500).json({ error: "Search failed" });
  }
});

router.get("/blueprints/:typeId/materials", async (req, res) => {
  const typeId = parseInt(req.params["typeId"] as string, 10);
  const me = Math.min(10, Math.max(0, parseInt((req.query["me"] as string) ?? "10", 10)));
  const parentQty = Math.max(1, parseInt((req.query["parentQty"] as string) ?? "1", 10));

  try {
    const blueprint = await getBlueprintForProduct(typeId);
    if (!blueprint) {
      return res.status(404).json({ error: "No manufacturing blueprint found for this type" });
    }

    const runsNeeded = Math.ceil(parentQty / blueprint.productQuantity);
    const materialTypeIds = blueprint.materials.map((m) => m.typeId);
    const names = await resolveNames(materialTypeIds);

    const materials = blueprint.materials.map((m) => ({
      typeId: m.typeId,
      typeName: names.get(m.typeId) ?? `Type ${m.typeId}`,
      quantityNeeded: Math.max(1, Math.ceil(m.quantity * runsNeeded * (1 - me / 100))),
      quantityAvailable: 0,
      decision: "buy" as const,
      piTier: null,
      assignedCharacterId: null,
      children: [],
      expanded: false,
    }));

    return res.json({
      blueprintTypeId: blueprint.blueprintTypeId,
      productTypeId: typeId,
      productQuantity: blueprint.productQuantity,
      runsNeeded,
      time: blueprint.time,
      materials,
    });
  } catch (err) {
    logger.error({ err, typeId }, "Blueprint materials fetch failed");
    return res.status(500).json({ error: "Failed to fetch blueprint materials" });
  }
});

export default router;
