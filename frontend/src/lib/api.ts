import { API_URL } from "./config";
import { createSSEParser } from "./sse";
import type { Chat, Message, StreamEvent } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function call(path: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, init);
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError(`Can't reach the backend at ${API_URL}. Is it running?`, 0);
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { detail?: unknown } | null;
    const detail =
      typeof body?.detail === "string" ? body.detail : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }
  return response;
}

const json = { "Content-Type": "application/json" };

export async function listChats(): Promise<Chat[]> {
  return (await call("/chats")).json();
}

export async function createChat(): Promise<Chat> {
  return (await call("/chats", { method: "POST", headers: json, body: "{}" })).json();
}

export async function deleteChat(chatId: string): Promise<void> {
  await call(`/chats/${chatId}`, { method: "DELETE" });
}

export async function listMessages(chatId: string): Promise<Message[]> {
  return (await call(`/chats/${chatId}/messages`)).json();
}

/** Send a message and call `onEvent` for each streamed event as it arrives. */
export async function sendMessage(
  chatId: string,
  content: string,
  onEvent: (event: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const response = await call(`/chats/${chatId}/messages`, {
    method: "POST",
    headers: json,
    body: JSON.stringify({ content }),
    signal,
  });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  const parse = createSSEParser();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    for (const raw of parse(value)) {
      onEvent({ event: raw.event, data: JSON.parse(raw.data) } as StreamEvent);
    }
  }
}
