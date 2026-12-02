"use server";

import { authenticatedChatAction } from "@/features/chat/chat-action";
export type { ChatActionError, ChatActionResult } from "@/features/chat/chat-action";
import type { ChatActionResult } from "@/features/chat/chat-action";
import {
  deleteChatMessage,
  getOrCreateDirectConversation,
  listAccessibleChatRooms,
  loadChatHistory,
  loadChatMessage,
  postChatMessage,
  searchDirectMessageUsers,
} from "@/features/chat/chat-service";
import {
  type ChatHistoryPage,
  type ChatMessageDto,
  type ChatRoomDirectory,
  type DeleteChatMessageInput,
  type DirectConversation,
  type DirectMessageUserSearchResult,
  type PostChatMessageInput,
  type PostChatMessageResult,
} from "@/features/chat/chat";

export async function loadChatHistoryAction(input: {
  roomSlug: string;
  cursor?: string | null;
}): Promise<ChatActionResult<ChatHistoryPage>> {
  return authenticatedChatAction((userId) => loadChatHistory(userId, input));
}

export async function loadOlderChatMessagesAction(input: {
  roomSlug: string;
  cursor: string;
}): Promise<ChatActionResult<ChatHistoryPage>> {
  return authenticatedChatAction((userId) => loadChatHistory(userId, input));
}

export async function loadChatMessageAction(input: {
  roomSlug: string;
  messageId: number;
}): Promise<ChatActionResult<ChatMessageDto>> {
  return authenticatedChatAction((userId) => loadChatMessage(userId, input));
}

export async function postChatMessageAction(
  input: PostChatMessageInput,
): Promise<ChatActionResult<PostChatMessageResult>> {
  return authenticatedChatAction((userId) => postChatMessage(userId, input));
}

export async function deleteChatMessageAction(
  input: DeleteChatMessageInput,
): Promise<ChatActionResult<ChatMessageDto>> {
  return authenticatedChatAction((userId) => deleteChatMessage(userId, input));
}

export async function listAccessibleChatRoomsAction(): Promise<ChatActionResult<ChatRoomDirectory>> {
  return authenticatedChatAction((userId) => listAccessibleChatRooms(userId));
}

export async function getOrCreateDirectConversationAction(input: {
  targetUserId: string;
}): Promise<ChatActionResult<DirectConversation>> {
  return authenticatedChatAction((userId) => (
    getOrCreateDirectConversation(userId, input.targetUserId)
  ));
}

export async function searchDirectMessageUsersAction(input: {
  search: string;
}): Promise<ChatActionResult<DirectMessageUserSearchResult[]>> {
  return authenticatedChatAction((userId) => searchDirectMessageUsers(userId, input.search));
}
