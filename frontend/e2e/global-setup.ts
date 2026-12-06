/** Start every run with no chats in the E2E database. */
export default async function globalSetup() {
  const api = "http://localhost:8101";
  const chats = (await (await fetch(`${api}/chats`)).json()) as { id: string }[];
  await Promise.all(chats.map((chat) => fetch(`${api}/chats/${chat.id}`, { method: "DELETE" })));
}
