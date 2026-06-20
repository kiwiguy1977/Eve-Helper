import { getPiSchematics, type PiSchematic } from "./sde";
import { getSystemInfo, getStargateDestinationSystem } from "./esi";

export interface PiRequiredProduct {
  typeId: number;
  typeName: string;
  quantity: number;
  tier: number;
  outputPerCycle: number;
  cyclesNeeded: number;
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

export interface PiSystemCheck {
  homeSystemId: number | null;
  homeSystemName: string | null;
  availablePlanetTypes: string[];
  missingPlanetTypes: string[];
  nearbySystemSuggestions: Array<{
    systemId: number;
    systemName: string;
    planetTypes: string[];
  }>;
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

  let charRoundRobin = 0;

  function assignCharacter(assignedId: number | null): number {
    if (assignedId !== null && characterPlans.has(assignedId)) return assignedId;
    if (characters.length === 0) return 0;
    const id = characters[charRoundRobin % characters.length].characterId;
    charRoundRobin++;
    return id;
  }

  function resolvedName(typeId: number, fallback: string): string {
    return typeNames.get(typeId) ?? fallback;
  }

  for (const node of piNodes) {
    const tier = computeTier(node.typeId, byOutputTypeId, tierCache);
    if (tier <= 0) continue;

    const schematic = byOutputTypeId.get(node.typeId);
    if (!schematic) continue;

    const outputPerCycle = factoryOutputPerSchedulingCycle(schematic, cycleDuration);
    const cyclesNeeded = Math.max(1, Math.ceil(node.quantityNeeded / outputPerCycle));

    targetProducts.push({
      typeId: node.typeId,
      typeName: resolvedName(node.typeId, node.typeName),
      quantity: node.quantityNeeded,
      tier,
      outputPerCycle,
      cyclesNeeded,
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

    const charId = assignCharacter(node.assignedCharacterId);
    const plan = characterPlans.get(charId);
    if (!plan) continue;

    for (const stage of stages) {
      if (stage.tier === 1) {
        for (const p0 of stage.inputP0) {
          const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
          const basicFactoriesNeeded = Math.max(1, Math.ceil(stage.qtyNeeded / perCycle));
          const yieldPerHead = extractorYieldPerHead(cycleDuration);
          const p0PerCycleNeeded = p0.qtyNeeded;
          const extractorHeads = Math.max(1, Math.ceil(p0PerCycleNeeded / yieldPerHead));
          const totalPins = extractorHeads + basicFactoriesNeeded + 1;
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
            basicFactories: basicFactoriesNeeded,
            advancedFactories: 0,
            highTechFactories: 0,
            ccuLevel: computeCcuLevel(totalPins),
            outputTypeId: stage.typeId,
            outputTypeName: resolvedName(stage.typeId, `P1:${stage.typeId}`),
            outputPerCycle: Math.min(
              stage.qtyNeeded,
              perCycle * basicFactoriesNeeded
            ),
          });
        }
      } else if (stage.tier === 2) {
        const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
        const advancedFactories = Math.max(1, Math.ceil(stage.qtyNeeded / perCycle));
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
          outputTypeName: resolvedName(stage.typeId, `P2:${stage.typeId}`),
          outputPerCycle: Math.min(stage.qtyNeeded, perCycle * advancedFactories),
        });

        for (const p1Input of stage.schematic!.inputs) {
          const p1CharId = node.assignedCharacterId ?? charId;
          const p1Plan = characterPlans.get(charId);
          const existingP1Planet = p1Plan?.planets.find(
            (pl) => pl.outputTypeId === p1Input.typeId
          );
          if (!existingP1Planet && p1CharId !== charId) {
            const fromPlan = characters.find((c) => c.characterId === p1CharId);
            if (fromPlan) {
              transfers.push({
                fromCharacterId: p1CharId,
                fromCharacterName: fromPlan.characterName,
                toCharacterId: charId,
                toCharacterName: plan.characterName,
                typeId: p1Input.typeId,
                typeName: resolvedName(p1Input.typeId, `P1:${p1Input.typeId}`),
                quantityPerCycle: stage.qtyNeeded,
              });
            }
          }
        }
      } else if (stage.tier === 3 || stage.tier === 4) {
        const perCycle = factoryOutputPerSchedulingCycle(stage.schematic!, cycleDuration);
        const highTechFactories = Math.max(1, Math.ceil(stage.qtyNeeded / perCycle));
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
          outputTypeName: resolvedName(
            stage.typeId,
            `P${stage.tier}:${stage.typeId}`
          ),
          outputPerCycle: Math.min(stage.qtyNeeded, perCycle * highTechFactories),
        });
      }
    }
  }

  const neededPlanetTypes = new Set<string>();
  for (const plan of characterPlans.values()) {
    for (const planet of plan.planets) {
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

    const suggestions: Array<{ systemId: number; systemName: string; planetTypes: string[] }> = [];

    if (missing.length > 0 && homeInfo.stargateIds.length > 0) {
      const neighborSystemIds = await Promise.allSettled(
        homeInfo.stargateIds.slice(0, 10).map((sgId) =>
          getStargateDestinationSystem(sgId)
        )
      );

      const uniqueNeighbors = new Set<number>();
      for (const result of neighborSystemIds) {
        if (result.status === "fulfilled") uniqueNeighbors.add(result.value);
      }

      const neighborInfos = await Promise.allSettled(
        [...uniqueNeighbors].map((sysId) => getSystemInfo(sysId))
      );

      for (const result of neighborInfos) {
        if (result.status !== "fulfilled") continue;
        const info = result.value;
        const neighborTypes = [...new Set(info.planets.map((p) => p.planetType))];
        const hasMissing = missing.some((t) => neighborTypes.includes(t));
        if (hasMissing) {
          suggestions.push({
            systemId: 0,
            systemName: info.name,
            planetTypes: neighborTypes,
          });
        }
      }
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
