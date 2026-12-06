/** Where the FastAPI backend runs. Set NEXT_PUBLIC_API_URL to change it. */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8100";

/** Must match MAX_MESSAGE_CHARS on the backend. */
export const MAX_MESSAGE_CHARS = 4000;
