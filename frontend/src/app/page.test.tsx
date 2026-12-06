import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import Page from "./page";

vi.mock("@/lib/api", () => ({ listChats: vi.fn().mockResolvedValue([]) }));

it("renders the chat app", async () => {
  render(<Page />);
  expect(await screen.findByText("No chats yet")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Message" })).toBeInTheDocument();
});
