import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeChat } from "@/test/fixtures";
import { Sidebar } from "./Sidebar";

function setup(props: Partial<Parameters<typeof Sidebar>[0]> = {}) {
  const handlers = {
    onSelect: vi.fn(),
    onNew: vi.fn(),
    onDelete: vi.fn(),
    onClose: vi.fn(),
  };
  render(<Sidebar chats={[]} loaded activeChatId={null} open={false} {...handlers} {...props} />);
  return handlers;
}

describe("Sidebar", () => {
  it("shows a loading message until chats arrive", () => {
    setup({ loaded: false });
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("shows an empty state", () => {
    setup();
    expect(screen.getByText("No chats yet")).toBeInTheDocument();
  });

  it("lists chats and marks the active one", () => {
    setup({
      chats: [makeChat(), makeChat({ id: "chat-2", title: "Second" })],
      activeChatId: "chat-2",
    });
    expect(screen.getByRole("button", { name: "Second" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "First chat" })).not.toHaveAttribute("aria-current");
  });

  it("selects, deletes and starts chats", async () => {
    const chat = makeChat();
    const { onSelect, onDelete, onNew } = setup({ chats: [chat] });
    await userEvent.click(screen.getByRole("button", { name: "First chat" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete chat: First chat" }));
    await userEvent.click(screen.getByRole("button", { name: "New chat" }));
    expect(onSelect).toHaveBeenCalledWith("chat-1");
    expect(onDelete).toHaveBeenCalledWith(chat);
    expect(onNew).toHaveBeenCalled();
  });

  it("closes from the backdrop or the close button when open", async () => {
    const { onClose } = setup({ open: true });
    await userEvent.click(screen.getByTestId("sidebar-backdrop"));
    await userEvent.click(screen.getByRole("button", { name: "Close sidebar" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("has no backdrop when closed", () => {
    setup();
    expect(screen.queryByTestId("sidebar-backdrop")).not.toBeInTheDocument();
  });
});
