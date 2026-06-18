import { Router } from "express";
import { getPiColonies, getColonyLayout, resolveNames } from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

const PLANET_TYPE_MAP: Record<string, string> = {
  temperate: "Temperate",
  barren: "Barren",
  ice: "Ice",
  gas: "Gas",
  lava: "Lava",
  oceanic: "Ocean",
  plasma: "Plasma",
  storm: "Storm",
};

router.get("/characters/:characterId/pi/colonies", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const colonies = await getPiColonies(characterId);

  const planetIds = colonies.map((c) => c.planet_id);
  const systemIds = colonies.map((c) => c.solar_system_id);
  const allIds = [...new Set([...planetIds, ...systemIds])];
  const names = await resolveNames(allIds);

  const result = colonies.map((c) => ({
    planetId: c.planet_id,
    planetName: names.get(c.planet_id) ?? `Planet ${c.planet_id}`,
    planetType: PLANET_TYPE_MAP[c.planet_type] ?? c.planet_type,
    solarSystemName: names.get(c.solar_system_id) ?? `System ${c.solar_system_id}`,
    upgradeLevel: c.upgrade_level,
    numPins: c.num_pins,
    lastUpdate: c.last_update,
  }));

  return res.json(result);
});

router.get("/characters/:characterId/pi/colonies/:planetId", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const planetId = parseInt(req.params['planetId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const [layout, planetNames] = await Promise.all([
    getColonyLayout(characterId, planetId),
    resolveNames([planetId]),
  ]);

  const typeIds = [...new Set(layout.pins.map((p) => p.type_id))];
  const productTypeIds = layout.pins
    .map((p) => p.extractor_details?.product_type_id)
    .filter((id): id is number => !!id);

  const names = await resolveNames([...typeIds, ...productTypeIds]);

  const pins = layout.pins.map((p) => ({
    pinId: p.pin_id,
    typeId: p.type_id,
    typeName: names.get(p.type_id) ?? `Type ${p.type_id}`,
    latitude: p.latitude,
    longitude: p.longitude,
    schematicId: p.schematic_id ?? null,
    extractorDetails: p.extractor_details
      ? {
          productTypeId: p.extractor_details.product_type_id ?? 0,
          productTypeName: names.get(p.extractor_details.product_type_id ?? 0) ?? "Unknown",
          cycleTime: p.extractor_details.cycle_time ?? 0,
          headRadius: p.extractor_details.head_radius ?? 0,
          expiryTime: p.extractor_details.expiry_time ?? null,
        }
      : null,
  }));

  return res.json({
    planetId,
    planetName: planetNames.get(planetId) ?? `Planet ${planetId}`,
    pins,
  });
});

router.get("/characters/:characterId/pi/summary", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const colonies = await getPiColonies(characterId);
  const now = new Date();
  const soon = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  let extractorsExpiringSoon = 0;
  let idleFactories = 0;
  let activeExtractors = 0;

  await Promise.all(
    colonies.map(async (colony) => {
      try {
        const layout = await getColonyLayout(characterId, colony.planet_id);
        for (const pin of layout.pins) {
          if (pin.extractor_details) {
            activeExtractors++;
            if (pin.extractor_details.expiry_time) {
              const expiry = new Date(pin.extractor_details.expiry_time);
              if (expiry <= soon) extractorsExpiringSoon++;
            } else {
              extractorsExpiringSoon++;
            }
          } else if (pin.factory_details || pin.schematic_id) {
            idleFactories++;
          }
        }
      } catch {}
    })
  );

  return res.json({
    totalColonies: colonies.length,
    extractorsExpiringSoon,
    idleFactories,
    activeExtractors,
  });
});

export default router;
