import { Router } from "express";
import { db, eveCharactersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { getCharacterPublicInfo, getCharacterPortrait } from "../lib/esi";
import { logger } from "../lib/logger";
import crypto from "crypto";

const router = Router();

const EVE_AUTHORIZE_URL = "https://login.eveonline.com/v2/oauth/authorize";
const EVE_TOKEN_URL = "https://login.eveonline.com/v2/oauth/token";

const CLIENT_ID = process.env["EVE_CLIENT_ID"];
const CLIENT_SECRET = process.env["EVE_CLIENT_SECRET"];
const REDIRECT_URI = process.env["EVE_CALLBACK_URL"];

const SCOPES = [
  "esi-planets.manage_planets.v1",
  "esi-industry.read_character_jobs.v1",
  "esi-markets.read_character_orders.v1",
  "esi-wallet.read_character_wallet.v1",
  "esi-wallet.read_character_transactions.v1",
  "esi-skills.read_skills.v1",
].join(" ");

function decodeJwtPayload(token: string): Record<string, unknown> {
  const parts = token.split(".");
  if (parts.length < 2) throw new Error("Invalid JWT");
  const payload = parts[1]!;
  const padded = payload + "=".repeat((4 - (payload.length % 4)) % 4);
  return JSON.parse(Buffer.from(padded, "base64url").toString("utf8")) as Record<string, unknown>;
}

router.get("/auth/eve/login", (req, res) => {
  if (!CLIENT_ID) {
    return res.status(500).json({ error: "EVE_CLIENT_ID not configured" });
  }

  const state = crypto.randomBytes(16).toString("hex");
  req.session.oauthState = state;

  const callbackUrl = REDIRECT_URI || `https://${req.hostname}/api/auth/eve/callback`;

  const params = new URLSearchParams({
    response_type: "code",
    redirect_uri: callbackUrl,
    client_id: CLIENT_ID,
    scope: SCOPES,
    state,
  });

  return res.redirect(`${EVE_AUTHORIZE_URL}?${params.toString()}`);
});

router.get("/auth/eve/callback", async (req, res) => {
  const { code, state } = req.query as { code?: string; state?: string };

  if (!code || !state) {
    return res.redirect("/?error=missing_params");
  }

  if (state !== req.session.oauthState) {
    return res.redirect("/?error=invalid_state");
  }

  delete req.session.oauthState;

  try {
    if (!CLIENT_ID || !CLIENT_SECRET) {
      throw new Error("EVE credentials not configured");
    }

    const callbackUrl = REDIRECT_URI || `https://${req.hostname}/api/auth/eve/callback`;
    const credentials = Buffer.from(`${CLIENT_ID}:${CLIENT_SECRET}`).toString("base64");

    const tokenRes = await fetch(EVE_TOKEN_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${credentials}`,
        "Content-Type": "application/x-www-form-urlencoded",
        Host: "login.eveonline.com",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: callbackUrl,
      }),
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      logger.error({ status: tokenRes.status, body: text }, "Token exchange failed");
      throw new Error(`Token exchange failed: ${tokenRes.status}`);
    }

    const tokens = (await tokenRes.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };

    const payload = decodeJwtPayload(tokens.access_token);
    const sub = payload["sub"] as string;
    const match = sub.match(/CHARACTER:EVE:(\d+)/);
    if (!match) throw new Error("Could not extract character ID from token");
    const characterId = parseInt(match[1]!, 10);

    const [publicInfo, portrait] = await Promise.all([
      getCharacterPublicInfo(characterId),
      getCharacterPortrait(characterId),
    ]);

    const expiry = new Date(Date.now() + tokens.expires_in * 1000);

    await db
      .insert(eveCharactersTable)
      .values({
        characterId,
        characterName: publicInfo.name,
        corporationId: publicInfo.corporation_id,
        allianceId: publicInfo.alliance_id ?? null,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        tokenExpiry: expiry,
        scopes: SCOPES,
      })
      .onConflictDoUpdate({
        target: eveCharactersTable.characterId,
        set: {
          characterName: publicInfo.name,
          corporationId: publicInfo.corporation_id,
          allianceId: publicInfo.alliance_id ?? null,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token,
          tokenExpiry: expiry,
          scopes: SCOPES,
        },
      });

    if (!req.session.characterIds) req.session.characterIds = [];
    if (!req.session.characterIds.includes(characterId)) {
      req.session.characterIds.push(characterId);
    }

    logger.info({ characterId, name: publicInfo.name }, "Character authenticated");
    return res.redirect("/");
  } catch (err) {
    logger.error({ err }, "EVE OAuth callback error");
    return res.redirect("/?error=auth_failed");
  }
});

router.post("/auth/logout", (req, res) => {
  req.session.destroy((err) => {
    if (err) {
      req.log.error({ err }, "Session destroy error");
      return res.status(500).json({ success: false, message: "Logout failed" });
    }
    return res.json({ success: true, message: "Logged out" });
  });
});

router.get("/auth/me", (req, res) => {
  const characterIds = req.session.characterIds ?? [];
  return res.json({
    authenticated: characterIds.length > 0,
    primaryCharacterId: characterIds[0] ?? null,
    characterCount: characterIds.length,
  });
});

export default router;
