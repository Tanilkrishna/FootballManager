# Stage 11 — API Endpoint Inventory

| Method & Path | Handler | Service | Parameters | Response | Mutation / Migration |
|---|---|---|---|---|---|
| `GET /api/careers/[saveId]/archives` | `apps/web/src/app/api/careers/[saveId]/archives/route.ts` | `ArchivesService.query` (`apps/web/src/server/services/archives.service.ts`) | `type=fixtures\|players\|transactions\|stats`, `season`, `competitionId`, `clubId`, `recordType`, `limit` (`1..200`, default `50`), `offset` (`>= 0`) | JSON `{ saveId, type, limit, offset, count, items }` or `{ saveId, type: 'stats', stats }` | Strictly read-only; no world mutation or legacy migration |
