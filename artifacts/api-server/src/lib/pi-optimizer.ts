import { getPiSchematics, type PiSchematic } from "./sde";
import { getSystemInfo, getStargateDestinationSystem } from "./esi";

export interface PiRequiredProduct {
  typeId: number;
  typeName: string;
  quantity: number;
  tier: number;
  outputPerCycle: number;
  cyclesNeeded: number;
  coveragePercent: number;
  shared: boolean;
}

export interface PiPlanetAssignment {
  planetType: string;
  role: "extraction" | "processing" | "mixed";
  extractedResource: { typeId: number; typeName: string } | null;
  p1Product: { typeId: number; typeName: string } | null;
  extractorHeads: number;
  basicFactories: number;
  advancedFactories: number;
  highTechFactories: number;
  ccuLevel: number;
  outputTypeId: number;
  outputTypeName: string;
  outputPerCycle: number;
}

export interface PiCharacterPlan {
  characterId: number;
  characterName: string;
  planets: PiPlanetAssignment[];
}

export interface PiTransfer {
  fromCharacterId: number;
  fromCharacterName: string;
  toCharacterId: number;
  toCharacterName: string;
  typeId: number;
  typeName: string;
  quantityPerCycle: number;
}

export interface PiNearbySystem {
  systemId: number;
  systemName: string;
  planetTypes: string[];
  jumps: number;
}

export interface PiSystemCheck {
  homeSystemId: number | null;
  homeSystemName: string | null;
  availablePlanetTypes: string[];
  missingPlanetTypes: string[];
  nearbySystemSuggestions: PiNearbySystem[];
}

export interface PiPlan {
  generatedAt: string;
  cycleDuration: number;
  targetProducts: PiRequiredProduct[];
  characterPlans: PiCharacterPlan[];
  transfers: PiTransfer[];
  systemCheck: PiSystemCheck;
}

export interface PiOptimizerParams {
  piNodes: Array<{
    typeId: number;
    typeName: string;
    quantityNeeded: number;
    assignedCharacterId: number | null;
    piShared?: boolean;
  }>;
  characters: Array<{ characterId: number; characterName: string }>;
  cycleDuration: 1 | 3 | 5 | 7 | 14;
  homeSystemId: number | null;
}

const P0_PLANET_TYPES: Record<number, string[]> = {
  2267: ["oceanic", "temperate"],
  2268: ["temperate"],
  2306: ["barren", "gas"],
  2307: ["oceanic", "temperate"],
  2288: ["oceanic", "temperate"],
  2309: ["lava"],
  2308: ["barren", "lava"],
  2312: ["gas", "storm"],
  2310: ["barren", "temperate"],
  2311: ["gas", "ice"],
  2313: ["barren"],
  2314: ["lava", "plasma"],
  2315: ["ice", "oceanic"],
  2316: ["gas"],
  2317: ["plasma", "storm"],
};

const P0_NAMES: Record<number, string> = {
  2267: "Aqueous Liquids",
  2268: "Autotrophs",
  2306: "Base Metals",
  2307: "Carbon Compounds",
  2288: "Complex Organisms",
  2309: "Felsic Magma",
  2308: "Heavy Metals",
  2312: "Ionic Solutions",
  2310: "Microorganisms",
  2311: "Noble Gas",
  2313: "Noble Metals",
  2314: "Non-CS Crystals",
  2315: "Planktic Colonies",
  2316: "Reactive Gas",
  2317: "Suspended Plasma",
};

function isP0(typeId: number): boolean {
  return typeId in P0_PLANET_TYPES;
}

function computeTier(
  typeId: number,
  byOutput: Map<number, PiSchematic>,
  cache: Map<number, number>
): number {
  if (cache.has(typeId)) return cache.get(typeId)!;
  if (isP0(typeId)) { cache.set(typeId, 0); return 0; }
  const schematic = byOutput.get(typeId);
  if (!schematic) { cache.set(typeId, -1); return -1; }
  const maxInput = Math.max(...schematic.inputs.map((inp) => computeTier(inp.typeId, byOutput, cache)));
  const tier = maxInput + 1;
  cache.set(typeId, tier);
  return tier;
}

function factoryOutputPerSchedulingCycle(
  schematic: PiSchematic,
  cycleDuration: number
): number {
  const secondsPerDay = 86400;
  const runsPerDay = secondsPerDay / schematic.cycleTime;
  return Math.floor(runsPerDay * cycleDuration * schematic.output.quantity);
}

function extractorYieldPerHead(cycleDuration: number): number {
  const table: Record<number, number> = {
    1: 4500,
    3: 11000,
    5: 16000,
    7: 20000,
    14: 30000,
  };
  return table[cycleDuration] ?? 4500;
}

function computeCcuLevel(totalPins: number): number {
  return Math.min(5, Math.max(1, Math.ceil(totalPins / 5)));
}

interface StageNode {
  typeId: number;
  typeName: string;
  tier: number;
  qtyNeeded: number;
  schematic: PiSchematic | null;
  inputP0: Array<{ typeId: number; typeName: string; qtyNeeded: number }>;
}

function expandChain(
  typeId: number,
  typeName: string,
  qtyNeeded: number,
  byOutput: Map<number, PiSchematic>,
  tierCache: Map<number, number>,
  stages: StageNode[]
): void {
  const tier = computeTier(typeId, byOutput, tierCache);
  if (tier <= 0) return;

  const schematic = byOutput.get(typeId)!;
  const runsNeeded = Math.ceil(qtyNeeded / schematic.output.quantity);

  const inputP0: Array<{ typeId: number; typeName: string; qtyNeeded: number }> = [];

  for (const inp of schematic.inputs) {
    const inpTier = computeTier(inp.typeId, byOutput, tierCache);
    if (inpTier === 0) {
      inputP0.push({
        typeId: inp.typeId,
        typeName: P0_NAMES[inp.typeId] ?? `P0#${inp.typeId}`,
        qtyNeeded: inp.quantity * runsNeeded,
      });
    } else {
      const inpSchematic = byOutput.get(inp.typeId);
      const inpQty = inp.quantity * runsNeeded;
      expandChain(
        inp.typeId,
        inpSchematic
          ? `P${inpTier}:${inp.typeId}`
          : `Type ${inp.typeId}`,
        inpQty,
        byOutput,
        tierCache,
        stages
      );
    }
  }

  stages.push({ typeId, typeName, tier, qtyNeeded, schematic, inputP0 });
}

export async function optimizePiPlan(
  params: PiOptimizerParams,
  typeNames: Map<number, string>
): Promise<PiPlan> {
  const { piNodes, characters, cycleDuration, homeSystemId } = params;

  const { byOutputTypeId } = await getPiSchematics();
  const tierCache = new Map<number, number>();

  const targetProducts: PiRequiredProduct[] = [];
  const characterPlans = new Map<number, PiCharacterPlan>();
  const transfers: PiTransfer[] = [];

  for (const char of characters) {
    characterPlans.set(char.characterId, {
      characterId: char.characterId,
      characterName: char.characterName,
      planets: [],
    });
  }

  // Planet factory caps — realistic CCU4/CCU5 configurations.
  // Caps prevent demand-sizing (factories = ceil(qtyNeeded/perCycle)) which
  // inflates planet factory counts to always report 100 % coverage in 1 cycle.
  // With caps, outputPerCycle is bounded and cyclesNeeded can genuinely be > 1.
  const MAX_BASIC_FACTORIES = 6;
  const MAX_ADVANCED_FACTORIES = 9;
  const MAX_HIGH_TECH_FACTORIES = 6;

  // Two independent character round-robins for multi-character distribution:
  //   extractCharIdx — extraction (tier 1, mixed) planets
  //   processCharIdx — processing (tier 2/3/4) planets, offset by 1 when
  //                    multiple characters are available so extraction and
  //                    processing naturally land on different characters,
  //                    producing real inter-character transfer requirements.
  let extractCharIdx = 0;
  let processCharIdx = characters.length > 1 ? 1 : 0;

  function pickExtractChar(hintId: number | null): PiCharacterPlan | null {
    if (hintId !== null && characterPlans.has(hintId)) return characterPlans.get(hintId)!;
    if (characters.length === 0) return null;
    const charId = characters[extractCharIdx % characters.length].characterId;
    extractCharIdx++;
    return characterPlans.get(charId) ?? null;
  }

  function pickProcessChar(): PiCharacterPlan | null {
    if (characters.length === 0) return null;
    const charId = characters[processCharIdx % characters.length].characterId;
    processCharIdx++;
    return characterPlans.get(charId) ?? null;
  }

  function resolvedName(typeId: number, fallback: string): string {
    return typeNames.get(typeId) ?? fallback;
  }

  for (const node of piNodes) {
    const tier = computeTier(node.typeId, byOutputTypeId, tierCache);
    if (tier <= 0) continue;

    const schematic = byOutputTypeId.get(node.typeId);
    if (!schematic) continue;

    // Placeholder metrics from a single-factory estimate.
    // The post-pass back-fills these with real aggregated planet output.
    const singleFactoryOutput = factoryOutputPerSchedulingCycle(schematic, cycleDuration);
    targetProducts.push({
      typeId: node.typeId,
      typeName: resolvedName(node.typeId, node.typeName),
      quantity: node.quantityNeeded,
      tier,
      outputPerCycle: singleFactoryOutput,
      cyclesNeeded: Math.max(1, Math.ceil(node.quantityNeeded / singleFactoryOutput)),
      coveragePercent: Math.min(100, Math.round((singleFactoryOutput / node.quantityNeeded) * 100)),
      shared: node.piShared ?? false,
    });

    const stages: StageNode[] = [];
    expandChain(
      node.typeId,
      resolvedName(node.typeId, node.typeName),
      node.quantityNeeded,
      byOutputTypeId,
      tierCache,
      stages
    );

    for (const stage of stages) {
      if (stage.tier === 1) {
        // Extraction + basic factories (mixed planet).
        // Honour the user's BOM character assignment for extraction stages.
        const plan = pickExtractChar(node.assignedCharacterId);
        if (!plan) continue;
        for (const p0 of stage.inputP0) {
          const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
          // Cap at MAX_BASIC_FACTORIES so outputPerCycle reflects a real planet.
          const basicFactories = Math.max(1, Math.min(MAX_BASIC_FACTORIES, Math.ceil(stage.qtyNeeded / perCycle)));
          const yieldPerHead = extractorYieldPerHead(cycleDuration);
          const extractorHeads = Math.max(1, Math.ceil(p0.qtyNeeded / yieldPerHead));
          const totalPins = extractorHeads + basicFactories + 1;
          const planetTypes = P0_PLANET_TYPES[p0.typeId] ?? ["barren"];
          plan.planets.push({
            planetType: planetTypes[0],
            role: "mixed",
            extractedResource: { typeId: p0.typeId, typeName: p0.typeName },
            p1Product: {
              typeId: stage.typeId,
              typeName: resolvedName(stage.typeId, `P1:${stage.typeId}`),
            },
            extractorHeads,
            basicFactories,
            advancedFactories: 0,
            highTechFactories: 0,
            ccuLevel: computeCcuLevel(totalPins),
            outputTypeId: stage.typeId,
            outputTypeName: resolvedName(stage.typeId, `P1:${stage.typeId}`),
            outputPerCycle: perCycle * basicFactories,
          });
        }
      } else if (stage.tier === 2 || stage.tier === 3) {
        // P2/P3: Advanced Factories. Assigned to the processing round-robin
        // (offset from extraction) so different characters handle extraction
        // and processing, producing meaningful inter-character transfers.
        const plan = pickProcessChar();
        if (!plan) continue;
        const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
        const advancedFactories = Math.max(1, Math.min(MAX_ADVANCED_FACTORIES, Math.ceil(stage.qtyNeeded / perCycle)));
        const totalPins = advancedFactories + 1;
        plan.planets.push({
          planetType: "barren",
          role: "processing",
          extractedResource: null,
          p1Product: null,
          extractorHeads: 0,
          basicFactories: 0,
          advancedFactories,
          highTechFactories: 0,
          ccuLevel: computeCcuLevel(totalPins),
          outputTypeId: stage.typeId,
          outputTypeName: resolvedName(stage.typeId, `P${stage.tier}:${stage.typeId}`),
          outputPerCycle: perCycle * advancedFactories,
        });
      } else if (stage.tier === 4) {
        // P4: High-Tech Factories — only tier that uses the high-tech building.
        const plan = pickProcessChar();
        if (!plan) continue;
        const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
        const highTechFactories = Math.max(1, Math.min(MAX_HIGH_TECH_FACTORIES, Math.ceil(stage.qtyNeeded / perCycle)));
        const totalPins = highTechFactories + 1;
        plan.planets.push({
          planetType: "barren",
          role: "processing",
          extractedResource: null,
          p1Product: null,
          extractorHeads: 0,
          basicFactories: 0,
          advancedFactories: 0,
          highTechFactories,
          ccuLevel: computeCcuLevel(totalPins),
          outputTypeId: stage.typeId,
          outputTypeName: resolvedName(stage.typeId, `P4:${stage.typeId}`),
          outputPerCycle: perCycle * highTechFactories,
        });
      }
    }
  }

  // Post-pass: detect cross-character transfers.
  // Build a map from outputTypeId -> which character produces it.
  const planetOutputToChar = new Map<number, { charId: number; charName: string }>();
  for (const charPlan of characterPlans.values()) {
    for (const planet of charPlan.planets) {
      // Last writer wins — if multiple chars produce the same type, use the last one.
      // In practice each type should be produced by one character.
      planetOutputToChar.set(planet.outputTypeId, {
        charId: charPlan.characterId,
        charName: charPlan.characterName,
      });
    }
  }

  // For every P2/P3/P4 processing planet, check if its schematic inputs
  // are produced by a *different* character — if so, emit a transfer.
  const transferKeys = new Set<string>();
  for (const charPlan of characterPlans.values()) {
    for (const planet of charPlan.planets) {
      if (planet.advancedFactories === 0 && planet.highTechFactories === 0) continue;
      const schematic = byOutputTypeId.get(planet.outputTypeId);
      if (!schematic) continue;
      for (const inp of schematic.inputs) {
        const producer = planetOutputToChar.get(inp.typeId);
        if (!producer || producer.charId === charPlan.characterId) continue;
        const key = `${producer.charId}→${charPlan.characterId}:${inp.typeId}`;
        if (transferKeys.has(key)) continue;
        transferKeys.add(key);
        const runsPerCycle = Math.ceil(planet.outputPerCycle / schematic.output.quantity);
        transfers.push({
          fromCharacterId: producer.charId,
          fromCharacterName: producer.charName,
          toCharacterId: charPlan.characterId,
          toCharacterName: charPlan.characterName,
          typeId: inp.typeId,
          typeName: resolvedName(inp.typeId, `Type:${inp.typeId}`),
          quantityPerCycle: inp.quantity * runsPerCycle,
        });
      }
    }
  }

  // Post-pass: update targetProducts metrics from actual planet allocations.
  // Initial values used a single-factory estimate; here we aggregate total
  // planned output across all assigned planets so the UI shows real coverage.
  const actualOutputByTypeId = new Map<number, number>();
  for (const cp of characterPlans.values()) {
    for (const planet of cp.planets) {
      actualOutputByTypeId.set(
        planet.outputTypeId,
        (actualOutputByTypeId.get(planet.outputTypeId) ?? 0) + planet.outputPerCycle
      );
    }
  }
  for (const tp of targetProducts) {
    const totalOutput = actualOutputByTypeId.get(tp.typeId) ?? 0;
    if (totalOutput > 0) {
      tp.outputPerCycle = totalOutput;
      tp.cyclesNeeded = Math.max(1, Math.ceil(tp.quantity / totalOutput));
      tp.coveragePercent = Math.min(100, Math.round((totalOutput / tp.quantity) * 100));
    }
  }

  const neededPlanetTypes = new Set<string>();
  for (const charPlan of characterPlans.values()) {
    for (const planet of charPlan.planets) {
      neededPlanetTypes.add(planet.planetType);
    }
  }

  const systemCheck = await buildSystemCheck(
    homeSystemId,
    [...neededPlanetTypes]
  );

  return {
    generatedAt: new Date().toISOString(),
    cycleDuration,
    targetProducts,
    characterPlans: [...characterPlans.values()],
    transfers,
    systemCheck,
  };
}

/**
 * BFS up to depth 3 from homeSystemId.
 *
 * All systems reachable within 3 jumps are explored exhaustively — no cap on
 * frontier size.  distMap guarantees that each system is visited at most once
 * and always at its shortest jump distance.  Only the final returned
 * suggestions list is capped (at 10 results, sorted by jumps then systemId).
 *
 * Stargates per system are bounded to avoid excessive ESI calls on
 * highly-connected systems (hub systems can have 10+ stargates).
 */
const STARGATES_PER_SYSTEM = 12;

async function buildSystemCheck(
  homeSystemId: number | null,
  neededTypes: string[]
): Promise<PiSystemCheck> {
  if (!homeSystemId) {
    return {
      homeSystemId: null,
      homeSystemName: null,
      availablePlanetTypes: [],
      missingPlanetTypes: neededTypes,
      nearbySystemSuggestions: [],
    };
  }

  try {
    const homeInfo = await getSystemInfo(homeSystemId);
    const available = [...new Set(homeInfo.planets.map((p) => p.planetType))];
    const missing = neededTypes.filter((t) => !available.includes(t));

    const suggestions: PiNearbySystem[] = [];

    if (missing.length > 0) {
      // BFS to depth 3.  distMap records the shortest jump distance to each
      // visited system, guaranteeing we never revisit a node and that any
      // distance we record is the minimum possible.
      const distMap = new Map<number, number>([[homeSystemId, 0]]);
      const infoCache = new Map<number, Awaited<ReturnType<typeof getSystemInfo>>>();
      infoCache.set(homeSystemId, homeInfo);

      // frontier: system IDs whose stargates we'll expand next.
      let frontier: number[] = [homeSystemId];

      for (let depth = 1; depth <= 3; depth++) {
        if (frontier.length === 0) break;

        // Resolve stargates of every system in the current frontier.
        const stargateJobs: Promise<number>[] = [];
        for (const sysId of frontier) {
          const info = infoCache.get(sysId);
          if (!info) continue;
          for (const sgId of info.stargateIds.slice(0, STARGATES_PER_SYSTEM)) {
            stargateJobs.push(getStargateDestinationSystem(sgId));
          }
        }

        const stargateResults = await Promise.allSettled(stargateJobs);

        // Collect new (unseen) neighbour system IDs, deduplicated.
        // No per-level cap — exploration is exhaustive.  distMap ensures
        // each system is visited exactly once at its shortest distance.
        const newNeighbors = new Set<number>();
        for (const r of stargateResults) {
          if (r.status === "fulfilled" && !distMap.has(r.value)) {
            newNeighbors.add(r.value);
          }
        }

        const newNeighborList = [...newNeighbors];

        // Record distances before any async work so duplicates across
        // concurrent paths all land at the same depth.
        for (const sysId of newNeighborList) {
          distMap.set(sysId, depth);
        }

        // Fetch system info for the new neighbours in parallel.
        const infoResults = await Promise.allSettled(
          newNeighborList.map(async (sysId) => ({
            sysId,
            info: await getSystemInfo(sysId),
          }))
        );

        const nextFrontier: number[] = [];
        for (const r of infoResults) {
          if (r.status !== "fulfilled") continue;
          const { sysId, info } = r.value;
          infoCache.set(sysId, info);
          nextFrontier.push(sysId);

          const planetTypes = [...new Set(info.planets.map((p) => p.planetType))];
          if (missing.some((t) => planetTypes.includes(t))) {
            suggestions.push({
              systemId: sysId,
              systemName: info.name,
              planetTypes,
              jumps: depth,
            });
          }
        }

        frontier = nextFrontier;
      }

      // Sort by jump distance ascending, then systemId for determinism.
      // Cap the result list at 10 suggestions.
      suggestions.sort((a, b) => a.jumps - b.jumps || a.systemId - b.systemId);
      suggestions.splice(10);
    }

    return {
      homeSystemId,
      homeSystemName: homeInfo.name,
      availablePlanetTypes: available,
      missingPlanetTypes: missing,
      nearbySystemSuggestions: suggestions,
    };
  } catch {
    return {
      homeSystemId,
      homeSystemName: null,
      availablePlanetTypes: [],
      missingPlanetTypes: neededTypes,
      nearbySystemSuggestions: [],
    };
  }
}
