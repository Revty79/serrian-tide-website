import "server-only";
import { requireSession } from "@/lib/server-access";
import { ChatError, type ChatErrorCode } from "./chat";

export type ChatActionError = {
  code: ChatErrorCode;
  message: string;
  retryable: boolean;
  retryAfterMs: number | null;
};

export type ChatActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ChatActionError };

function safeChatError(error: unknown): ChatActionError {
  if (error instanceof ChatError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      retryAfterMs: error.retryAfterMs,
    };
  }
  if (error instanceof Error && error.message === "You must be signed in.") {
    return {
      code: "AUTH_REQUIRED",
      message: "You must be signed in.",
      retryable: false,
      retryAfterMs: null,
    };
  }
  return {
    code: "REQUEST_FAILED",
    message: "The Chat request could not be completed.",
    retryable: false,
    retryAfterMs: null,
  };
}

export async function authenticatedChatAction<T>(
  operation: (userId: string) => Promise<T>,
): Promise<ChatActionResult<T>> {
  try {
    const session = await requireSession();
    return { ok: true, data: await operation(session.user.id) };
  } catch (error) {
    return { ok: false, error: safeChatError(error) };
  }
}

