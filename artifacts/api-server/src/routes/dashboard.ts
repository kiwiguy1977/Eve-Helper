import { Router } from "express";
import { db, eveCharactersTable } from "@workspace/db";
import { inArray } from "drizzle-orm";
import {
  getCharacterPortrait,
  getCharacterPublicInfo,
  getWalletBalance,
  getIndustryJobs,
  getMarketOrders,
  getPiColonies,
} from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

router.get("/dashboard/overview", requireAuth, async (req, res) => {
  const characterIds = req.session.characterIds ?? [];
  if (characterIds.length === 0) {
    return res.json({
      characters: [],
      totalWalletBalance: 0,
      totalActiveJobs: 0,
      totalActiveOrders: 0,
      totalColonies: 0,
    });
  }

  const chars = await db.query.eveCharactersTable.findMany({
    where: inArray(eveCharactersTable.characterId, characterIds),
  });

  let totalWalletBalance = 0;
  let totalActiveJobs = 0;
  let totalActiveOrders = 0;
  let totalColonies = 0;

  const characters = await Promise.all(
    chars.map(async (c) => {
      let portraitUrl = `https://images.evetech.net/characters/${c.characterId}/portrait?size=128`;
      let securityStatus = 0;

      const [portraitRes, infoRes, walletRes, jobsRes, ordersRes, piRes] = await Promise.allSettled([
        getCharacterPortrait(c.characterId),
        getCharacterPublicInfo(c.characterId),
        getWalletBalance(c.characterId),
        getIndustryJobs(c.characterId, false),
        getMarketOrders(c.characterId),
        getPiColonies(c.characterId),
      ]);

      if (portraitRes.status === "fulfilled") portraitUrl = portraitRes.value.px128x128;
      if (infoRes.status === "fulfilled") securityStatus = infoRes.value.security_status ?? 0;
      if (walletRes.status === "fulfilled") totalWalletBalance += walletRes.value;
      if (jobsRes.status === "fulfilled") {
        const active = jobsRes.value.filter((j) => j.status === "active").length;
        totalActiveJobs += active;
      }
      if (ordersRes.status === "fulfilled") totalActiveOrders += ordersRes.value.length;
      if (piRes.status === "fulfilled") totalColonies += piRes.value.length;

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

  return res.json({
    characters,
    totalWalletBalance,
    totalActiveJobs,
    totalActiveOrders,
    totalColonies,
  });
});

export default router;
