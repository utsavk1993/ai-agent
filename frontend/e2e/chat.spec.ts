import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const unique = (label: string) => `${label} ${Math.random().toString(36).slice(2, 8)}`;

async function openSidebarOnMobile(page: Page) {
  const menu = page.getByRole("button", { name: "Open sidebar" });
  if (await menu.isVisible()) await menu.click();
}

async function sendMessage(page: Page, text: string) {
  await page.getByRole("textbox", { name: "Message" }).fill(text);
  await page.getByRole("textbox", { name: "Message" }).press("Enter");
}

test("sends a message, streams the echo, and keeps it after a reload", async ({ page }) => {
  const text = unique("Hello agent");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();

  await sendMessage(page, text);

  const log = page.getByRole("log", { name: "Messages" });
  // The user bubble reads "You: <text>" to screen readers.
  await expect(log.getByText(`You: ${text}`, { exact: true })).toBeVisible();
  await expect(log.getByText(`You said: ${text}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: text })).toBeVisible();

  await page.reload();
  await openSidebarOnMobile(page);
  await page.getByRole("button", { name: text, exact: true }).click();
  await expect(log.getByText(`You said: ${text}`)).toBeVisible();
});

test("shows the reply while it streams", async ({ page }) => {
  await page.goto("/");
  await sendMessage(page, "one two three four five six seven eight nine ten");
  // The reply arrives word by word, so the log is busy before it's complete.
  await expect(page.getByRole("log", { name: "Messages" })).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("log", { name: "Messages" })).toHaveAttribute("aria-busy", "false");
  await expect(
    page.getByText("You said: one two three four five six seven eight nine ten"),
  ).toBeVisible();
});

test("deletes a chat", async ({ page }) => {
  const text = unique("Delete me");
  await page.goto("/");
  await sendMessage(page, text);
  await expect(page.getByText(`You said: ${text}`)).toBeVisible();

  await openSidebarOnMobile(page);
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: `Delete chat: ${text}` }).click();

  await expect(page.getByRole("button", { name: text, exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "New chat" })).toBeVisible();
});

test("starts a new chat while keeping the old one", async ({ page }) => {
  const first = unique("First");
  const second = unique("Second");
  await page.goto("/");
  await sendMessage(page, first);
  await expect(page.getByText(`You said: ${first}`)).toBeVisible();

  await openSidebarOnMobile(page);
  await page.getByRole("button", { name: "New chat" }).click();
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  await sendMessage(page, second);
  await expect(page.getByText(`You said: ${second}`)).toBeVisible();

  await openSidebarOnMobile(page);
  await page.getByRole("button", { name: first, exact: true }).click();
  await expect(page.getByText(`You said: ${first}`)).toBeVisible();
  await expect(page.getByText(`You said: ${second}`)).toHaveCount(0);
});

test("has no accessibility violations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "What can I help with?" })).toBeVisible();
  const empty = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(empty.violations).toEqual([]);

  await sendMessage(page, unique("Accessibility check"));
  await expect(page.getByRole("log", { name: "Messages" })).toHaveAttribute("aria-busy", "false");
  await openSidebarOnMobile(page);
  const conversation = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(conversation.violations).toEqual([]);
});
