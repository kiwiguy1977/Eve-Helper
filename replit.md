# EVE Companion

An EVE Online operations dashboard for capsuleers to manage Planetary Interaction (PI), Industry jobs, and market trading across multiple characters via the ESI API.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/eve-companion run dev` — run the frontend (port 19656)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string (auto-provisioned)
- Required env: `EVE_CLIENT_ID` + `EVE_CLIENT_SECRET` — from https://developers.eveonline.com/
- Required env: `SESSION_SECRET` — for express-session (auto-provisioned)
- `EVE_CALLBACK_URL` is set automatically to the Replit dev domain + `/api/auth/eve/callback`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + express-session + connect-pg-simple
- Frontend: React + Vite + TanStack Query + wouter + shadcn/ui
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/db/src/schema/characters.ts` — `eve_characters` table (stores OAuth tokens)
- `artifacts/api-server/src/lib/esi.ts` — ESI API client with token refresh
- `artifacts/api-server/src/routes/auth.ts` — EVE SSO OAuth flow
- `artifacts/api-server/src/routes/` — characters, pi, industry, trade, dashboard routes
- `artifacts/eve-companion/src/pages/` — Login, Dashboard, Characters, PI, PIDetail, Industry, Trade

## Architecture decisions

- EVE SSO v2 OAuth: authorization code flow with PKCE-state CSRF protection. Access tokens are JWTs decoded client-side to extract character ID.
- Sessions stored in PostgreSQL via `connect-pg-simple`. Session cookie is HttpOnly, SameSite=lax in dev.
- Multiple characters per session: `session.characterIds[]` stores all authenticated character IDs.
- ESI type/name resolution via `POST /universe/names/` with an in-memory cache to avoid repeated lookups.
- Token refresh happens automatically in `getValidAccessToken()` — checks expiry with 60s buffer before using cached token.

## Product

A dashboard for EVE Online players to monitor all characters on their account in one place:
- **Dashboard** — wallet totals, active industry jobs, market orders, PI colonies across all characters
- **PI** — colony grid with planet types, expiry timers, idle factory warnings
- **Industry** — active manufacturing/research/reaction jobs with completion countdowns
- **Trade** — buy/sell orders with fill %, wallet transaction history

## User preferences

_Populate as you build._

## Gotchas

- EVE callback URL must exactly match what's registered at developers.eveonline.com. It's set in `EVE_CALLBACK_URL` env var.
- The `connect-pg-simple` session store auto-creates the `session` table on first boot.
- ESI rate limits are generous (300 req/s) but name resolution can be expensive — in-memory cache in `esi.ts` prevents re-fetching.
- Always run `pnpm run typecheck:libs` after changing `lib/db/src/schema/` before typechecking api-server.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
