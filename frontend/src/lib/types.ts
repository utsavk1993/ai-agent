// Shapes returned by the backend. Keep in sync with backend/app/schemas.py.

export type Role = "user" | "assistant";

export interface Chat {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  id: string;
  chat_id: string;
  role: Role;
  content: string;
  created_at: string;
}

/** Events streamed by POST /chats/{id}/messages, in the order they arrive. */
export type StreamEvent =
  | { event: "user_message"; data: Message }
  | { event: "chat"; data: Chat }
  | { event: "token"; data: { delta: string } }
  | { event: "assistant_message"; data: Message }
  | { event: "error"; data: { detail: string } };
