// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeChat, makeMessage } from "@/test/fixtures";
import { ApiError, createChat, deleteChat, listChats, listMessages, sendMessage } from "./api";
import type { StreamEvent } from "./types";

const fetchMock = vi.fn<typeof fetch>();
vi.stubGlobal("fetch", fetchMock);

afterEach(() => fetchMock.mockReset());

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function streamResponse(chunks: string[]) {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream" } });
}

describe("chat endpoints", () => {
  it("lists chats", async () => {
    const chats = [makeChat()];
    fetchMock.mockResolvedValueOnce(jsonResponse(chats));
    await expect(listChats()).resolves.toEqual(chats);
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8100/chats", undefined);
  });

  it("creates a chat", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(makeChat(), 201));
    await expect(createChat()).resolves.toEqual(makeChat());
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "POST", body: "{}" });
  });

  it("deletes a chat", async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    await expect(deleteChat("chat-1")).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith("http://localhost:8100/chats/chat-1", {
      method: "DELETE",
    });
  });

  it("lists messages", async () => {
    const messages = [makeMessage()];
    fetchMock.mockResolvedValueOnce(jsonResponse(messages));
    await expect(listMessages("chat-1")).resolves.toEqual(messages);
  });
});

describe("errors", () => {
  it("explains when the backend can't be reached", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    const error = await listChats().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 0,
      message: "Can't reach the backend at http://localhost:8100. Is it running?",
    });
  });

  it("passes on the backend's error message", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: "Chat not found" }, 404));
    await expect(listMessages("nope")).rejects.toMatchObject({
      status: 404,
      message: "Chat not found",
    });
  });

  it("falls back to the status code for validation errors", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: [{ msg: "bad" }] }, 422));
    await expect(createChat()).rejects.toThrow("Request failed (422)");
  });

  it("falls back to the status code when the body isn't JSON", async () => {
    fetchMock.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    await expect(deleteChat("chat-1")).rejects.toThrow("Request failed (500)");
  });
});

describe("sendMessage", () => {
  it("streams events in order, even when chunks split an event", async () => {
    const user = makeMessage();
    const reply = makeMessage({ id: "msg-2", role: "assistant", content: "You said: Hello" });
    fetchMock.mockResolvedValueOnce(
      streamResponse([
        `event: user_message\ndata: ${JSON.stringify(user)}\n\nevent: tok`,
        'en\ndata: {"delta":"You said: "}\n\nevent: token\ndata: {"delta":"Hello"}\n\n',
        `event: assistant_message\ndata: ${JSON.stringify(reply)}\n\n`,
      ]),
    );
    const events: StreamEvent[] = [];

    await sendMessage("chat-1", "Hello", (e) => events.push(e));

    expect(events).toEqual([
      { event: "user_message", data: user },
      { event: "token", data: { delta: "You said: " } },
      { event: "token", data: { delta: "Hello" } },
      { event: "assistant_message", data: reply },
    ]);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ content: "Hello" }),
    });
  });

  it("rethrows the abort error when the request is cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    const abortError = new DOMException("aborted", "AbortError");
    fetchMock.mockRejectedValueOnce(abortError);
    await expect(sendMessage("chat-1", "hi", () => {}, controller.signal)).rejects.toBe(abortError);
  });

  it("reports an unreachable backend when not cancelled", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(
      sendMessage("chat-1", "hi", () => {}, new AbortController().signal),
    ).rejects.toBeInstanceOf(ApiError);
  });
});
