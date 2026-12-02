"use server";

import { authenticatedChatAction } from "@/features/chat/chat-action";
import type { ChatHome } from "@/features/chat/chat-home";
import type { DeleteChatMessageInput, PostChatMessageInput } from "@/features/chat/chat";
import {
  scopedChatDelete, scopedChatDirectory, scopedChatHistory, scopedChatMessage,
  scopedChatPost, scopedDirectConversation, scopedDirectSearch,
} from "@/features/chat/scoped-chat-service";

export async function loadChatHistoryAction(home: ChatHome, input: { roomSlug: string; cursor?: string | null }) {
  return authenticatedChatAction((userId) => scopedChatHistory(userId, home, input));
}
export async function loadOlderChatMessagesAction(home: ChatHome, input: { roomSlug: string; cursor: string }) {
  return authenticatedChatAction((userId) => scopedChatHistory(userId, home, input));
}
export async function loadChatMessageAction(home: ChatHome, input: { roomSlug: string; messageId: number }) {
  return authenticatedChatAction((userId) => scopedChatMessage(userId, home, input));
}
export async function postChatMessageAction(home: ChatHome, input: PostChatMessageInput) {
  return authenticatedChatAction((userId) => scopedChatPost(userId, home, input));
}
export async function deleteChatMessageAction(home: ChatHome, input: DeleteChatMessageInput) {
  return authenticatedChatAction((userId) => scopedChatDelete(userId, home, input));
}
export async function listAccessibleChatRoomsAction(home: ChatHome) {
  return authenticatedChatAction((userId) => scopedChatDirectory(userId, home));
}
export async function getOrCreateDirectConversationAction(home: ChatHome, input: { targetUserId: string }) {
  return authenticatedChatAction((userId) => scopedDirectConversation(userId, home, input.targetUserId));
}
export async function searchDirectMessageUsersAction(home: ChatHome, input: { search: string }) {
  return authenticatedChatAction((userId) => scopedDirectSearch(userId, home, input.search));
}
