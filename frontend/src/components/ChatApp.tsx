"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "@/lib/api";
import type { Chat, Message, StreamEvent } from "@/lib/types";
import { ChatWindow } from "./ChatWindow";
import { Sidebar } from "./Sidebar";

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** The whole chat app: owns the state, passes it down to the sidebar and chat window. */
export function ChatApp() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [streamingText, setStreamingText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // The in-flight reply, so we can cancel it when the user switches chats.
  const streamRef = useRef<AbortController | null>(null);
  // Which chat the message list belongs to, to ignore slow responses for old chats.
  const activeRef = useRef<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api
      .listChats()
      .then(setChats)
      .catch((e: unknown) => setError(errorMessage(e)))
      .finally(() => setChatsLoaded(true));
  }, []);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  const openChat = useCallback((chatId: string | null) => {
    streamRef.current?.abort();
    streamRef.current = null;
    activeRef.current = chatId;
    setActiveChatId(chatId);
    setMessages([]);
    setStreamingText(null);
    setError(null);
    setSidebarOpen(false);
  }, []);

  function selectChat(chatId: string) {
    if (chatId === activeRef.current) {
      setSidebarOpen(false);
      return;
    }
    openChat(chatId);
    api
      .listMessages(chatId)
      .then((loaded) => {
        if (activeRef.current === chatId) setMessages(loaded);
      })
      .catch((e: unknown) => setError(errorMessage(e)));
  }

  function newChat() {
    openChat(null);
    inputRef.current?.focus();
  }

  async function removeChat(chat: Chat) {
    if (!window.confirm(`Delete "${chat.title}"? This can't be undone.`)) return;
    try {
      await api.deleteChat(chat.id);
      setChats((current) => current.filter((c) => c.id !== chat.id));
      if (activeRef.current === chat.id) openChat(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }

  async function send(content: string): Promise<boolean> {
    const controller = new AbortController();
    streamRef.current = controller;
    const tempId = `pending-${crypto.randomUUID()}`;
    setError(null);
    setMessages((current) => [
      ...current,
      {
        id: tempId,
        chat_id: activeRef.current ?? "",
        role: "user",
        content,
        created_at: new Date().toISOString(),
      },
    ]);
    setStreamingText("");

    let saved = false;
    let reply = "";
    const onEvent = (event: StreamEvent) => {
      switch (event.event) {
        case "user_message":
          saved = true;
          setMessages((current) => current.map((m) => (m.id === tempId ? event.data : m)));
          break;
        case "chat":
          setChats((current) => [event.data, ...current.filter((c) => c.id !== event.data.id)]);
          break;
        case "token":
          reply += event.data.delta;
          setStreamingText(reply);
          break;
        case "assistant_message":
          setMessages((current) => [...current, event.data]);
          setStreamingText(null);
          break;
        default:
          // The only event left is "error" (TypeScript checks this).
          setError(event.data.detail);
      }
    };

    try {
      let chatId = activeRef.current;
      if (chatId === null) {
        // The first message of a new chat creates it, so empty chats never pile up.
        const chat = await api.createChat();
        chatId = chat.id;
        activeRef.current = chat.id;
        setActiveChatId(chat.id);
        setChats((current) => [chat, ...current]);
      }
      await api.sendMessage(chatId, content, onEvent, controller.signal);
      return true;
    } catch (e) {
      if (controller.signal.aborted) return true;
      setError(errorMessage(e));
      if (!saved) {
        setMessages((current) => current.filter((m) => m.id !== tempId));
        return false;
      }
      return true;
    } finally {
      if (streamRef.current === controller) {
        streamRef.current = null;
        setStreamingText(null);
      }
    }
  }

  const activeChat = chats.find((c) => c.id === activeChatId);

  return (
    <div className="flex h-dvh overflow-hidden bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <Sidebar
        chats={chats}
        loaded={chatsLoaded}
        activeChatId={activeChatId}
        open={sidebarOpen}
        onSelect={selectChat}
        onNew={newChat}
        onDelete={removeChat}
        onClose={() => setSidebarOpen(false)}
      />
      <ChatWindow
        title={activeChat?.title ?? "New chat"}
        messages={messages}
        streamingText={streamingText}
        error={error}
        sidebarOpen={sidebarOpen}
        onSend={send}
        onDismissError={() => setError(null)}
        onOpenSidebar={() => setSidebarOpen(true)}
        inputRef={inputRef}
      />
    </div>
  );
}
