import { db, eveCharactersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { logger } from "./logger";

const ESI_BASE = "https://esi.evetech.net/latest";
const EVE_TOKEN_URL = "https://login.eveonline.com/v2/oauth/token";

const ESI_CLIENT_ID = process.env["EVE_CLIENT_ID"];
const ESI_CLIENT_SECRET = process.env["EVE_CLIENT_SECRET"];

const nameCache = new Map<number, string>();

export async function getValidAccessToken(characterId: number): Promise<string> {
  const char = await db.query.eveCharactersTable.findFirst({
    where: eq(eveCharactersTable.characterId, characterId),
  });

  if (!char) throw new Error(`Character ${characterId} not found`);

  const now = new Date();
  const expiryBuffer = new Date(char.tokenExpiry.getTime() - 60_000);

  if (now < expiryBuffer) {
    return char.accessToken;
  }

  logger.info({ characterId }, "Refreshing EVE token");
  const credentials = Buffer.from(`${ESI_CLIENT_ID}:${ESI_CLIENT_SECRET}`).toString("base64");

  const res = await fetch(EVE_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: char.refreshToken,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Token refresh failed: ${res.status} ${text}`);
  }

  const tokens = (await res.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
  };

  const newExpiry = new Date(Date.now() + tokens.expires_in * 1000);

  await db
    .update(eveCharactersTable)
    .set({
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      tokenExpiry: newExpiry,
    })
    .where(eq(eveCharactersTable.characterId, characterId));

  return tokens.access_token;
}

async function esiGet<T>(path: string, token?: string): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "EVE-Companion/1.0",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${ESI_BASE}${path}`, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ESI error ${res.status} for ${path}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export async function resolveNames(ids: number[]): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  const missing: number[] = [];

  for (const id of ids) {
    if (nameCache.has(id)) {
      result.set(id, nameCache.get(id)!);
    } else {
      missing.push(id);
    }
  }

  if (missing.length === 0) return result;

  try {
    const res = await fetch(`${ESI_BASE}/universe/names/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(missing),
    });

    if (res.ok) {
      const names = (await res.json()) as { id: number; name: string }[];
      for (const entry of names) {
        result.set(entry.id, entry.name);
        nameCache.set(entry.id, entry.name);
      }
    }
  } catch (e) {
    logger.warn({ err: e }, "Failed to resolve ESI names");
  }

  return result;
}

export async function getCharacterPublicInfo(characterId: number) {
  return esiGet<{
    name: string;
    corporation_id: number;
    alliance_id?: number;
    security_status?: number;
  }>(`/characters/${characterId}/`);
}

export async function getCharacterPortrait(characterId: number) {
  return esiGet<{ px128x128: string; px256x256: string; px512x512: string; px64x64: string }>(
    `/characters/${characterId}/portrait/`
  );
}

export async function getWalletBalance(characterId: number): Promise<number> {
  const token = await getValidAccessToken(characterId);
  return esiGet<number>(`/characters/${characterId}/wallet/`, token);
}

export async function getWalletTransactions(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<
    {
      transaction_id: number;
      date: string;
      quantity: number;
      type_id: number;
      unit_price: number;
      is_buy: boolean;
      location_id: number;
    }[]
  >(`/characters/${characterId}/wallet/transactions/`, token);
}

export async function getMarketOrders(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<
    {
      order_id: number;
      type_id: number;
      price: number;
      volume_remain: number;
      volume_total: number;
      is_buy_order: boolean;
      location_id: number;
      issued: string;
      duration: number;
      state: string;
      escrow?: number;
    }[]
  >(`/characters/${characterId}/orders/`, token);
}

export async function getOrderHistory(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<
    {
      order_id: number;
      type_id: number;
      price: number;
      volume_remain: number;
      volume_total: number;
      is_buy_order: boolean;
      location_id: number;
      issued: string;
      duration: number;
      state: string;
      escrow?: number;
    }[]
  >(`/characters/${characterId}/orders/history/`, token);
}

export async function getPiColonies(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<
    {
      planet_id: number;
      planet_type: string;
      solar_system_id: number;
      upgrade_level: number;
      num_pins: number;
      last_update: string;
    }[]
  >(`/characters/${characterId}/planets/`, token);
}

export async function getColonyLayout(characterId: number, planetId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<{
    pins: {
      pin_id: number;
      type_id: number;
      latitude: number;
      longitude: number;
      schematic_id?: number;
      extractor_details?: {
        product_type_id?: number;
        cycle_time?: number;
        head_radius?: number;
        expiry_time?: string;
      };
      factory_details?: { schematic_id: number };
    }[];
    links: { source_pin_id: number; destination_pin_id: number; link_level: number }[];
    routes: { route_id: number; source_pin_id: number; destination_pin_id: number; content_type_id: number; quantity: number; waypoints: number[] }[];
  }>(`/characters/${characterId}/planets/${planetId}/`, token);
}

export async function getIndustryJobs(characterId: number, includeCompleted = false) {
  const token = await getValidAccessToken(characterId);
  return esiGet<
    {
      job_id: number;
      activity_id: number;
      blueprint_type_id: number;
      product_type_id?: number;
      runs: number;
      status: string;
      start_date: string;
      end_date: string;
      facility_id: number;
      output_location_id: number;
      completed_runs?: number;
      probability?: number;
    }[]
  >(`/characters/${characterId}/industry/jobs/?include_completed=${includeCompleted}`, token);
}

export async function getSkills(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<{
    total_sp: number;
    unallocated_sp?: number;
    skills: { skill_id: number; trained_skill_level: number; active_skill_level: number; skillpoints_in_skill: number }[];
  }>(`/characters/${characterId}/skills/`, token);
}

export const ACTIVITY_NAMES: Record<number, string> = {
  1: "Manufacturing",
  3: "TE Research",
  4: "ME Research",
  5: "Copying",
  7: "Reverse Engineering",
  8: "Invention",
  11: "Reactions",
};

async function esiGetAllPages<T>(path: string, token: string): Promise<T[]> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "EVE-Companion/1.0",
    Authorization: `Bearer ${token}`,
  };

  const firstRes = await fetch(`${ESI_BASE}${path}`, { headers });
  if (!firstRes.ok) {
    const text = await firstRes.text();
    throw new Error(`ESI error ${firstRes.status} for ${path}: ${text}`);
  }

  const totalPages = parseInt(firstRes.headers.get("X-Pages") ?? "1", 10);
  const firstData = (await firstRes.json()) as T[];

  if (totalPages <= 1) return firstData;

  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) =>
      fetch(`${ESI_BASE}${path}?page=${i + 2}`, { headers }).then(
        (r) => r.json() as Promise<T[]>
      )
    )
  );

  return [...firstData, ...rest.flat()];
}

export async function getCharacterAssets(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGetAllPages<{
    item_id: number;
    type_id: number;
    location_id: number;
    location_flag: string;
    location_type: string;
    quantity: number;
    is_singleton: boolean;
  }>(`/characters/${characterId}/assets/`, token);
}

export async function getStructureName(
  characterId: number,
  structureId: number
): Promise<string | null> {
  try {
    const token = await getValidAccessToken(characterId);
    const info = await esiGet<{ name: string }>(
      `/universe/structures/${structureId}/`,
      token
    );
    return info.name;
  } catch {
    return null;
  }
}

export async function getTypeInfo(typeId: number) {
  try {
    const info = await esiGet<{ name: string; group_id: number }>(`/universe/types/${typeId}/`);
    nameCache.set(typeId, info.name);
    return info;
  } catch {
    return { name: `Type ${typeId}`, group_id: 0 };
  }
}

export async function getCharacterImplants(characterId: number): Promise<number[]> {
  const token = await getValidAccessToken(characterId);
  return esiGet<number[]>(`/characters/${characterId}/implants/`, token);
}

const CHAR_ATTRIBUTE_BONUS_NAMES: Record<number, string> = {
  175: "Perception",
  176: "Memory",
  177: "Willpower",
  164: "Intelligence",
  165: "Charisma",
};

export async function getImplantTypeInfo(typeId: number): Promise<{
  typeId: number;
  typeName: string;
  slot: number;
  bonus: string;
}> {
  try {
    const info = await esiGet<{
      name: string;
      dogma_attributes?: { attribute_id: number; value: number }[];
      traits?: {
        types?: Record<string, Array<{ bonus: number; bonus_text: string }>>;
        skills?: Array<{ bonus: number; bonus_text: string }>;
        misc?: Array<{ bonus: number; bonus_text: string }>;
      };
    }>(`/universe/types/${typeId}/`);

    const attrs = info.dogma_attributes ?? [];
    const slotAttr = attrs.find((a) => a.attribute_id === 331);
    const slot = slotAttr ? Math.round(slotAttr.value) : 0;

    nameCache.set(typeId, info.name);

    let bonus = "";

    // Try known character attribute bonus IDs first (slots 1–5)
    for (const [attrId, attrName] of Object.entries(CHAR_ATTRIBUTE_BONUS_NAMES)) {
      const attr = attrs.find((a) => a.attribute_id === parseInt(attrId));
      if (attr && attr.value > 0) {
        bonus = `+${attr.value} ${attrName}`;
        break;
      }
    }

    // Fall back to traits text for hardwired implants (slots 6–10)
    if (!bonus && info.traits) {
      const allTraits = [
        ...Object.values(info.traits.types ?? {}).flat(),
        ...(info.traits.skills ?? []),
        ...(info.traits.misc ?? []),
      ];
      const traitText = allTraits
        .map((t) => t.bonus_text.replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
        .filter(Boolean)[0];
      if (traitText) bonus = traitText;
    }

    return { typeId, typeName: info.name, slot, bonus };
  } catch {
    return { typeId, typeName: `Type ${typeId}`, slot: 0, bonus: "" };
  }
}

export async function getCharacterClones(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<{
    home_location?: { location_id: number; location_type: string };
    jump_clones: Array<{
      jump_clone_id: number;
      location_id: number;
      location_type: string;
      name?: string;
      implants: number[];
    }>;
    last_clone_jump_date?: string;
    last_station_change_date?: string;
  }>(`/characters/${characterId}/clones/`, token);
}

export async function getCharacterLoyaltyPoints(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<Array<{ corporation_id: number; loyalty_points: number }>>(
    `/characters/${characterId}/loyalty/`,
    token
  );
}

export async function getCharacterStandings(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<Array<{ from_id: number; from_type: string; standing: number }>>(
    `/characters/${characterId}/standings/`,
    token
  );
}

export async function getCharacterOnline(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGet<{
    online: boolean;
    last_login?: string;
    last_logout?: string;
    logins?: number;
  }>(`/characters/${characterId}/online/`, token);
}

// Module-level caches so planet lookups are only done once per process.
// planetId → PI type string ("temperate", "ice", …)
const _planetTypeCache = new Map<number, string>();
// ESI typeId → PI type string (populated lazily; at most 8-9 unique type IDs)
const _typeIdPiNameCache = new Map<number, string>();

/**
 * Resolves the PI planet-type string for a given planet ID.
 *
 * ESI /universe/systems/{id}/ does NOT return planet_type — only planet_id.
 * We must fetch /universe/planets/{planetId}/ to obtain type_id, then map
 * that typeId to a canonical PI type string via the type's display name.
 * Both lookups are aggressively cached to minimise repeat ESI round-trips.
 */
async function _resolvePlanetPiType(planetId: number): Promise<string> {
  if (_planetTypeCache.has(planetId)) return _planetTypeCache.get(planetId)!;
  try {
    const planet = await esiGet<{ type_id: number }>(`/universe/planets/${planetId}/`);
    const typeId = planet.type_id;
    let piType: string;
    if (_typeIdPiNameCache.has(typeId)) {
      piType = _typeIdPiNameCache.get(typeId)!;
    } else {
      // Fetch once per unique typeId — at most 8 calls total (one per PI planet type).
      const typeData = await esiGet<{ name: string }>(`/universe/types/${typeId}/`);
      // "Temperate Planet" → "temperate", "Ice Planet" → "ice", etc.
      piType = typeData.name.toLowerCase().replace(/ planet$/, "").trim();
      _typeIdPiNameCache.set(typeId, piType);
    }
    _planetTypeCache.set(planetId, piType);
    return piType;
  } catch {
    return "unknown";
  }
}

export async function getSystemInfo(systemId: number): Promise<{
  name: string;
  planets: Array<{ planetId: number; planetType: string }>;
  stargateIds: number[];
}> {
  const info = await esiGet<{
    name: string;
    planets?: Array<{ planet_id: number }>;
    stargates?: number[];
  }>(`/universe/systems/${systemId}/`);

  const planetIds = (info.planets ?? []).map((p) => p.planet_id);
  const typeResults = await Promise.allSettled(
    planetIds.map((pid) => _resolvePlanetPiType(pid))
  );

  return {
    name: info.name,
    planets: planetIds.map((planetId, i) => ({
      planetId,
      planetType:
        typeResults[i].status === "fulfilled" ? typeResults[i].value : "unknown",
    })),
    stargateIds: info.stargates ?? [],
  };
}

export async function getStargateDestinationSystem(stargateId: number): Promise<number> {
  const info = await esiGet<{ destination: { system_id: number } }>(
    `/universe/stargates/${stargateId}/`
  );
  return info.destination.system_id;
}

export async function getWalletJournal(characterId: number) {
  const token = await getValidAccessToken(characterId);
  return esiGetAllPages<{
    id: number;
    date: string;
    ref_type: string;
    amount?: number;
    balance?: number;
    first_party_id?: number;
    second_party_id?: number;
    description: string;
    reason?: string;
    tax?: number;
    tax_receiver_id?: number;
  }>(`/characters/${characterId}/wallet/journal/`, token);
}
