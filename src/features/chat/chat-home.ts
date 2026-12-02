import { ChatError, type ChatRoomDirectory } from "./chat";
import { commonsHref } from "./chat-routes";

export type ChatHome = { kind: "commons" } | { kind: "campaign"; campaignId: number };

/** Client-supplied context is validated independently of room authorization. */
export function parseChatHome(value: unknown): ChatHome {
  if (value && typeof value === "object" && "kind" in value) {
    if (value.kind === "commons") return { kind: "commons" };
    if (value.kind === "campaign" && "campaignId" in value && Number.isSafeInteger(value.campaignId) && Number(value.campaignId) > 0) {
      return { kind: "campaign", campaignId: Number(value.campaignId) };
    }
  }
  throw new ChatError("INVALID_INPUT", "That communication destination is invalid.");
}

export function assertChatHomeRoom(home: ChatHome, room: { scope: string; campaignId?: number | null }) {
  if (home.kind === "commons" ? room.scope !== "global" && room.scope !== "direct" : room.scope !== "campaign" || room.campaignId !== home.campaignId) {
    throw new ChatError("ACCESS_DENIED", "That conversation is not available in this destination.");
  }
}

export function chatHomeDirectory(home: ChatHome, directory: ChatRoomDirectory): ChatRoomDirectory {
  if (home.kind === "commons") return { ...directory, campaignRooms: [] };
  const campaignRooms = directory.campaignRooms.filter((room) => room.campaignId === home.campaignId);
  if (!campaignRooms.length) throw new ChatError("ACCESS_DENIED", "Campaign communication access is no longer available.");
  return { globalRooms: [], campaignRooms, directConversations: [] };
}

export function chatHomeHref(home: ChatHome, roomSlug?: string | null): string {
  if (home.kind === "commons") return commonsHref(roomSlug ?? undefined);
  const query = new URLSearchParams({ campaign: String(home.campaignId) });
  // Reuse the bounded room-slug policy and never construct an external destination.
  const room = new URLSearchParams(commonsHref(roomSlug ?? undefined).split("?")[1]).get("room");
  if (room) query.set("room", room);
  return `/convergence/communication?${query}`;
}

export function chatLiveHref(roomSlug: string, home?: ChatHome): string {
  const query = new URLSearchParams({ room: roomSlug });
  if (home) {
    query.set("home", home.kind);
    if (home.kind === "campaign") query.set("campaign", String(home.campaignId));
  }
  return `/api/chat/live?${query}`;
}

export function chatHomeFromQuery(query: URLSearchParams): ChatHome | undefined {
  if (!query.has("home")) return undefined; // Existing shared live clients retain their authorized API.
  const campaign = query.get("campaign");
  return parseChatHome({ kind: query.get("home"), campaignId: campaign && /^[1-9]\d*$/.test(campaign) ? Number(campaign) : null });
}
