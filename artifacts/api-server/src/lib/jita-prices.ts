import { logger } from "./logger";

const FUZZWORK_BASE = "https://market.fuzzwork.us/aggregates/";
const JITA_STATION_ID = 60003760;
const CACHE_TTL_MS = 15 * 60 * 1000;

interface FuzzworkEntry {
  buy: { max: string; min: string; weightedAverage: string; percentile: string };
  sell: { max: string; min: string; weightedAverage: string; percentile: string };
}

export interface JitaPrice {
  buyMax: number;
  sellMin: number;
}

const _priceCache = new Map<number, JitaPrice & { fetchedAt: number }>();

async function fetchBatch(typeIds: number[]): Promise<void> {
  if (!typeIds.length) return;
  try {
    const url = `${FUZZWORK_BASE}?station=${JITA_STATION_ID}&types=${typeIds.join(",")}`;
    const res = await fetch(url, { headers: { "User-Agent": "EVE-Companion/1.0" } });
    if (!res.ok) {
      logger.warn({ status: res.status }, "Fuzzwork price fetch failed");
      return;
    }
    const data = (await res.json()) as Record<string, FuzzworkEntry>;
    const now = Date.now();
    for (const [typeIdStr, entry] of Object.entries(data)) {
      const buyMax = parseFloat(entry.buy.max);
      const sellMin = parseFloat(entry.sell.min);
      _priceCache.set(Number(typeIdStr), { buyMax, sellMin, fetchedAt: now });
    }
    logger.info({ count: Object.keys(data).length }, "Fuzzwork prices fetched");
  } catch (err) {
    logger.warn({ err }, "Fuzzwork price fetch error");
  }
}

export async function getJitaPrices(typeIds: number[]): Promise<Map<number, JitaPrice>> {
  if (!typeIds.length) return new Map();

  const now = Date.now();
  const stale = typeIds.filter((id) => {
    const cached = _priceCache.get(id);
    return !cached || now - cached.fetchedAt >= CACHE_TTL_MS;
  });

  if (stale.length > 0) {
    await fetchBatch(stale);
  }

  const result = new Map<number, JitaPrice>();
  for (const id of typeIds) {
    const cached = _priceCache.get(id);
    if (cached) {
      result.set(id, { buyMax: cached.buyMax, sellMin: cached.sellMin });
    }
  }
  return result;
}
