import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MessageBubble } from "./MessageBubble";

describe("MessageBubble", () => {
  it("labels user messages for screen readers", () => {
    render(<MessageBubble role="user" content="Hi there" />);
    expect(screen.getByText("You:")).toBeInTheDocument();
    expect(screen.getByText("Hi there")).toBeInTheDocument();
  });

  it("shows a finished agent message without a cursor", () => {
    render(<MessageBubble role="assistant" content="Done" />);
    expect(screen.getByText("Agent:")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.queryByTestId("cursor")).not.toBeInTheDocument();
  });

  it("shows typing dots before the first token", () => {
    render(<MessageBubble role="assistant" content="" streaming />);
    expect(screen.getByLabelText("Agent is typing")).toBeInTheDocument();
    expect(screen.queryByTestId("cursor")).not.toBeInTheDocument();
  });

  it("shows a cursor while text streams in", () => {
    render(<MessageBubble role="assistant" content="Hel" streaming />);
    expect(screen.getByText("Hel")).toBeInTheDocument();
    expect(screen.getByTestId("cursor")).toBeInTheDocument();
    expect(screen.queryByTestId("typing")).not.toBeInTheDocument();
  });
});
