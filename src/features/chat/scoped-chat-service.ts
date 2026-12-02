import "server-only";
import { db } from "@/db";
import { ChatError, type DeleteChatMessageInput, type PostChatMessageInput } from "./chat";
import { chatHomeDirectory, parseChatHome, type ChatHome } from "./chat-home";
import {
  authorizeChatRoomSubscriptionInTransaction, deleteChatMessageInTransaction,
  getOrCreateDirectConversationInTransaction, listAccessibleChatRoomsInTransaction,
  loadChatHistoryInTransaction, loadChatMessageInTransaction, postChatMessageInTransaction,
  searchDirectMessageUsersInTransaction, type ChatTransaction,
} from "./chat-service";

/** Reuse the original transactional operations, including their current permissions and rates. */
export function scopedChatRoomOperation<T>(userId: string, homeValue: ChatHome, roomSlug: string, operation: (tx: ChatTransaction) => Promise<T>) {
  const home = parseChatHome(homeValue);
  return db.transaction(async (tx) => {
    await authorizeChatRoomSubscriptionInTransaction(tx, userId, roomSlug, home);
    return operation(tx);
  });
}
export function scopedChatHistory(userId: string, home: ChatHome, input: { roomSlug: string; cursor?: string | null }) {
  return scopedChatRoomOperation(userId, home, input.roomSlug, (tx) => loadChatHistoryInTransaction(tx, userId, input));
}
export function scopedChatMessage(userId: string, home: ChatHome, input: { roomSlug: string; messageId: number }) {
  return scopedChatRoomOperation(userId, home, input.roomSlug, (tx) => loadChatMessageInTransaction(tx, userId, input));
}
export function scopedChatPost(userId: string, home: ChatHome, input: PostChatMessageInput) {
  return scopedChatRoomOperation(userId, home, input.roomSlug, (tx) => postChatMessageInTransaction(tx, userId, input));
}
export function scopedChatDelete(userId: string, home: ChatHome, input: DeleteChatMessageInput) {
  return scopedChatRoomOperation(userId, home, input.roomSlug, (tx) => deleteChatMessageInTransaction(tx, userId, input));
}
export function scopedChatDirectory(userId: string, homeValue: ChatHome) {
  const home = parseChatHome(homeValue);
  return db.transaction(async (tx) => chatHomeDirectory(home, await listAccessibleChatRoomsInTransaction(tx, userId)));
}
function commonsOnly(homeValue: ChatHome) {
  if (parseChatHome(homeValue).kind !== "commons") throw new ChatError("ACCESS_DENIED", "Account messaging is available in The Commons.");
}
export function scopedDirectConversation(userId: string, home: ChatHome, targetUserId: string) {
  commonsOnly(home);
  return db.transaction((tx) => getOrCreateDirectConversationInTransaction(tx, userId, targetUserId));
}
export function scopedDirectSearch(userId: string, home: ChatHome, search: string) {
  commonsOnly(home);
  return db.transaction((tx) => searchDirectMessageUsersInTransaction(tx, userId, search));
}
