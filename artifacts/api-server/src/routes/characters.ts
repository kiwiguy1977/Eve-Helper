import { Router } from "express";
import { db, eveCharactersTable } from "@workspace/db";
import { eq, inArray } from "drizzle-orm";
import {
  getCharacterPublicInfo,
  getCharacterPortrait,
  getWalletBalance,
  getSkills,
  getIndustryJobs,
  getMarketOrders,
  getPiColonies,
  getCharacterImplants,
  getImplantTypeInfo,
  getCharacterClones,
  getCharacterLoyaltyPoints,
  getCharacterStandings,
  getCharacterOnline,
  getWalletJournal,
  resolveNames,
} from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";
import { REQUIRED_SCOPES } from "../lib/scopes";

const router = Router();

function checkNeedsReauth(storedScopes: string): boolean {
  const granted = new Set(storedScopes.split(" ").map((s) => s.trim()).filter(Boolean));
  return REQUIRED_SCOPES.some((s) => !granted.has(s));
}

router.get("/characters", requireAuth, async (req, res) => {
  const characterIds = req.session.characterIds ?? [];
  if (characterIds.length === 0) return res.json([]);

  const chars = await db.query.eveCharactersTable.findMany({
    where: inArray(eveCharactersTable.characterId, characterIds),
  });

  const results = await Promise.all(
    chars.map(async (c) => {
      let portraitUrl = `https://images.evetech.net/characters/${c.characterId}/portrait?size=128`;
      try {
        const portrait = await getCharacterPortrait(c.characterId);
        portraitUrl = portrait.px128x128;
      } catch {}

      let securityStatus = 0;
      try {
        const info = await getCharacterPublicInfo(c.characterId);
        securityStatus = info.security_status ?? 0;
      } catch {}

      return {
        characterId: c.characterId,
        characterName: c.characterName,
        corporationId: c.corporationId,
        allianceId: c.allianceId ?? null,
        portraitUrl,
        securityStatus,
        needsReauth: checkNeedsReauth(c.scopes),
      };
    })
  );

  return res.json(results);
});

router.get("/characters/:characterId", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const char = await db.query.eveCharactersTable.findFirst({
    where: eq(eveCharactersTable.characterId, characterId),
  });

  if (!char) return res.status(404).json({ error: "Character not found" });

  let portraitUrl = `https://images.evetech.net/characters/${characterId}/portrait?size=128`;
  let securityStatus = 0;
  let walletBalance = 0;
  let activeIndustryJobs = 0;
  let activeMarketOrders = 0;
  let piColonies = 0;

  try {
    const [portrait, info, wallet, jobs, orders, pi] = await Promise.allSettled([
      getCharacterPortrait(characterId),
      getCharacterPublicInfo(characterId),
      getWalletBalance(characterId),
      getIndustryJobs(characterId),
      getMarketOrders(characterId),
      getPiColonies(characterId),
    ]);

    if (portrait.status === "fulfilled") portraitUrl = portrait.value.px128x128;
    if (info.status === "fulfilled") securityStatus = info.value.security_status ?? 0;
    if (wallet.status === "fulfilled") walletBalance = wallet.value;
    if (jobs.status === "fulfilled") activeIndustryJobs = jobs.value.filter((j) => j.status === "active").length;
    if (orders.status === "fulfilled") activeMarketOrders = orders.value.length;
    if (pi.status === "fulfilled") piColonies = pi.value.length;
  } catch {}

  return res.json({
    characterId: char.characterId,
    characterName: char.characterName,
    corporationId: char.corporationId,
    allianceId: char.allianceId ?? null,
    portraitUrl,
    securityStatus,
    walletBalance,
    activeIndustryJobs,
    activeMarketOrders,
    piColonies,
    needsReauth: checkNeedsReauth(char.scopes),
  });
});

router.delete("/characters/:characterId", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  await db.delete(eveCharactersTable).where(eq(eveCharactersTable.characterId, characterId));
  req.session.characterIds = sessionIds.filter((id) => id !== characterId);

  return res.json({ success: true, message: "Character removed" });
});

router.get("/characters/:characterId/skills", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const skills = await getSkills(characterId);
    const skillsAtLevel5 = skills.skills.filter((s) => s.trained_skill_level === 5).length;
    return res.json({ totalSp: skills.total_sp, unallocatedSp: skills.unallocated_sp ?? 0, skillsAtLevel5 });
  } catch {
    return res.json({ totalSp: 0, unallocatedSp: 0, skillsAtLevel5: 0 });
  }
});

router.get("/characters/:characterId/implants", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const typeIds = await getCharacterImplants(characterId);
    const implantInfos = await Promise.all(typeIds.map((id) => getImplantTypeInfo(id)));
    implantInfos.sort((a, b) => a.slot - b.slot);
    return res.json(implantInfos);
  } catch {
    return res.json([]);
  }
});

router.get("/characters/:characterId/clones", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const clones = await getCharacterClones(characterId);
    const allImplantIds = clones.jump_clones.flatMap((jc) => jc.implants);
    const implantNames = await resolveNames(allImplantIds);
    return res.json({
      homeLocationId: clones.home_location?.location_id ?? null,
      jumpClones: clones.jump_clones.map((jc) => ({
        jumpCloneId: jc.jump_clone_id,
        locationId: jc.location_id,
        name: jc.name ?? null,
        implants: jc.implants.map((tid) => ({
          typeId: tid,
          typeName: implantNames.get(tid) ?? `Type ${tid}`,
        })),
      })),
      lastCloneJumpDate: clones.last_clone_jump_date ?? null,
    });
  } catch {
    return res.json({ homeLocationId: null, jumpClones: [], lastCloneJumpDate: null });
  }
});

router.get("/characters/:characterId/loyalty", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const loyalty = await getCharacterLoyaltyPoints(characterId);
    const corpIds = loyalty.map((l) => l.corporation_id);
    const names = await resolveNames(corpIds);
    return res.json(
      loyalty
        .map((l) => ({
          corporationId: l.corporation_id,
          corporationName: names.get(l.corporation_id) ?? `Corp ${l.corporation_id}`,
          loyaltyPoints: l.loyalty_points,
        }))
        .sort((a, b) => b.loyaltyPoints - a.loyaltyPoints)
    );
  } catch {
    return res.json([]);
  }
});

router.get("/characters/:characterId/standings", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const standings = await getCharacterStandings(characterId);
    const entityIds = standings.map((s) => s.from_id);
    const names = await resolveNames(entityIds);
    return res.json(
      standings
        .map((s) => ({
          fromId: s.from_id,
          fromType: s.from_type,
          fromName: names.get(s.from_id) ?? `Entity ${s.from_id}`,
          standing: s.standing,
        }))
        .sort((a, b) => b.standing - a.standing)
    );
  } catch {
    return res.json([]);
  }
});

router.get("/characters/:characterId/online", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const online = await getCharacterOnline(characterId);
    return res.json({ online: online.online, lastLogin: online.last_login ?? null, lastLogout: online.last_logout ?? null, logins: online.logins ?? 0 });
  } catch {
    return res.json({ online: false, lastLogin: null, lastLogout: null, logins: 0 });
  }
});

router.get("/characters/:characterId/wallet/journal", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  try {
    const journal = await getWalletJournal(characterId);
    const partyIds = new Set<number>();
    for (const entry of journal) {
      if (entry.first_party_id) partyIds.add(entry.first_party_id);
      if (entry.second_party_id) partyIds.add(entry.second_party_id);
    }
    const partyNames = await resolveNames([...partyIds]);
    return res.json(
      journal.map((entry) => ({
        id: entry.id,
        date: entry.date,
        refType: entry.ref_type,
        amount: entry.amount ?? 0,
        balance: entry.balance ?? null,
        firstPartyId: entry.first_party_id ?? null,
        firstPartyName: entry.first_party_id ? (partyNames.get(entry.first_party_id) ?? null) : null,
        secondPartyId: entry.second_party_id ?? null,
        secondPartyName: entry.second_party_id ? (partyNames.get(entry.second_party_id) ?? null) : null,
        description: entry.description,
        reason: entry.reason ?? null,
        tax: entry.tax ?? null,
      }))
    );
  } catch {
    return res.json([]);
  }
});

export default router;
