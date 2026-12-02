/** Retained readers stay guarded; Atlas authoring is temporarily retired. */
export const atlasUnavailableMessage = "Map making is unavailable in Worlds.";
export const atlasRetirementMessage = "Atlas — Coming Soon. Atlas authoring is temporarily unavailable while it is redesigned.";

const atlasQueryKeys = [
  "atlas", "place", "map", "mapId", "mapYear", "editMap", "editSource",
  "geography", "geographicMap", "mapState",
  "terrainMap", "townMap", "townMapCreate", "townReturnMap", "interiorBuilding", "interiorFloor",
  "undergroundSite", "undergroundLevel", "craft", "deck", "atlasState", "atlasVersion", "atlasView",
] as const;

/** Applied only to mutations. Existing protected map/history/asset reads remain available. */
export function isRetiredAtlasMutation(pathname: string, query: URLSearchParams): boolean {
  try { pathname = decodeURIComponent(pathname); } catch { return false; }
  if (!/^\/api\/worlds\/[^/]+(?:\/|$)/.test(pathname)) return false;
  if (query.has("historicalAtlas")) return true;
  return /^\/api\/worlds\/[^/]+\/(?:terrain(?:\/.*)?|atlas-history(?:\/.*)?|town-maps\/?|building-floors\/?|underground\/?|templates\/?|crafts\/?|assets\/?)$/.test(pathname);
}

/** Town record creation/editing is shared; map-marker authoring is not. */
export function isRetiredTownMapCommand(input: unknown): boolean {
  return typeof input === "object" && input !== null && "action" in input
    && ["place-new", "place", "remove"].includes(String(input.action));
}

export function isMapOnlyWorldsApi(pathname: string): boolean {
  // Next resolves encoded static route segments; use the same decoded path.
  try { pathname=decodeURIComponent(pathname); } catch { return false; }
  return /^\/api\/worlds\/[^/]+\/(?:atlas(?:\/.*)?|geography(?:\/.*)?|elevation\/?|land-cover\/?)$/.test(pathname);
}

/** Preserve timeline, privacy/review context and unrelated information-workspace choices. */
export function normalizeWorldsQuery(params: URLSearchParams): URLSearchParams {
  const normalized = new URLSearchParams(params);
  for (const key of atlasQueryKeys) normalized.delete(key);
  if (["geography", "maps", "map"].includes(normalized.get("tab") ?? "") || (!normalized.has("tab") && params.has("atlas"))) normalized.set("tab", "atlas");
  return normalized;
}
