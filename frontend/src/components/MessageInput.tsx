import { useState, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { SendIcon } from "./icons";

interface MessageInputProps {
  /** Resolves to false if sending failed, so the text is put back. */
  onSend: (text: string) => Promise<boolean>;
  busy: boolean;
  maxChars: number;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}

export function MessageInput({ onSend, busy, maxChars, inputRef }: MessageInputProps) {
  const [value, setValue] = useState("");
  const text = value.trim();
  const tooLong = value.length > maxChars;
  const canSend = text.length > 0 && !tooLong && !busy;

  async function submit() {
    if (!canSend) return;
    setValue("");
    const sent = await onSend(text);
    if (!sent) setValue(text);
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends. Shift+Enter adds a new line. Don't send mid-composition (IME).
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto w-full max-w-3xl px-4 pb-4">
      <div className="flex items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 shadow-sm focus-within:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-zinc-500">
        <label htmlFor="message-input" className="sr-only">
          Message
        </label>
        <textarea
          id="message-input"
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder="Message the agent"
          aria-describedby="message-hint"
          aria-invalid={tooLong}
          className="field-sizing-content max-h-48 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none placeholder:text-zinc-500"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-zinc-900 text-white hover:bg-zinc-700 disabled:cursor-not-allowed disabled:bg-zinc-300 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 dark:disabled:bg-zinc-700 dark:disabled:text-zinc-500"
        >
          <SendIcon />
        </button>
      </div>
      <div id="message-hint" className="mt-2 flex justify-between px-2 text-xs text-zinc-500">
        <span>Enter to send, Shift + Enter for a new line</span>
        {value.length > maxChars * 0.9 && (
          <span className={tooLong ? "font-medium text-red-600" : undefined}>
            {value.length} / {maxChars}
          </span>
        )}
      </div>
    </form>
  );
}
