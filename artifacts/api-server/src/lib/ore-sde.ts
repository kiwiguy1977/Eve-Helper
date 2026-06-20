export const MINERAL_NAMES: Record<number, string> = {
  34: "Tritanium",
  35: "Pyerite",
  36: "Mexallon",
  37: "Isogen",
  38: "Nocxium",
  39: "Zydrine",
  40: "Megacyte",
  11399: "Morphite",
};

export const MINERAL_IDS = Object.keys(MINERAL_NAMES).map(Number);

export type SecBand = "highsec" | "lowsec" | "nullsec";

export interface OreInfo {
  typeId: number;
  name: string;
  volumeM3: number;
  secBand: SecBand;
  yieldsPerHundred: Record<number, number>;
}

export const ORE_TABLE: OreInfo[] = [
  {
    typeId: 1230,
    name: "Veldspar",
    volumeM3: 0.1,
    secBand: "highsec",
    yieldsPerHundred: { 34: 415 },
  },
  {
    typeId: 1228,
    name: "Scordite",
    volumeM3: 0.15,
    secBand: "highsec",
    yieldsPerHundred: { 34: 267, 35: 133 },
  },
  {
    typeId: 1232,
    name: "Pyroxeres",
    volumeM3: 0.3,
    secBand: "highsec",
    yieldsPerHundred: { 34: 351, 35: 25, 36: 50, 38: 5 },
  },
  {
    typeId: 18,
    name: "Plagioclase",
    volumeM3: 0.35,
    secBand: "highsec",
    yieldsPerHundred: { 34: 107, 35: 213, 36: 107 },
  },
  {
    typeId: 1227,
    name: "Omber",
    volumeM3: 0.6,
    secBand: "highsec",
    yieldsPerHundred: { 34: 267, 35: 134, 37: 67 },
  },
  {
    typeId: 20,
    name: "Kernite",
    volumeM3: 1.2,
    secBand: "highsec",
    yieldsPerHundred: { 34: 134, 36: 267, 37: 134 },
  },
  {
    typeId: 1226,
    name: "Jaspet",
    volumeM3: 2.0,
    secBand: "lowsec",
    yieldsPerHundred: { 34: 259, 36: 518, 38: 259 },
  },
  {
    typeId: 1231,
    name: "Hemorphite",
    volumeM3: 3.0,
    secBand: "lowsec",
    yieldsPerHundred: { 34: 212, 37: 424, 38: 212, 39: 28 },
  },
  {
    typeId: 21,
    name: "Hedbergite",
    volumeM3: 3.0,
    secBand: "lowsec",
    yieldsPerHundred: { 35: 180, 37: 360, 38: 180, 39: 60, 40: 24 },
  },
  {
    typeId: 1229,
    name: "Gneiss",
    volumeM3: 5.0,
    secBand: "nullsec",
    yieldsPerHundred: { 34: 1278, 36: 1278, 37: 242, 39: 242 },
  },
  {
    typeId: 22,
    name: "Dark Ochre",
    volumeM3: 8.0,
    secBand: "nullsec",
    yieldsPerHundred: { 34: 25500, 37: 1700, 38: 700, 39: 320 },
  },
  {
    typeId: 1224,
    name: "Spodumain",
    volumeM3: 16.0,
    secBand: "nullsec",
    yieldsPerHundred: { 34: 56000, 35: 12050, 36: 2100, 37: 450 },
  },
  {
    typeId: 1225,
    name: "Crokite",
    volumeM3: 16.0,
    secBand: "nullsec",
    yieldsPerHundred: { 34: 21000, 38: 760, 39: 135 },
  },
  {
    typeId: 1223,
    name: "Bistot",
    volumeM3: 16.0,
    secBand: "nullsec",
    yieldsPerHundred: { 35: 1300, 39: 450, 40: 170 },
  },
  {
    typeId: 1222,
    name: "Arkonor",
    volumeM3: 16.0,
    secBand: "nullsec",
    yieldsPerHundred: { 34: 10000, 36: 1000, 40: 333 },
  },
  {
    typeId: 11396,
    name: "Mercoxit",
    volumeM3: 40.0,
    secBand: "nullsec",
    yieldsPerHundred: { 11399: 293 },
  },
];

export const ORE_BY_TYPE_ID = new Map<number, OreInfo>(ORE_TABLE.map((o) => [o.typeId, o]));

const SEC_BAND_ORES: Record<SecBand, OreInfo[]> = {
  highsec: ORE_TABLE.filter((o) => o.secBand === "highsec"),
  lowsec: ORE_TABLE.filter((o) => o.secBand === "highsec" || o.secBand === "lowsec"),
  nullsec: ORE_TABLE,
};

export function getAvailableOres(secStatus: number): OreInfo[] {
  if (secStatus >= 0.5) return SEC_BAND_ORES.highsec;
  if (secStatus >= 0.1) return SEC_BAND_ORES.lowsec;
  return SEC_BAND_ORES.nullsec;
}

export function getSecBand(secStatus: number): SecBand {
  if (secStatus >= 0.5) return "highsec";
  if (secStatus >= 0.1) return "lowsec";
  return "nullsec";
}

const RETRIEVER_M3_PER_HOUR = 14_400;

export function estimateUnitsPerHour(ore: OreInfo): number {
  return Math.floor(RETRIEVER_M3_PER_HOUR / ore.volumeM3);
}

export function estimateMineralsPerHour(ore: OreInfo): Record<number, number> {
  const unitsPerHour = estimateUnitsPerHour(ore);
  const result: Record<number, number> = {};
  for (const [midStr, per100] of Object.entries(ore.yieldsPerHundred)) {
    result[Number(midStr)] = Math.floor((unitsPerHour * per100) / 100);
  }
  return result;
}

export function bestOresForMineral(mineralTypeId: number, secStatus: number): OreInfo[] {
  const available = getAvailableOres(secStatus);
  return available
    .filter((o) => (o.yieldsPerHundred[mineralTypeId] ?? 0) > 0)
    .sort((a, b) => {
      const yieldA = Math.floor((estimateUnitsPerHour(a) * (a.yieldsPerHundred[mineralTypeId] ?? 0)) / 100);
      const yieldB = Math.floor((estimateUnitsPerHour(b) * (b.yieldsPerHundred[mineralTypeId] ?? 0)) / 100);
      return yieldB - yieldA;
    });
}
