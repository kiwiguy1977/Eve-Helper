import { Request, Response, NextFunction } from "express";

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const characterIds = req.session.characterIds ?? [];
  if (characterIds.length === 0) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  return next();
}
