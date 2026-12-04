import "server-only";
import { sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { worldOrdinaryContent, worldScopeAllowed, type WorldConnection } from "./world-access-service";
import { worldReadAccess } from "./world-service";
import { WorldError } from "./world-errors";
import { ordinaryHistorySource } from "./ordinary-knowledge";

const id = z.uuid();
const revision = z.number().int().positive();
const base = { requestId: id, locationId: id, timelineId: id };
export const appearanceCommand = z.discriminatedUnion("action", [
  z.object({
    ...base, action: z.literal("create"), mapId: id, sourceMapId: id, sourceRevision: revision,
    name: z.string().trim().min(1).max(160), description: z.string().trim().max(4000),
    eraId: id.nullable(), entryId: id.nullable(),
  }).strict().refine(value => !value.eraId || !value.entryId, "Choose an era or a historical record."),
  z.object({ ...base, action: z.literal("activate"), mapId: id, expectedMapId: id, revision }).strict(),
]);

let installed = false;
export async function pixelMapAppearancesAvailable() {
  if (!installed) installed = (await db.execute<{ ready: boolean }>(
    sql`select to_regclass('public.world_pixel_appearance_choice') is not null ready`,
  )).rows[0].ready;
  return installed;
}

export function stablePixelMap(alias = "m") {
  return sql`not exists (select 1 from world_pixel_appearance a where a.map_id=${sql.identifier(alias)}.id)`;
}

type AppearanceLocation = {
  locationId: string; timelineId: string; eraId: string | null; entryId: string | null;
  locationProtected: boolean; locationArchived: boolean; timelineArchived: boolean;
};

export async function pixelMapAppearanceLocation(tx: Pick<WorldConnection, "execute">, worldId: string, mapId: string) {
  if (!await pixelMapAppearancesAvailable()) return undefined;
  return (await tx.execute<AppearanceLocation>(sql`
    select a.location_id "locationId", a.timeline_id "timelineId", a.era_id "eraId", a.entry_id "entryId",
           m.protected "locationProtected", (m.archived_at is not null) "locationArchived",
           (t.archived_at is not null) "timelineArchived"
    from world_pixel_appearance a
    join world_pixel_map m on m.id=a.location_id and m.world_id=a.world_id
    join world_timeline t on t.id=a.timeline_id and t.world_id=a.world_id
    where a.world_id=${worldId} and a.map_id=${mapId}
  `)).rows[0];
}

function effectiveHistoryLink(worldId: string, timelineId: string, historyId: SQL, ordinary: boolean) {
  return sql`exists (
    select 1 from world_history_head h
    join world_history_version v on v.id=h.version_id
    where h.world_id=${worldId} and h.timeline_id=${timelineId} and h.entity_id=${historyId}
      and h.mode in ('authored','inherited','partial','interpretation')
      and not coalesce((v.payload->>'archived')::boolean,false)
      ${ordinary ? sql`and ${ordinaryHistorySource(worldId, timelineId, sql`h.version_id`)}` : sql``}
  )`;
}

export async function verifyAppearanceHistoryLink(
  tx: Pick<WorldConnection, "execute">, worldId: string, timelineId: string, eraId: string | null, entryId: string | null,
) {
  if (!eraId && !entryId) return;
  if (!worldScopeAllowed(worldId, "history")) throw new WorldError("History access is required to link an era or record.", 403);
  const { valid } = (await tx.execute<{ valid: boolean }>(
    sql`select ${effectiveHistoryLink(worldId, timelineId, sql`${eraId ?? entryId}`, false)} valid`,
  )).rows[0];
  if (!valid) throw new WorldError("Choose an available era or historical record from this timeline.", 409);
}

export async function ordinaryCanReadAppearance(worldId: string, appearance: AppearanceLocation) {
  if (appearance.locationProtected || appearance.locationArchived || appearance.timelineArchived) return false;
  const historyId = appearance.eraId ?? appearance.entryId;
  if (!historyId) return true;
  if (!worldScopeAllowed(worldId, "history")) return false;
  return (await db.execute<{ valid: boolean }>(sql`
    select ${effectiveHistoryLink(worldId, appearance.timelineId, sql`${historyId}`, true)} valid
  `)).rows[0].valid;
}

export async function activePixelMapAppearance(
  tx: Pick<WorldConnection, "execute">, worldId: string, locationId: string, timelineId: string,
) {
  return (await tx.execute<{ mapId: string }>(sql`
    select c.map_id "mapId" from world_pixel_appearance_choice c
    join world_pixel_map m on m.id=c.map_id and m.world_id=c.world_id
    where c.world_id=${worldId} and c.location_id=${locationId} and c.timeline_id=${timelineId} and m.archived_at is null
  `)).rows[0]?.mapId ?? locationId;
}

export type MapAppearance = {
  id: string; name: string; description: string; revision: number; archived: boolean; eraId: string | null; entryId: string | null;
};
export type MapAppearanceList = { locationId: string; activeId: string; appearances: MapAppearance[] };

export async function listPixelMapAppearances(
  userId: string, worldId: string, locationId: string, timelineId: string, forceOrdinary = false,
): Promise<MapAppearanceList> {
  await worldReadAccess(userId, worldId, false, "atlas");
  id.parse(locationId);
  id.parse(timelineId);
  if (!await pixelMapAppearancesAvailable()) throw new WorldError("Map appearances require the reviewed Atlas database update.", 409);
  const ordinary = worldOrdinaryContent(worldId, forceOrdinary);
  const canSeeHistory = worldScopeAllowed(worldId, "history");
  const base = (await db.execute<MapAppearance>(sql`
    select m.id, m.name, m.description, m.revision, (m.archived_at is not null) archived,
           null::text "eraId", null::text "entryId"
    from world_pixel_map m join world_timeline t on t.world_id=m.world_id and t.id=${timelineId}
    where m.world_id=${worldId} and m.id=${locationId} and ${stablePixelMap()}
    ${canSeeHistory ? sql`` : sql`and t.is_primary`}
    ${ordinary ? sql`and not m.protected and m.archived_at is null and t.archived_at is null` : sql``}
  `)).rows[0];
  if (!base) throw new WorldError("The location or timeline is unavailable.", 404);
  const rows = (await db.execute<MapAppearance>(sql`
    select m.id, m.name, m.description, m.revision, (m.archived_at is not null) archived,
           ${canSeeHistory ? sql`a.era_id` : sql`null::text`} "eraId",
           ${canSeeHistory ? sql`a.entry_id` : sql`null::text`} "entryId"
    from world_pixel_appearance a join world_pixel_map m on m.id=a.map_id and m.world_id=a.world_id
    where a.world_id=${worldId} and a.location_id=${locationId} and a.timeline_id=${timelineId}
    ${ordinary ? sql`and not m.protected and m.archived_at is null and
      (coalesce(a.era_id,a.entry_id) is null ${canSeeHistory
        ? sql`or ${effectiveHistoryLink(worldId, timelineId, sql`coalesce(a.era_id,a.entry_id)`, true)}`
        : sql``})` : sql``}
    order by m.archived_at nulls first, m.name, m.id limit 65
  `)).rows;
  if (rows.length > 64) throw new WorldError("This location exceeds its 64-appearance allowance.", 409);
  const selected = await activePixelMapAppearance(db, worldId, locationId, timelineId);
  const activeId = !base.archived && rows.some(row => row.id === selected && !row.archived) ? selected : locationId;
  return { locationId, activeId, appearances: [base, ...rows] };
}
