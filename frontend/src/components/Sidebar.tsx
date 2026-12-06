import type { Chat } from "@/lib/types";
import { CloseIcon, PlusIcon, TrashIcon } from "./icons";

interface SidebarProps {
  chats: Chat[];
  loaded: boolean;
  activeChatId: string | null;
  open: boolean;
  onSelect: (chatId: string) => void;
  onNew: () => void;
  onDelete: (chat: Chat) => void;
  onClose: () => void;
}

export function Sidebar({
  chats,
  loaded,
  activeChatId,
  open,
  onSelect,
  onNew,
  onDelete,
  onClose,
}: SidebarProps) {
  return (
    <>
      {open && (
        <div
          data-testid="sidebar-backdrop"
          className="fixed inset-0 z-30 bg-black/40 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}
      <aside
        id="sidebar"
        aria-label="Chats"
        className={`fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 transition-transform md:static md:translate-x-0 dark:border-zinc-800 dark:bg-zinc-900 ${
          open ? "translate-x-0" : "-translate-x-full max-md:invisible"
        }`}
      >
        <div className="flex h-14 items-center justify-between px-4">
          <span className="text-sm font-semibold tracking-tight">AI Agent</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sidebar"
            className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-200 md:hidden dark:hover:bg-zinc-800"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="px-3">
          <button
            type="button"
            onClick={onNew}
            className="flex w-full items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700"
          >
            <PlusIcon />
            New chat
          </button>
        </div>

        <nav aria-label="Chat history" className="mt-4 flex-1 overflow-y-auto px-3 pb-4">
          {!loaded ? (
            <p className="px-3 text-sm text-zinc-500">Loading…</p>
          ) : chats.length === 0 ? (
            <p className="px-3 text-sm text-zinc-500">No chats yet</p>
          ) : (
            <ul className="space-y-0.5">
              {chats.map((chat) => {
                const active = chat.id === activeChatId;
                return (
                  <li key={chat.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelect(chat.id)}
                      aria-current={active ? "page" : undefined}
                      title={chat.title}
                      className={`w-full truncate rounded-lg py-2 pr-9 pl-3 text-left text-sm ${
                        active
                          ? "bg-zinc-200 font-medium dark:bg-zinc-800"
                          : "text-zinc-700 hover:bg-zinc-200/60 dark:text-zinc-300 dark:hover:bg-zinc-800/60"
                      }`}
                    >
                      {chat.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(chat)}
                      aria-label={`Delete chat: ${chat.title}`}
                      className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-zinc-500 opacity-0 group-hover:opacity-100 hover:bg-zinc-300 hover:text-red-600 focus-visible:opacity-100 max-md:opacity-100 dark:hover:bg-zinc-700"
                    >
                      <TrashIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </nav>
      </aside>
    </>
  );
}
