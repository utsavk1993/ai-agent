import { useEffect, useRef, type RefObject } from "react";
import { MAX_MESSAGE_CHARS } from "@/lib/config";
import type { Message } from "@/lib/types";
import { MenuIcon } from "./icons";
import { MessageBubble } from "./MessageBubble";
import { MessageInput } from "./MessageInput";

interface ChatWindowProps {
  title: string;
  messages: Message[];
  /** The reply being streamed right now, or null when nothing is streaming. */
  streamingText: string | null;
  error: string | null;
  sidebarOpen: boolean;
  onSend: (text: string) => Promise<boolean>;
  onDismissError: () => void;
  onOpenSidebar: () => void;
  inputRef: RefObject<HTMLTextAreaElement | null>;
}

export function ChatWindow({
  title,
  messages,
  streamingText,
  error,
  sidebarOpen,
  onSend,
  onDismissError,
  onOpenSidebar,
  inputRef,
}: ChatWindowProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const streaming = streamingText !== null;

  // Keep the newest message in view as messages and tokens arrive.
  useEffect(() => {
    const el = scrollRef.current!;
    el.scrollTop = el.scrollHeight;
  }, [messages, streamingText]);

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
        <button
          type="button"
          onClick={onOpenSidebar}
          aria-label="Open sidebar"
          aria-expanded={sidebarOpen}
          aria-controls="sidebar"
          className="-ml-1.5 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 md:hidden dark:hover:bg-zinc-800"
        >
          <MenuIcon />
        </button>
        <h1 className="truncate text-sm font-medium">{title}</h1>
      </header>

      <div
        ref={scrollRef}
        role="log"
        aria-label="Messages"
        aria-busy={streaming}
        className="flex-1 overflow-y-auto"
      >
        {messages.length === 0 && !streaming ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <h2 className="text-2xl font-semibold tracking-tight">What can I help with?</h2>
            <p className="mt-2 max-w-sm text-sm text-zinc-500">
              For now the agent only echoes your message back. In Phase 1 it gets a real model.
            </p>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 px-4 py-6 text-[15px] leading-relaxed">
            {messages.map((message) => (
              <MessageBubble key={message.id} role={message.role} content={message.content} />
            ))}
            {streaming && <MessageBubble role="assistant" content={streamingText} streaming />}
          </div>
        )}
      </div>

      {error && (
        <div className="mx-auto w-full max-w-3xl px-4 pb-2">
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
          >
            <span>{error}</span>
            <button type="button" onClick={onDismissError} className="font-medium underline">
              Dismiss
            </button>
          </div>
        </div>
      )}

      <MessageInput
        onSend={onSend}
        busy={streaming}
        maxChars={MAX_MESSAGE_CHARS}
        inputRef={inputRef}
      />
    </main>
  );
}
