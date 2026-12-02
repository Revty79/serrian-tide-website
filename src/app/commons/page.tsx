import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ChatError } from "@/features/chat/chat";
import { requireSession } from "@/lib/server-access";

import { ChatWorkspace } from "@/app/chat/chat-workspace";
import { getChatWorkspaceBootstrap, listAccessibleChatRooms } from "@/features/chat/chat-service";
import { chatHomeHref } from "@/features/chat/chat-home";

export const metadata: Metadata = {
  title: "The Commons | Serrian Tide",
  description: "Connect with the Serrian Tide community.",
};

export default async function ChatPage({
  searchParams,
}: {
  searchParams: Promise<{ room?: string | string[] }>;
}) {
  const session = await requireSession().catch(() => redirect("/login"));
  const query = await searchParams;
  const requestedRoomSlug = typeof query.room === "string" ? query.room : null;

  let bootstrap;
  try {
    const directory = await listAccessibleChatRooms(session.user.id);
    const campaignRoom = directory.campaignRooms.find((room) => room.slug === requestedRoomSlug);
    if (campaignRoom) redirect(chatHomeHref({ kind: "campaign", campaignId: campaignRoom.campaignId }, campaignRoom.slug));
    bootstrap = await getChatWorkspaceBootstrap(session.user.id, requestedRoomSlug, { kind: "commons" });
  } catch (error) {
    if (error instanceof ChatError && (
      error.code === "AUTH_REQUIRED" || error.code === "ACCESS_DENIED"
    )) redirect("/access");
    throw error;
  }

  return <ChatWorkspace initialBootstrap={bootstrap} home={{ kind: "commons" }} />;
}
