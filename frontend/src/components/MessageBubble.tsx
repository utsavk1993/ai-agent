import type { Role } from "@/lib/types";

interface MessageBubbleProps {
  role: Role;
  content: string;
  streaming?: boolean;
}

export function MessageBubble({ role, content, streaming = false }: MessageBubbleProps) {
  if (role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-zinc-100 px-4 py-2.5 whitespace-pre-wrap break-words dark:bg-zinc-800">
          <span className="sr-only">You: </span>
          {content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex gap-3">
      <div
        aria-hidden="true"
        className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white dark:bg-white dark:text-zinc-900"
      >
        AI
      </div>
      <div className="min-w-0 flex-1 pt-0.5 whitespace-pre-wrap break-words">
        <span className="sr-only">Agent: </span>
        {streaming && content === "" ? (
          <span
            data-testid="typing"
            className="inline-flex gap-1 py-2"
            aria-label="Agent is typing"
          >
            <span className="size-1.5 animate-bounce rounded-full bg-zinc-400" />
            <span className="size-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:150ms]" />
            <span className="size-1.5 animate-bounce rounded-full bg-zinc-400 [animation-delay:300ms]" />
          </span>
        ) : (
          content
        )}
        {streaming && content !== "" && (
          <span
            data-testid="cursor"
            aria-hidden="true"
            className="ml-0.5 inline-block h-4 w-1.5 translate-y-0.5 animate-pulse bg-zinc-400"
          />
        )}
      </div>
    </div>
  );
}
