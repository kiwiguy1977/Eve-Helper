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
} from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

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

  const skills = await getSkills(characterId);
  const skillsAtLevel5 = skills.skills.filter((s) => s.trained_skill_level === 5).length;

  return res.json({
    totalSp: skills.total_sp,
    unallocatedSp: skills.unallocated_sp ?? 0,
    skillsAtLevel5,
  });
});

export default router;
