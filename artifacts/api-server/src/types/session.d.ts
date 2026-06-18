import "express-session";

declare module "express-session" {
  interface SessionData {
    characterIds: number[];
    oauthState?: string;
  }
}
