/** Route labels change; persisted room slugs and message identities do not. */
export function commonsHref(room?: string | string[] | null): string {
  const slug = Array.isArray(room) ? room[0] : room;
  return slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length <= 80
    ? `/commons?${new URLSearchParams({ room: slug })}` : "/commons";
}

export function globalChatRoomLabel(room: { scope: string; slug: string; name: string }): string {
  return room.scope === "global" && room.slug === "crossroads" && room.name === "The Crossroads"
    ? "The Commons" : room.name;
}
