import { logger } from "./logger";
import { getAvailableOres, estimateMineralsPerHour, MINERAL_NAMES, OreInfo, estimateUnitsPerHour } from "./ore-sde";

const ESI_BASE = "https://esi.evetech.net/latest";

interface SystemInfo {
  system_id: number;
  name: string;
  security_status: number;
  stargates?: number[];
}

const _systemCache = new Map<number, SystemInfo>();
const _stargateDestCache = new Map<number, number>();

async function fetchSystemInfo(systemId: number): Promise<SystemInfo | null> {
  if (_systemCache.has(systemId)) return _systemCache.get(systemId)!;
  try {
    const res = await fetch(`${ESI_BASE}/universe/systems/${systemId}/`, {
      headers: { "User-Agent": "EVE-Companion/1.0" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as SystemInfo;
    _systemCache.set(systemId, data);
    return data;
  } catch {
    return null;
  }
}

async function fetchStargateDestination(stargateId: number): Promise<number | null> {
  if (_stargateDestCache.has(stargateId)) return _stargateDestCache.get(stargateId)!;
  try {
    const res = await fetch(`${ESI_BASE}/universe/stargates/${stargateId}/`, {
      headers: { "User-Agent": "EVE-Companion/1.0" },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { destination: { system_id: number } };
    const destId = data.destination.system_id;
    _stargateDestCache.set(stargateId, destId);
    return destId;
  } catch {
    return null;
  }
}

export interface MineralRequirement {
  typeId: number;
  typeName: string;
  quantity: number;
}

export interface OreRecommendation {
  oreTypeId: number;
  oreName: string;
  mineralTypeId: number;
  mineralName: string;
  mineralPerHour: number;
  unitsPerHour: number;
  hoursNeeded: number;
}

export interface SystemRecommendation {
  systemId: number;
  systemName: string;
  secStatus: number;
  jumps: number;
  coveredMinerals: number[];
  ores: OreRecommendation[];
}

export async function recommendSystems(
  fromSystemId: number,
  minerals: MineralRequirement[],
  maxJumps = 5
): Promise<SystemRecommendation[]> {
  if (!minerals.length) return [];

  const neededTypeIds = new Set(minerals.map((m) => m.typeId));
  const quantityByTypeId = new Map<number, number>(minerals.map((m) => [m.typeId, m.quantity]));

  const visited = new Map<number, number>();
  visited.set(fromSystemId, 0);
  const queue: Array<{ systemId: number; jumps: number }> = [{ systemId: fromSystemId, jumps: 0 }];
  const results: SystemRecommendation[] = [];

  const MAX_SYSTEMS = 60;

  while (queue.length > 0 && visited.size <= MAX_SYSTEMS) {
    const item = queue.shift()!;
    const { systemId, jumps } = item;

    const sysInfo = await fetchSystemInfo(systemId);
    if (!sysInfo) continue;

    const ores = getAvailableOres(sysInfo.security_status);
    const coveredMinerals = new Set<number>();
    const oreRecs: OreRecommendation[] = [];

    for (const ore of ores) {
      for (const mineralTypeId of neededTypeIds) {
        if (!(ore.yieldsPerHundred[mineralTypeId] ?? 0)) continue;
        coveredMinerals.add(mineralTypeId);
        const mph = estimateMineralsPerHour(ore);
        const mineralPerHour = mph[mineralTypeId] ?? 0;
        const quantity = quantityByTypeId.get(mineralTypeId) ?? 0;
        const hoursNeeded = mineralPerHour > 0 ? quantity / mineralPerHour : Infinity;

        if (!oreRecs.find((r) => r.oreTypeId === ore.typeId && r.mineralTypeId === mineralTypeId)) {
          oreRecs.push({
            oreTypeId: ore.typeId,
            oreName: ore.name,
            mineralTypeId,
            mineralName: MINERAL_NAMES[mineralTypeId] ?? String(mineralTypeId),
            mineralPerHour,
            unitsPerHour: estimateUnitsPerHour(ore),
            hoursNeeded: Math.round(hoursNeeded * 10) / 10,
          });
        }
      }
    }

    if (coveredMinerals.size > 0 && jumps > 0) {
      results.push({
        systemId,
        systemName: sysInfo.name,
        secStatus: Math.round(sysInfo.security_status * 10) / 10,
        jumps,
        coveredMinerals: Array.from(coveredMinerals),
        ores: oreRecs.sort((a, b) => b.mineralPerHour - a.mineralPerHour),
      });
    }

    if (jumps < maxJumps && (sysInfo.stargates ?? []).length > 0) {
      const destPromises = (sysInfo.stargates ?? []).map((gid) => fetchStargateDestination(gid));
      const dests = await Promise.all(destPromises);
      for (const dest of dests) {
        if (dest !== null && !visited.has(dest)) {
          visited.set(dest, jumps + 1);
          queue.push({ systemId: dest, jumps: jumps + 1 });
        }
      }
    }
  }

  const totalMinerals = minerals.length;

  // Composite score: coverage fraction (primary), total yield/hr for needed minerals (secondary),
  // security status preference (safer = higher score, tertiary), inverse jumps (quaternary).
  function systemScore(sys: SystemRecommendation): number {
    const coverageFraction = sys.coveredMinerals.length / totalMinerals;
    const totalYieldPerHour = sys.ores.reduce((sum, o) => sum + o.mineralPerHour, 0);
    // Use log scale for yield so a 10x difference doesn't dwarf coverage
    const yieldScore = Math.log10(totalYieldPerHour + 1);
    // Higher sec = safer = preferred for casual miners; range ~0.5–1.0 for highsec, scaled 0-1
    const secScore = Math.max(0, Math.min(1, sys.secStatus));
    // Fewer jumps = better; 1 jump scores 1.0, 5 jumps scores 0.2
    const distanceScore = 1 / Math.max(1, sys.jumps);
    return coverageFraction * 40 + yieldScore * 5 + secScore * 3 + distanceScore * 2;
  }

  results.sort((a, b) => systemScore(b) - systemScore(a));

  logger.info({ fromSystemId, resultsCount: results.length }, "Mining recommendation complete");
  return results.slice(0, 15);
}
