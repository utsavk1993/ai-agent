import type { Chat, Message } from "@/lib/types";

export function makeChat(overrides: Partial<Chat> = {}): Chat {
  return {
    id: "chat-1",
    title: "First chat",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: "msg-1",
    chat_id: "chat-1",
    role: "user",
    content: "Hello",
    created_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

/** A promise you resolve or reject from the test, to control timing. */
export function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
