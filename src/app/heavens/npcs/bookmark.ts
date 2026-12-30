export type NpcBookmarkQuery = Record<string, string | string[] | undefined>;

export function npcBookmark(query: NpcBookmarkQuery, id?: string) {
  const path = id && /^\d+$/.test(id) ? "/worlds/npcs/" + id : "/worlds/npcs";
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) {
      for (const item of Array.isArray(value) ? value : [value]) params.append(key, item);
    }
  }
  return params.size ? path + "?" + params : path;
}
