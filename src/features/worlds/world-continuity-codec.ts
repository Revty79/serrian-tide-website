import { createHash } from "node:crypto";
/** Arrays retain semantic order; object key order is not source identity. */
export function stableWorldJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const text = JSON.stringify(value); if (text === undefined) throw Error("A reproducible World record cannot contain undefined values."); return text;
  }
  if (Array.isArray(value)) return `[${value.map(stableWorldJson).join(",")}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableWorldJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
}
export const worldContentHash = (value: unknown) => createHash("sha256").update(stableWorldJson(value)).digest("hex");
export function snapshotUuid(value: unknown) {
  const h = worldContentHash(value); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
export type WorldSnapshotRow = {
  key: string; tableName: string; unitKey: string; family: string;
  sourceKey: Record<string, unknown>; payload: Record<string, unknown>;
  hash: string; dependencies: string[]; referenceOnly: boolean;
};
/** Only known structured reference fields may be remapped. Narrative strings,
 * custom calendar rule IDs, text fields and arbitrary custom fields are exact. */
export function remapWorldJson(column: string, value: unknown, ids: ReadonlyMap<string, string>): unknown {
  const columns = new Set(["payload", "source_dating", "calendar_source", "anchor_source", "source", "cutover", "draft"]);
  if (!columns.has(column) || !value || typeof value !== "object") return value;
  const scalar = new Set(["worldId", "timelineId", "entityId", "entryId", "eraId", "loreId", "loreVersionId", "geographyId", "destinationId", "versionId", "sourceVersionId", "calendarId", "calendarVersionId", "datingSystemId", "systemId", "adoptionId", "targetId", "parentId", "sourceTimelineId", "startVersionId", "endVersionId"]);
  function walk(v: unknown, path: string[]): unknown {
    if (Array.isArray(v)) return v.map(entry => typeof entry === "string" && path.at(-1) === "eraIds" ? ids.get(entry) ?? entry : walk(entry, path));
    if (!v || typeof v !== "object") return v;
    return Object.fromEntries(Object.entries(v).map(([key, entry]) => {
      // No reference inference inside narrative/custom dictionaries.
      if (["fields", "rules", "custom", "metadata"].includes(key)) return [key, entry];
      const rootIdentity = key === "id" && (path.length === 0 && column === "payload" || path.length === 1 && column === "source" && ["lore", "target"].includes(path[0]));
      return [key, typeof entry === "string" && (scalar.has(key) || rootIdentity) ? ids.get(entry) ?? entry : walk(entry, [...path, key])];
    }));
  }
  return walk(value, []);
}
