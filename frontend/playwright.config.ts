import { defineConfig, devices } from "@playwright/test";

// E2E tests run their own backend (port 8101, database agent_e2e) and a
// production build of the frontend (port 3101), separate from your dev servers.
const API_PORT = 8101;
const WEB_PORT = 3101;
const API_URL = `http://localhost:${API_PORT}`;
const DATABASE_URL = "postgresql+asyncpg://agent:agent@localhost:5440/agent_e2e";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: `uv run alembic upgrade head && uv run uvicorn app.main:app --port ${API_PORT}`,
      cwd: "../backend",
      url: `${API_URL}/health`,
      env: {
        DATABASE_URL,
        CORS_ORIGINS: `["http://localhost:${WEB_PORT}"]`,
      },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `pnpm build && pnpm next start --port ${WEB_PORT}`,
      url: `http://localhost:${WEB_PORT}`,
      env: { NEXT_PUBLIC_API_URL: API_URL },
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
