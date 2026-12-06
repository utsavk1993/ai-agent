import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "@/lib/api";
import type { StreamEvent } from "@/lib/types";
import { deferred, makeChat, makeMessage } from "@/test/fixtures";
import { ChatApp } from "./ChatApp";

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    listChats: vi.fn(),
    createChat: vi.fn(),
    deleteChat: vi.fn(),
    listMessages: vi.fn(),
    sendMessage: vi.fn(),
  };
});

const mocked = vi.mocked(api);
type OnEvent = (event: StreamEvent) => void;

const chatA = makeChat({ id: "a", title: "Chat A" });
const chatB = makeChat({ id: "b", title: "Chat B" });

/** A sendMessage that replays a normal echo exchange. */
function echoReply(chatId: string, content: string, title = content) {
  return async (_id: string, _content: string, onEvent: OnEvent) => {
    onEvent({
      event: "user_message",
      data: makeMessage({ id: `u-${content}`, chat_id: chatId, content }),
    });
    onEvent({ event: "chat", data: makeChat({ id: chatId, title }) });
    onEvent({ event: "token", data: { delta: "You said: " } });
    onEvent({ event: "token", data: { delta: content } });
    onEvent({
      event: "assistant_message",
      data: makeMessage({
        id: `a-${content}`,
        chat_id: chatId,
        role: "assistant",
        content: `You said: ${content}`,
      }),
    });
  };
}

const input = () => screen.getByRole("textbox", { name: "Message" });
const log = () => screen.getByRole("log", { name: "Messages" });
const history = () => screen.getByRole("navigation", { name: "Chat history" });

async function renderApp(chats = [chatA, chatB]) {
  mocked.listChats.mockResolvedValue(chats);
  render(<ChatApp />);
  await waitFor(() => expect(screen.queryByText("Loading…")).not.toBeInTheDocument());
}

beforeEach(() => {
  mocked.listMessages.mockResolvedValue([]);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

afterEach(() => vi.clearAllMocks());

describe("loading chats", () => {
  it("lists existing chats in the sidebar", async () => {
    await renderApp();
    expect(within(history()).getByRole("button", { name: "Chat A" })).toBeInTheDocument();
    expect(within(history()).getByRole("button", { name: "Chat B" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "New chat" })).toBeInTheDocument();
  });

  it("shows an error when the backend is down", async () => {
    mocked.listChats.mockRejectedValue(new api.ApiError("Can't reach the backend", 0));
    render(<ChatApp />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the backend");
    expect(screen.getByText("No chats yet")).toBeInTheDocument();
  });

  it("shows a generic error for unexpected failures", async () => {
    mocked.listChats.mockRejectedValue("boom");
    render(<ChatApp />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong.");
  });

  it("lets you dismiss an error", async () => {
    mocked.listChats.mockRejectedValue(new Error("nope"));
    render(<ChatApp />);
    await userEvent.click(await screen.findByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("sending in a new chat", () => {
  it("creates the chat on the first message and streams the reply", async () => {
    await renderApp([]);
    const created = makeChat({ id: "new", title: "New chat" });
    mocked.createChat.mockResolvedValue(created);
    mocked.sendMessage.mockImplementation(echoReply("new", "Hello"));

    await userEvent.type(input(), "Hello{Enter}");

    expect(mocked.sendMessage).toHaveBeenCalledWith(
      "new",
      "Hello",
      expect.any(Function),
      expect.any(AbortSignal),
    );
    expect(await within(log()).findByText("You said: Hello")).toBeInTheDocument();
    expect(within(log()).getByText("Hello")).toBeInTheDocument();
    const item = within(history()).getByRole("button", { name: "Hello" });
    expect(item).toHaveAttribute("aria-current", "page");
    expect(within(history()).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Hello" })).toBeInTheDocument();
  });

  it("shows the reply as it streams, and blocks sending until done", async () => {
    await renderApp([]);
    mocked.createChat.mockResolvedValue(makeChat({ id: "new" }));
    const finish = deferred();
    let emit!: OnEvent;
    mocked.sendMessage.mockImplementation(async (_id, _content, onEvent) => {
      emit = onEvent;
      await finish.promise;
    });

    await userEvent.type(input(), "Hi{Enter}");
    expect(await screen.findByLabelText("Agent is typing")).toBeInTheDocument();
    expect(log()).toHaveAttribute("aria-busy", "true");

    act(() => emit({ event: "token", data: { delta: "You said: " } }));
    expect(within(log()).getByText("You said:")).toBeInTheDocument();
    expect(screen.getByTestId("cursor")).toBeInTheDocument();
    await userEvent.type(input(), "next");
    expect(screen.getByRole("button", { name: "Send message" })).toBeDisabled();

    await act(async () => finish.resolve());
    expect(screen.queryByTestId("cursor")).not.toBeInTheDocument();
    expect(log()).toHaveAttribute("aria-busy", "false");
    expect(screen.getByRole("button", { name: "Send message" })).toBeEnabled();
  });

  it("puts the text back if the chat can't be created", async () => {
    await renderApp([]);
    mocked.createChat.mockRejectedValue(new Error("Request failed (500)"));

    await userEvent.type(input(), "Hello{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Request failed (500)");
    expect(input()).toHaveValue("Hello");
    expect(within(log()).queryByText("Hello")).not.toBeInTheDocument();
  });
});

describe("existing chats", () => {
  it("opens a chat and shows its messages", async () => {
    await renderApp();
    mocked.listMessages.mockResolvedValue([
      makeMessage({ chat_id: "a", content: "Old question" }),
      makeMessage({ id: "m2", chat_id: "a", role: "assistant", content: "Old answer" }),
    ]);

    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));

    expect(mocked.listMessages).toHaveBeenCalledWith("a");
    expect(await within(log()).findByText("Old answer")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chat A" })).toBeInTheDocument();
  });

  it("doesn't reload when clicking the chat that's already open", async () => {
    await renderApp();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    expect(mocked.listMessages).toHaveBeenCalledTimes(1);
  });

  it("ignores a slow response for a chat you've already left", async () => {
    await renderApp();
    const slow = deferred<ReturnType<typeof makeMessage>[]>();
    mocked.listMessages.mockReturnValueOnce(slow.promise);
    mocked.listMessages.mockResolvedValueOnce([makeMessage({ chat_id: "b", content: "From B" })]);

    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    await userEvent.click(within(history()).getByRole("button", { name: "Chat B" }));
    await within(log()).findByText("From B");
    await act(async () => slow.resolve([makeMessage({ chat_id: "a", content: "From A" })]));

    expect(within(log()).queryByText("From A")).not.toBeInTheDocument();
  });

  it("shows an error if messages fail to load", async () => {
    await renderApp();
    mocked.listMessages.mockRejectedValue(new Error("Chat not found"));
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chat not found");
  });

  it("adds to an existing conversation and moves the chat to the top", async () => {
    await renderApp();
    mocked.listMessages.mockResolvedValue([
      makeMessage({ id: "old", chat_id: "b", content: "Earlier" }),
    ]);
    await userEvent.click(within(history()).getByRole("button", { name: "Chat B" }));
    await within(log()).findByText("Earlier");
    mocked.sendMessage.mockImplementation(echoReply("b", "again", "Chat B"));

    await userEvent.type(input(), "again{Enter}");

    await within(log()).findByText("You said: again");
    expect(within(log()).getByText("Earlier")).toBeInTheDocument();
    const titles = within(history())
      .getAllByRole("listitem")
      .map((li) => li.textContent);
    expect(titles[0]).toContain("Chat B");
    expect(mocked.createChat).not.toHaveBeenCalled();
  });

  it("New chat clears the window and focuses the input", async () => {
    await renderApp();
    mocked.listMessages.mockResolvedValue([makeMessage({ chat_id: "a", content: "Old" })]);
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    await within(log()).findByText("Old");

    await userEvent.click(screen.getByRole("button", { name: "New chat" }));

    expect(within(log()).queryByText("Old")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "What can I help with?" })).toBeInTheDocument();
    expect(input()).toHaveFocus();
  });
});

describe("errors while replying", () => {
  it("shows the agent's error event", async () => {
    await renderApp();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    mocked.sendMessage.mockImplementation(async (_id, _c, onEvent) => {
      onEvent({ event: "user_message", data: makeMessage({ chat_id: "a", content: "hi" }) });
      onEvent({ event: "error", data: { detail: "The agent couldn't reply. Try again." } });
    });

    await userEvent.type(input(), "hi{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("The agent couldn't reply");
    expect(within(log()).getByText("hi")).toBeInTheDocument();
  });

  it("keeps a saved message if the stream breaks afterwards", async () => {
    await renderApp();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    mocked.sendMessage.mockImplementation(async (_id, _c, onEvent) => {
      onEvent({ event: "user_message", data: makeMessage({ chat_id: "a", content: "hi" }) });
      throw new Error("network dropped");
    });

    await userEvent.type(input(), "hi{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("network dropped");
    expect(within(log()).getByText("hi")).toBeInTheDocument();
    expect(input()).toHaveValue("");
  });

  it("removes the message and restores the text if it never reached the server", async () => {
    await renderApp();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    mocked.sendMessage.mockRejectedValue(new api.ApiError("Message is too long", 422));

    await userEvent.type(input(), "hi{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("Message is too long");
    expect(within(log()).queryByText("hi")).not.toBeInTheDocument();
    expect(input()).toHaveValue("hi");
  });

  it("cancels the reply quietly when you switch chats mid-stream", async () => {
    await renderApp();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    let signal!: AbortSignal;
    mocked.sendMessage.mockImplementation(
      (_id, _c, _onEvent, s) =>
        new Promise((_resolve, reject) => {
          signal = s!;
          s!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
        }),
    );

    await userEvent.type(input(), "hi{Enter}");
    await screen.findByLabelText("Agent is typing");
    await userEvent.click(within(history()).getByRole("button", { name: "Chat B" }));

    expect(signal.aborted).toBe(true);
    await waitFor(() => expect(screen.queryByLabelText("Agent is typing")).not.toBeInTheDocument());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Chat B" })).toBeInTheDocument();
  });
});

describe("deleting chats", () => {
  it("does nothing if you cancel the confirmation", async () => {
    await renderApp();
    vi.mocked(window.confirm).mockReturnValue(false);
    await userEvent.click(screen.getByRole("button", { name: "Delete chat: Chat A" }));
    expect(mocked.deleteChat).not.toHaveBeenCalled();
  });

  it("removes another chat without leaving the current one", async () => {
    await renderApp();
    mocked.deleteChat.mockResolvedValue();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat B" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete chat: Chat A" }));
    expect(mocked.deleteChat).toHaveBeenCalledWith("a");
    await waitFor(() =>
      expect(within(history()).queryByRole("button", { name: "Chat A" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("heading", { name: "Chat B" })).toBeInTheDocument();
  });

  it("goes back to a new chat when the open chat is deleted", async () => {
    await renderApp();
    mocked.deleteChat.mockResolvedValue();
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete chat: Chat A" }));
    expect(await screen.findByRole("heading", { name: "New chat" })).toBeInTheDocument();
  });

  it("shows an error if the delete fails", async () => {
    await renderApp();
    mocked.deleteChat.mockRejectedValue(new Error("Chat not found"));
    await userEvent.click(screen.getByRole("button", { name: "Delete chat: Chat A" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Chat not found");
    expect(within(history()).getByRole("button", { name: "Chat A" })).toBeInTheDocument();
  });
});

describe("mobile sidebar", () => {
  it("opens from the menu button and closes with Escape", async () => {
    await renderApp();
    const menu = screen.getByRole("button", { name: "Open sidebar" });
    expect(menu).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(menu);
    expect(menu).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "a" });
    expect(menu).toHaveAttribute("aria-expanded", "true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(menu).toHaveAttribute("aria-expanded", "false");
  });

  it("closes after picking a chat, including the one already open", async () => {
    await renderApp();
    const menu = screen.getByRole("button", { name: "Open sidebar" });
    await userEvent.click(menu);
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    expect(menu).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(menu);
    await userEvent.click(within(history()).getByRole("button", { name: "Chat A" }));
    expect(menu).toHaveAttribute("aria-expanded", "false");
  });

  it("closes from the close button", async () => {
    await renderApp();
    const menu = screen.getByRole("button", { name: "Open sidebar" });
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("button", { name: "Close sidebar" }));
    expect(menu).toHaveAttribute("aria-expanded", "false");
  });
});
