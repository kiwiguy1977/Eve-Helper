import { logger } from "./logger";

const SDE_BLUEPRINTS_URL = "https://sde.hoboleaks.space/tq/blueprints.json";

export interface SdeMaterial {
  typeId: number;
  quantity: number;
}

export interface SdeBlueprint {
  blueprintTypeId: number;
  materials: SdeMaterial[];
  productQuantity: number;
  time: number;
}

let cachePromise: Promise<Map<number, SdeBlueprint>> | null = null;

async function loadSdeCache(): Promise<Map<number, SdeBlueprint>> {
  logger.info("Fetching SDE blueprints from Hoboleaks...");
  const res = await fetch(SDE_BLUEPRINTS_URL, {
    headers: { Accept: "application/json", "User-Agent": "EVE-Companion/1.0" },
  });
  if (!res.ok) {
    throw new Error(`SDE fetch failed: ${res.status} ${res.statusText}`);
  }
  const raw = (await res.json()) as Record<
    string,
    {
      activities?: {
        manufacturing?: {
          materials?: Array<{ typeID: number; quantity: number }>;
          products?: Array<{ typeID: number; quantity: number }>;
          time?: number;
        };
      };
      blueprintTypeID: number;
    }
  >;

  const map = new Map<number, SdeBlueprint>();
  for (const [bpTypeIdStr, bpData] of Object.entries(raw)) {
    const mfg = bpData.activities?.manufacturing;
    if (!mfg?.materials?.length || !mfg.products?.length) continue;
    for (const product of mfg.products) {
      map.set(product.typeID, {
        blueprintTypeId: parseInt(bpTypeIdStr, 10),
        materials: mfg.materials.map((m) => ({ typeId: m.typeID, quantity: m.quantity })),
        productQuantity: product.quantity,
        time: mfg.time ?? 0,
      });
    }
  }

  logger.info({ count: map.size }, "SDE blueprints cache loaded");
  return map;
}

export function getSdeCache(): Promise<Map<number, SdeBlueprint>> {
  if (!cachePromise) {
    cachePromise = loadSdeCache().catch((err) => {
      cachePromise = null;
      throw err;
    });
  }
  return cachePromise;
}

export async function getBlueprintForProduct(productTypeId: number): Promise<SdeBlueprint | null> {
  const cache = await getSdeCache();
  return cache.get(productTypeId) ?? null;
}

export function preWarmSde(): void {
  getSdeCache().catch((err) => {
    logger.error({ err }, "SDE pre-warm failed");
  });
}

const SDE_PI_SCHEMATICS_URL = "https://sde.hoboleaks.space/tq/planetaryschematics.json";

export interface PiSchematicInput {
  typeId: number;
  quantity: number;
}

export interface PiSchematic {
  schematicId: number;
  cycleTime: number;
  inputs: PiSchematicInput[];
  output: { typeId: number; quantity: number };
}

let piSchematicsPromise: Promise<{
  byId: Map<number, PiSchematic>;
  byOutputTypeId: Map<number, PiSchematic>;
}> | null = null;

async function loadPiSchematics() {
  logger.info("Fetching PI schematics from Hoboleaks...");
  const res = await fetch(SDE_PI_SCHEMATICS_URL, {
    headers: { Accept: "application/json", "User-Agent": "EVE-Companion/1.0" },
  });
  if (!res.ok) {
    throw new Error(`PI schematics fetch failed: ${res.status} ${res.statusText}`);
  }
  const raw = (await res.json()) as Record<
    string,
    {
      cycleTime?: number;
      types?: Record<string, { quantity: number; isInput: boolean }>;
    }
  >;

  const byId = new Map<number, PiSchematic>();
  const byOutputTypeId = new Map<number, PiSchematic>();

  for (const [idStr, data] of Object.entries(raw)) {
    const id = parseInt(idStr, 10);
    const inputs: PiSchematicInput[] = [];
    let output: { typeId: number; quantity: number } | null = null;

    for (const [typeIdStr, info] of Object.entries(data.types ?? {})) {
      const typeId = parseInt(typeIdStr, 10);
      if (info.isInput) {
        inputs.push({ typeId, quantity: info.quantity });
      } else {
        output = { typeId, quantity: info.quantity };
      }
    }

    if (!output || inputs.length === 0) continue;

    const schematic: PiSchematic = {
      schematicId: id,
      cycleTime: data.cycleTime ?? 1800,
      inputs,
      output,
    };
    byId.set(id, schematic);
    byOutputTypeId.set(output.typeId, schematic);
  }

  logger.info({ count: byId.size }, "PI schematics loaded");
  return { byId, byOutputTypeId };
}

export function getPiSchematics() {
  if (!piSchematicsPromise) {
    piSchematicsPromise = loadPiSchematics().catch((err) => {
      piSchematicsPromise = null;
      throw err;
    });
  }
  return piSchematicsPromise;
}

export async function getPiSchematicByOutput(outputTypeId: number): Promise<PiSchematic | null> {
  const { byOutputTypeId } = await getPiSchematics();
  return byOutputTypeId.get(outputTypeId) ?? null;
}
