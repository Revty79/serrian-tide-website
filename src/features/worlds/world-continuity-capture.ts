import "server-only";
import { sql } from "drizzle-orm";
import type { WorldTransaction } from "./world-access-service";
import { WorldError } from "./world-errors";
import { ordinaryWorldSources } from "./ordinary-source-graph";
import { geographicPrivatePlaces } from "./geographic-privacy";
import { projectWorldContent } from "./world-content-projection";
import { worldScopes } from "./world-permissions";
import { continuityTables, snapshotRowKey } from "./world-continuity-tables";
import { snapshotUuid, stableWorldJson, worldContentHash, type WorldSnapshotRow } from "./world-continuity-codec";
import { inheritedProjection, type HistoricalSnapshot, type HistoryContext } from "./branching-history";
import { continuityVersionGraph } from "./world-continuity-graph";
import {captureWorldReferenceRows} from "./world-continuity-reference-capture";
import {mapDocument} from "@/features/map-rendering/map-document";
import {ordinaryPixelSource} from "./pixel-map-source";

export const WORLD_SNAPSHOT_ROWS = 20000, WORLD_SNAPSHOT_BYTES = 33554432;
const publicPermission = { actorId: "source-release-projection", role: "viewer" as const, scopes: [...worldScopes], protectedContent: false, canEdit: false, canCreateWorld: false, grantRevision: null };
type Row = Record<string, unknown>;
const validModes = new Set(["authored", "inherited", "partial", "interpretation"]);
const snake = (value: string) => value.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`);
function ordinaryRow(row: Row): Row | null {
  if (row.protected === true || typeof row.visibility === "string" && row.visibility !== "ordinary") return null;
  const hidden = new Set(Array.isArray(row.protected_fields) ? row.protected_fields.map(v => snake(String(v))) : []);
  const copy: Row = {};
  for (const [key, value] of Object.entries(row)) {
    if (hidden.has(key) || ["notes", "private_notes", "god_notes", "creator_notes", "author_notes", "archive_reason"].includes(key)) copy[key] = typeof value === "string" ? "" : null;
    else if (key === "protected_fields") copy[key] = [];
    else copy[key] = value && typeof value === "object" ? projectWorldContent(value, publicPermission) ?? null : value;
  }
  return copy;
}
/** Source versions are immutable snapshots. A source's selected effective
 * timeline is flattened into the Campaign's independently authored primary
 * timeline; original timeline/version provenance remains in the snapshot. */
export async function captureWorldDefinitionRows(tx: WorldTransaction, worldId: string, timelineId: string, protectedContent: boolean): Promise<WorldSnapshotRow[]> {
  const tables = new Map<string, Row[]>(); let count = 0, bytes = 0;
  const appearanceSchema = (await tx.execute<{ ready: boolean }>(sql`select to_regclass('public.world_pixel_appearance') is not null ready`)).rows[0].ready;
  const needed=(await tx.execute<{kind:string;id:string}>(sql`select * from (${continuityVersionGraph(worldId,timelineId)}) graph limit 20001`)).rows;
  if(needed.length>WORLD_SNAPSHOT_ROWS)throw new WorldError("This effective version graph exceeds the 20,000-record baseline allowance.",413);
  for (const [name, plan] of continuityTables) {
    if (name === "world_pixel_appearance" && !appearanceSchema) continue;
    if ((name === "world_pixel_map" || name === "world_pixel_transition") && !(await tx.execute<{ready:boolean}>(sql`select to_regclass(${"public."+name}) is not null ready`)).rows[0].ready) continue;
    let condition = name === "world" ? sql`id=${worldId}` : name==="world_timeline"?sql`world_id=${worldId} and id=${timelineId}`:plan.columns.some(c => c.name === "world_id") ? sql`world_id=${worldId}` : name === "world_entry_era" ? sql`entry_id in (select id from world_historical_entry where world_id=${worldId})` : null;
    if (!condition) throw new WorldError(`The ${name} capture scope has not been reviewed. No baseline was created.`, 409);
    const loreVersion=name==="world_lore_version"?"id":plan.foreignKeys.some(f=>f.table==="world_lore_version"&&f.columns.includes("version_id"))?"version_id":null;
    const historyVersion=name==="world_history_version"?"id":name==="world_history_version_era"||name==="world_history_version_entity"?"version_id":null;
    if(loreVersion||historyVersion)condition=sql`${condition} and ${sql.identifier(loreVersion??historyVersion!)} =any(${sql.param(needed.filter(r=>r.kind===(loreVersion?"lore":"history")).map(r=>r.id))}::text[])`;
    if(name.endsWith("_head"))condition=sql`${condition} and timeline_id=${timelineId}`;
    if(name==="world_link_version")condition=sql`${condition} and id in (select version_id from world_link_head where world_id=${worldId} and timeline_id=${timelineId} and mode in ('authored','inherited','interpretation'))`;
    if(name==="world_pixel_transition"&&!protectedContent)condition=sql`${condition} and archived_at is null`;
    if (name === "world_pixel_appearance") condition = sql`${condition} and timeline_id=${timelineId}`;
    if (name === "world_pixel_map" && appearanceSchema) condition = sql`${condition} and not exists (
      select 1 from world_pixel_appearance a where a.map_id=s.id and a.timeline_id<>${timelineId}
    )`;
    const size = (await tx.execute<{ count: number; bytes: number; largest: number }>(sql`select count(*)::integer count, coalesce(sum(octet_length(to_jsonb(s)::text)),0)::bigint bytes, coalesce(max(octet_length(to_jsonb(s)::text)),0)::integer largest from ${sql.identifier(name)} s where ${condition}`)).rows[0];
    count += Number(size.count); bytes += Number(size.bytes);
    if (count > WORLD_SNAPSHOT_ROWS || bytes > WORLD_SNAPSHOT_BYTES || size.largest > WORLD_SNAPSHOT_BYTES) throw new WorldError("This source exceeds the bounded 20,000-record / 32 MiB baseline allowance. No partial release was created. Preserve the original and prepare a smaller reviewed source.", 413);
    const rows = (await tx.execute<{ payload: Row }>(sql`select to_jsonb(s) payload from ${sql.identifier(name)} s where ${condition} limit ${WORLD_SNAPSHOT_ROWS + 1}`)).rows.map(r => r.payload);
    tables.set(name, protectedContent ? rows : rows.map(ordinaryRow).filter((r): r is Row => !!r));
    if (name === "world_pixel_map" && !protectedContent) for (const row of tables.get(name)!) row.document = await ordinaryPixelSource(tx, row.document,worldId);
  }
  const get = (table: string) => tables.get(table) ?? [];
  const [timeline] = (await tx.execute<{ is_primary: boolean }>(sql`select is_primary from world_timeline where world_id=${worldId} and id=${timelineId}`)).rows;
  if (!timeline) throw new WorldError("This source timeline is unavailable.", 404);
  if (!protectedContent) {
    const hidden = new Set((await tx.execute<{ id: string }>(geographicPrivatePlaces(worldId))).rows.map(r => r.id));
    tables.set("world_geography", get("world_geography").filter(r => !hidden.has(String(r.id))));
    const maps=new Set(get("world_pixel_map").map(row=>row.id));
    tables.set("world_pixel_transition",get("world_pixel_transition").filter(row=>maps.has(row.source_map_id)&&maps.has(row.target_map_id)));
  }
  // Primary legacy History may predate head capture. Synthesize reproducible
  // snapshot-only versions without writing anything to the original World.
  const historyHeads = get("world_history_head").filter(r => r.timeline_id === timelineId && validModes.has(String(r.mode)));
  const historyVersions = get("world_history_version");
  if (timeline.is_primary) {
    for (const [table, entry] of [["world_historical_entry", true], ["world_historical_era", false]] as const) {
      for (const row of get(table).filter(r => r.timeline_id === timelineId && !historyHeads.some(h => h.entity_id === r.id))) {
        const { world_id: sourceWorldId, archived_at: archivedAt, historical_time: historicalTime, dating_system_id: datingSystemId, source_dating: sourceDating } = row;
        const eraIds = get("world_entry_era").filter(r => r.entry_id === row.id).map(r => r.era_id);
        const date = get("world_calendar_entry_date").find(r => r.entry_id === row.id);
        const payload = { id: row.id, worldId: sourceWorldId, revision: row.revision, archived: !!archivedAt, datingSystemId, sourceDating,
          ...(entry ? { title: row.title, account: row.account, notes: row.notes, visibility: row.visibility, prominence: row.prominence, eventType: row.event_type, time: historicalTime, accuracy: row.accuracy, narrative: row.narrative, eraIds, calendarSource: date?.source ?? null, updatedAt: row.updated_at } : { name: row.name, description: row.description, startYear: row.start_year, endYear: row.end_year, tone: row.tone }) };
        const id = snapshotUuid(["legacy-history", payload]);
        historyVersions.push({ id, world_id: worldId, entity_id: row.id, entry_id: entry ? row.id : null, era_id: entry ? null : row.id, timeline_id: timelineId, payload, dating_system_id: datingSystemId, start_version_id: date?.start_version_id ?? null, end_version_id: date?.end_version_id ?? null, created_at: row.updated_at });
        historyHeads.push({ timeline_id: timelineId, world_id: worldId, entity_id: row.id, version_id: id, mode: "authored", revision: row.revision, source_timeline_id: null, source_version_id: null, source_revision: null, covered_until: null });
      }
    }
  }
  const loreHeads = get("world_lore_head").filter(r => r.timeline_id === timelineId && validModes.has(String(r.mode)));
  let allowedLore: Set<unknown>, allowedHistory: Set<unknown>;
  if (!protectedContent) {
    const pins=get("world_link_version").filter(r=>r.map_id===null).map(r=>String(r.lore_version_id));
    const safe = (await tx.execute<{ kind: string; version_id: string }>(ordinaryWorldSources(worldId, timelineId,pins.length?sql`any(${sql.param(pins)}::text[])`:undefined))).rows;
    allowedLore = new Set(safe.filter(r => r.kind === "lore").map(r => r.version_id));
    allowedHistory = new Set(safe.filter(r => r.kind === "history").map(r => r.version_id));
    // Synthetic legacy versions have already passed the ordinary row guard;
    // they may only have ordinary, dependency-safe calendar sources.
    for (const h of historyHeads) if (!get("world_history_head").some(r => r.version_id === h.version_id)) {
      const v = historyVersions.find(r => r.id === h.version_id)!;
      if (![v.start_version_id, v.end_version_id].some(id => id && !get("world_calendar_version").some(r => r.id === id))) allowedHistory.add(h.version_id);
    }
  } else {
    allowedLore = new Set([...loreHeads.map(h => h.version_id),...get("world_link_version").filter(r=>r.map_id===null).map(r=>r.lore_version_id)]); allowedHistory = new Set(historyHeads.map(h => h.version_id));
    // Historical pins are real dependencies, not a fallback to mutable current content.
    for (let changed = true; changed;) {
      changed = false;
      for (const r of get("world_story_source")) if (allowedLore.has(r.version_id) && !allowedLore.has(r.source_version_id)) { allowedLore.add(r.source_version_id); changed = true; }
      for (const r of get("world_lore_history")) if (allowedLore.has(r.version_id) && !allowedHistory.has(r.history_version_id)) { allowedHistory.add(r.history_version_id); changed = true; }
    }
  }
  tables.set("world_lore_head", loreHeads.filter(h => allowedLore.has(h.version_id)));
  tables.set("world_history_head", historyHeads.filter(h => allowedHistory.has(h.version_id)));
  tables.set("world_lore_version", get("world_lore_version").filter(v => allowedLore.has(v.id)));
  tables.set("world_history_version", historyVersions.filter(v => allowedHistory.has(v.id)));
  for(const head of get("world_history_head")){
    const version=get("world_history_version").find(v=>v.id===head.version_id)!;
    const context:HistoryContext={mode:head.mode as HistoryContext["mode"],timelineId,versionId:String(version.id),sourceTimelineId:head.source_timeline_id as string|null,sourceVersionId:head.source_version_id as string|null,sourceRevision:head.source_revision as number|null,newerParent:false,parentRevision:null,parentVersionId:null,coveredUntil:head.covered_until as number|null};
    const projected=inheritedProjection(version.payload as HistoricalSnapshot,context);delete projected.historyContext;
    if(context.mode==="partial"&&"startYear"in projected&&projected.sourceDating)projected.sourceDating={...projected.sourceDating,years:[projected.sourceDating.years[0]??null,null]};
    version.payload=projected;
  }
  const loreIds = new Set(get("world_lore_version").map(v => v.entity_id));
  tables.set("world_lore_identity", get("world_lore_identity").filter(r => loreIds.has(r.id)));
  const historyIds = new Set(get("world_history_version").map(v => v.entity_id));
  // Era membership is an identity relationship in the established schema.
  // Preserve an unselected era as an archived, snapshot-pinned reference;
  // never promote it to this timeline's effective history.
  const unselectedEras=new Set(get("world_history_version").flatMap(v=>Array.isArray((v.payload as Row).eraIds)?(v.payload as Row).eraIds as string[]:[]).filter(id=>!historyIds.has(id)));
  for(const era of get("world_historical_era"))if(unselectedEras.has(String(era.id))){historyIds.add(era.id);era.archived_at=era.archived_at??era.updated_at;era.timeline_id=timelineId;}
  for (const table of ["world_historical_entry", "world_historical_era"]) tables.set(table, get(table).filter(r => historyIds.has(r.id)));
  if (appearanceSchema) {
    const maps = new Set(get("world_pixel_map").map(row => row.id));
    const withheld = new Set<unknown>();
    tables.set("world_pixel_appearance", get("world_pixel_appearance").filter(row => {
      const include = maps.has(row.location_id) && maps.has(row.map_id)
        && (!row.era_id || historyIds.has(row.era_id)) && (!row.entry_id || historyIds.has(row.entry_id));
      if (!include) withheld.add(row.map_id);
      return include;
    }));
    tables.set("world_pixel_map", get("world_pixel_map").filter(row => !withheld.has(row.id)));
  }
  // Materialize selected effective History into the independent primary roots.
  for (const head of get("world_history_head")) {
    const version = get("world_history_version").find(v => v.id === head.version_id)!, payload = version.payload as Row;
    const root = get(version.entry_id ? "world_historical_entry" : "world_historical_era").find(r => r.id === head.entity_id);
    if (!root) throw new WorldError("A historical source identity is unavailable. No partial release was created.", 409);
    for (const key of version.entry_id ? ["title", "account", "notes", "visibility", "prominence", "eventType", "accuracy", "narrative", "datingSystemId", "sourceDating"] : ["name", "description", "startYear", "endYear", "tone", "datingSystemId", "sourceDating"]) if (key in payload) root[snake(key)] = payload[key];
    if (version.entry_id) root.historical_time = payload.time;
    root.timeline_id = timelineId; root.revision = head.revision;
    root.archived_at = payload.archived ? root.archived_at ?? version.created_at : null;
  }
  // A historical pin outside the selected effective heads remains an archived
  // historical identity, never a fallback to its mutable current source row.
  const activeHistory=new Set(get("world_history_head").map(h=>h.entity_id));
  for(const table of ["world_historical_entry","world_historical_era"])for(const root of get(table).filter(r=>!activeHistory.has(r.id))){
    if(table==="world_historical_era"&&unselectedEras.has(String(root.id)))continue;
    const pins=get("world_history_version").filter(v=>v.entity_id===root.id).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
    const pin=pins[0],payload=pin?.payload as Row|undefined;if(!pin||!payload)throw new WorldError("A retained historical pin has no reproducible payload.",409);
    for(const key of table==="world_historical_entry"?["title","account","notes","visibility","prominence","eventType","accuracy","narrative","datingSystemId","sourceDating"]:["name","description","startYear","endYear","tone","datingSystemId","sourceDating"])if(key in payload)root[snake(key)]=payload[key];
    if(table==="world_historical_entry")root.historical_time=payload.time;
    root.timeline_id=timelineId;root.archived_at=pin.created_at;root.revision=payload.revision??root.revision;
  }
  // Rebuild current memberships from the selected version, not another timeline.
  tables.set("world_entry_era", get("world_history_head").flatMap(h => {
    const v = get("world_history_version").find(v => v.id === h.version_id)!, p = v.payload as Row;
    return v.entry_id && Array.isArray(p.eraIds) ? p.eraIds.map(eraId => ({ entry_id: v.entry_id, era_id: eraId })) : [];
  }));
  tables.set("world_calendar_entry_date", get("world_history_head").flatMap(h => {
    const v = get("world_history_version").find(v => v.id === h.version_id)!, p = v.payload as Row, source = p.calendarSource as Row | null;
    if (!v.entry_id || !source) return [];
    return [{ entry_id: v.entry_id, world_id: worldId, start_version_id: (source.start as Row).versionId, end_version_id: (source.end as Row | undefined)?.versionId ?? null, source }];
  }));
  for (const [name, rows] of tables) {
    if (name === "world_lore_version" || name === "world_history_version") continue;
    if (name === "world_link_head") tables.set(name, rows.filter(r => r.timeline_id === timelineId && validModes.has(String(r.mode))));
    else if (name === "world_link_version") tables.set(name, rows.filter(r => get("world_link_head").some(h=>h.timeline_id===timelineId&&validModes.has(String(h.mode))&&h.version_id===r.id)&&r.map_id === null && (!protectedContent ? (r.draft as Row)?.visibility === "ordinary" : true)));
    else if (name === "world_link_identity") tables.set(name, rows.filter(r => r.kind !== "realm-map"&&get("world_link_head").some(h=>h.timeline_id===timelineId&&validModes.has(String(h.mode))&&h.link_id===r.id)));
    else if (rows.some(r => "version_id" in r) && continuityTables.get(name)?.foreignKeys.some(f => f.table === "world_lore_version")) tables.set(name, rows.filter(r => allowedLore.has(r.version_id)));
    else if (name === "world_history_version_era" || name === "world_history_version_entity") tables.set(name, rows.filter(r => allowedHistory.has(r.version_id)));
  }
  // Close the typed same-World graph after privacy projection. Missing private
  // optional relationships are removed; dependent required rows are withheld.
  for (let changed = true; changed;) {
    changed = false;
    const targets=new Map<string,Set<string>>();
    const hasTarget=(table:string,columns:string[],values:unknown[])=>{const signature=JSON.stringify([table,columns]);let keys=targets.get(signature);if(!keys){keys=new Set(get(table).map(r=>JSON.stringify(columns.map(c=>r[c]))));targets.set(signature,keys);}return keys.has(JSON.stringify(values));};
    for (const [name, rows] of tables) {
      const plan = continuityTables.get(name)!;
      const kept = rows.filter(row => {
        for (const fk of plan.foreignKeys) {
          if(name==="world_timeline"&&fk.columns.includes("parent_id"))continue;
          if(fk.table==="world_timeline")continue;
          if (name.endsWith("_head") && fk.columns.some(c => c.startsWith("source_"))) continue;
          if (!tables.has(fk.table) || fk.table === "world") continue;
          if (fk.columns.some(c => row[c] === null)) continue;
          if (hasTarget(fk.table,fk.foreignColumns,fk.columns.map(c=>row[c]))) continue;
          const optionalProjection = name === "world_settlement_profile" || name === "world_shop_location" && fk.columns.includes("place_id");
          const nullable = optionalProjection ? fk.columns.filter(c => plan.columns.find(col => col.name === c)?.nullable && c !== "world_id") : [];
          if (!nullable.length) { changed = true; return false; }
          for (const col of nullable) row[col] = null;
          changed = true;
        }
        return true;
      });
      tables.set(name, kept);
    }
  }
  const acceptedLinks=new Set(get("world_link_head").map(h=>h.link_id)),acceptedLinkVersions=new Set(get("world_link_head").map(h=>h.version_id));
  tables.set("world_link_identity",get("world_link_identity").filter(r=>acceptedLinks.has(r.id)));
  tables.set("world_link_version",get("world_link_version").filter(r=>acceptedLinkVersions.has(r.id)));
  const sourceRows = [...tables].flatMap(([tableName, rows]) => rows.map(payload => ({ tableName, payload, ...snapshotRowKey(tableName, payload) })));
  const sourceTargets=new Map<string,Map<string,typeof sourceRows[number]>>();
  function sourceTarget(table:string,columns:string[],values:unknown[]){const signature=JSON.stringify([table,columns]);let index=sourceTargets.get(signature);if(!index){index=new Map(sourceRows.filter(r=>r.tableName===table).map(r=>[JSON.stringify(columns.map(c=>r.payload[c])),r]));sourceTargets.set(signature,index);}return index.get(JSON.stringify(values));}
  const loreVersionsById=new Map(get("world_lore_version").map(r=>[r.id,r])),historyVersionsById=new Map(get("world_history_version").map(r=>[r.id,r])),calendarVersionsById=new Map(get("world_calendar_version").map(r=>[r.id,r])),loreIdentitiesById=new Map(get("world_lore_identity").map(r=>[r.id,r]));
  function unit(tableName: string, row: Row): { family: string; unitKey: string } {
    if (tableName === "world_pixel_map") return { family: "pixel-maps", unitKey: `pixel-map:${row.id}` };
    if (tableName === "world_pixel_appearance") return { family: "pixel-maps", unitKey: `pixel-map:${row.map_id}` };
    if (tableName === "world_pixel_transition") return { family: "pixel-maps", unitKey: `pixel-transition:${row.id}` };
    if (tableName === "world") return { family: "overview", unitKey: "overview" };
    if(tableName==="world_timeline")return{family:"timelines",unitKey:`timeline:${row.id}`};
    if (tableName === "world_lore_identity") return { family: String(row.family), unitKey: `lore:${row.id}` };
    if (tableName === "world_lore_version") return { family: String(row.family), unitKey: `lore:${row.entity_id}` };
    const loreVersion = loreVersionsById.get(row.version_id);
    if (loreVersion && continuityTables.get(tableName)?.foreignKeys.some(f => f.table === "world_lore_version")) return { family: String(loreVersion.family), unitKey: `lore:${loreVersion.entity_id}` };
    if (tableName === "world_lore_head") return { family: String(loreIdentitiesById.get(row.entity_id)?.family), unitKey: `lore:${row.entity_id}` };
    if (["world_historical_entry", "world_historical_era"].includes(tableName)) return { family: tableName === "world_historical_entry" ? "history" : "eras", unitKey: `history:${row.id}` };
    if (tableName.startsWith("world_history_") || tableName === "world_entry_era" || tableName === "world_calendar_entry_date") {
      const v = historyVersionsById.get(row.version_id);
      return { family: v?.era_id || tableName === "world_history_head" && get("world_historical_era").some(e => e.id === row.entity_id) ? "eras" : "history", unitKey: `history:${row.entity_id ?? row.entry_id ?? v?.entity_id}` };
    }
    if (tableName === "world_geography") return { family: "geography", unitKey: `geography:${row.id}` };
    if (["world_settlement_profile", "world_settlement_entity", "world_settlement_membership", "world_settlement_history", "world_town_place", "world_shop", "world_place_person"].includes(tableName)) return { family: "geography", unitKey: `geography:${row.geography_id}` };
    if (tableName === "world_shop_location" || tableName === "world_shop_offering") return { family: "shops", unitKey: `geography:${row.shop_id}` };
    if (tableName === "world_town_resident") return { family: "residents", unitKey: `resident:${row.id}` };
    if (tableName === "world_link_identity" || tableName === "world_link_version" || tableName === "world_link_head") return { family: "relationships", unitKey: `link:${row.link_id ?? row.id}` };
    const version = calendarVersionsById.get(row.version_id ?? row.id);
    if (tableName === "world_calendar" || tableName === "world_calendar_version" || version) return { family: "calendars", unitKey: `calendar:${row.calendar_id ?? version?.calendar_id ?? row.id}` };
    return { family: "chronology", unitKey: `${tableName}:${row.id ?? row.version_id ?? "world"}` };
  }
  const result: WorldSnapshotRow[] = sourceRows.map(row => {
    const plan = continuityTables.get(row.tableName)!, dependencies: string[] = [];
    for (const fk of plan.foreignKeys) {
      if(row.tableName==="world_timeline"&&fk.columns.includes("parent_id"))continue;
      if(fk.table==="world_timeline"){
        const target=sourceRows.find(other=>other.tableName==="world_timeline");
        if(target&&target.key!==row.key)dependencies.push(target.key);
        continue;
      }
      if (row.tableName.endsWith("_head") && fk.columns.some(c => c.startsWith("source_"))) continue;
      if (!tables.has(fk.table) || fk.table === "world" || fk.columns.some(c => row.payload[c] === null)) continue;
      const target = sourceTarget(fk.table,fk.foreignColumns,fk.columns.map(c=>row.payload[c]));
      if (target && target.key !== row.key) dependencies.push(target.key);
    }
    if(row.tableName==="world_pixel_map"){const parent=mapDocument.parse(row.payload.document).parent;if(parent){const target=sourceTarget("world_pixel_map",["id"],[parent.mapId]);if(!target)throw new WorldError("A connected map has no authorized parent source dependency. No source was created.",409);dependencies.push(target.key);}}
    if(row.tableName==="world_pixel_map")for(const feature of mapDocument.parse(row.payload.document).geography??[]){
      if(!feature.geographyId)continue;const target=sourceTarget("world_geography",["id"],[feature.geographyId]);if(!target)throw new WorldError("A map feature references geography outside this authorized source projection. No source was created.",409);dependencies.push(target.key);
    }
    if(row.tableName==="world_pixel_map")for(const object of mapDocument.parse(row.payload.document).objects){const s=object.structure;if(!s)continue;for(const[field,table,column]of [["geographyId","world_geography","id"],["townId","world_settlement_profile","geography_id"],["placeId","world_town_place","geography_id"],["shopId","world_shop","geography_id"]]as const){const id=s[field];if(!id)continue;const target=sourceTarget(table,[column],[id]);if(!target)throw new WorldError("A structure references a definition outside this authorized source projection. No source was created.",409);dependencies.push(target.key);}if(s.shopId&&s.townId){const target=sourceTarget("world_shop_location",["shop_id","town_id"],[s.shopId,s.townId]);if(!target)throw new WorldError("A structure Shop location is outside this authorized source projection. No source was created.",409);dependencies.push(target.key);}}
    return { ...row, ...unit(row.tableName, row.payload), hash: worldContentHash(row.payload), dependencies: [...new Set(dependencies)].sort(), referenceOnly: false };
  });
  const timelinePins=new Set<string>([timelineId]);
  for(const row of sourceRows)for(const fk of continuityTables.get(row.tableName)!.foreignKeys)if(fk.table==="world_timeline")for(const column of fk.columns)if(column!=="world_id"&&typeof row.payload[column]==="string")timelinePins.add(row.payload[column] as string);
  const timelineHeaders=(await tx.execute<{payload:Row}>(sql`with recursive ancestry as (select * from world_timeline where world_id=${worldId} and id in (${sql.join([...timelinePins].map(id=>sql`${id}`),sql`,`)}) union select p.* from world_timeline p join ancestry c on c.parent_id=p.id where p.world_id=${worldId}) select to_jsonb(ancestry) payload from ancestry limit 257`)).rows;
  if(timelineHeaders.length>256)throw new WorldError("The source timeline ancestry exceeds the existing 256-timeline allowance.",409);
  for(const {payload}of timelineHeaders)result.push({key:`@source-timeline:${payload.id}`,tableName:"@source-timeline",unitKey:`timeline:${payload.id}`,family:"timelines",sourceKey:{id:payload.id},payload,hash:worldContentHash(payload),dependencies:[],referenceOnly:true});
  result.push(...await captureWorldReferenceRows(tx,worldId,timelineId,get("world_geography").map(r=>String(r.id)),protectedContent,{items:get("world_shop_offering").map(r=>Number(r.item_id)),tags:get("world_tag").map(r=>Number(r.tag_id)),loreIds:get("world_lore_identity").map(r=>String(r.id))},Math.max(0,WORLD_SNAPSHOT_BYTES-bytes)));
  result.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
  if (result.length > WORLD_SNAPSHOT_ROWS || Buffer.byteLength(stableWorldJson(result)) > WORLD_SNAPSHOT_BYTES) throw new WorldError("The closed baseline exceeds the bounded snapshot allowance. No partial release was created.", 413);
  return result;
}
