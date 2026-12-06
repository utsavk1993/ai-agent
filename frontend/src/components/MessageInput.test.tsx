import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MessageInput } from "./MessageInput";

function setup(props: Partial<Parameters<typeof MessageInput>[0]> = {}) {
  const onSend = vi.fn<(text: string) => Promise<boolean>>().mockResolvedValue(true);
  render(<MessageInput onSend={onSend} busy={false} maxChars={20} {...props} />);
  return {
    onSend,
    input: screen.getByRole("textbox", { name: "Message" }),
    send: screen.getByRole("button", { name: "Send message" }),
  };
}

describe("MessageInput", () => {
  it("sends trimmed text on Enter and clears the box", async () => {
    const { onSend, input } = setup();
    await userEvent.type(input, "  hello  {Enter}");
    expect(onSend).toHaveBeenCalledWith("hello");
    expect(input).toHaveValue("");
  });

  it("sends with the button", async () => {
    const { onSend, input, send } = setup();
    await userEvent.type(input, "hi");
    await userEvent.click(send);
    expect(onSend).toHaveBeenCalledWith("hi");
  });

  it("adds a new line on Shift+Enter instead of sending", async () => {
    const { onSend, input } = setup();
    await userEvent.type(input, "a{Shift>}{Enter}{/Shift}b");
    expect(input).toHaveValue("a\nb");
    expect(onSend).not.toHaveBeenCalled();
  });

  it("doesn't send while an input method is composing text", () => {
    const { onSend, input } = setup();
    fireEvent.change(input, { target: { value: "こんにちは" } });
    fireEvent.keyDown(input, { key: "Enter", isComposing: true });
    expect(onSend).not.toHaveBeenCalled();
  });

  it("ignores blank messages", async () => {
    const { onSend, input, send } = setup();
    await userEvent.type(input, "   {Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(send).toBeDisabled();
  });

  it("can't send while the agent is replying", async () => {
    const { onSend, input, send } = setup({ busy: true });
    await userEvent.type(input, "hi{Enter}");
    expect(onSend).not.toHaveBeenCalled();
    expect(send).toBeDisabled();
    expect(input).toHaveValue("hi");
  });

  it("puts the text back if sending fails", async () => {
    const onSend = vi.fn().mockResolvedValue(false);
    const { input } = setup({ onSend });
    await userEvent.type(input, "retry me{Enter}");
    expect(input).toHaveValue("retry me");
  });

  it("shows a counter near the limit and blocks messages over it", () => {
    const { input, send } = setup();
    fireEvent.change(input, { target: { value: "x".repeat(19) } });
    expect(screen.getByText("19 / 20")).not.toHaveClass("text-red-600");
    expect(send).toBeEnabled();

    fireEvent.change(input, { target: { value: "x".repeat(21) } });
    expect(screen.getByText("21 / 20")).toHaveClass("text-red-600");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(send).toBeDisabled();
  });

  it("hides the counter well under the limit", () => {
    const { input } = setup();
    fireEvent.change(input, { target: { value: "short" } });
    expect(screen.queryByText(/\/ 20/)).not.toBeInTheDocument();
  });
});
