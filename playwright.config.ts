import { defineConfig, devices } from "@playwright/test";

// E2E_PORT lets a run use another port when 3100 is busy.
const port = process.env.E2E_PORT ?? "3100";
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: url },
  // Mobile and tablet layouts are out of scope for this build: desktop only.
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- --port ${port}`,
    url,
    // E2E_REUSE=1 uses a server already running on the port, to rerun tests without a rebuild.
    reuseExistingServer: Boolean(process.env.E2E_REUSE),
    timeout: 180_000,
  },
});
