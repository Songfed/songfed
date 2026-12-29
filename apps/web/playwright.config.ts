import { defineConfig } from "@playwright/test";

// Build first: `pnpm build && pnpm test:e2e`. Every worker runs its own mock API and web server.
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  timeout: 30_000,
  expect: { timeout: 6_000 },
  reporter: "list",
  use: {
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 860 },
  },
  // Only Chromium by default. `PW_BROWSERS=firefox,webkit` picks others.
  projects: [
    {
      name: "chromium",
      use: {
        channel: process.env.PW_CHANNEL || undefined,
        launchOptions: { args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] },
      },
    },
    {
      name: "firefox",
      use: {
        browserName: "firefox" as const,
        launchOptions: {
          firefoxUserPrefs: { "media.autoplay.default": 0, "media.volume_scale": "0" },
        },
      },
    },
    { name: "webkit", use: { browserName: "webkit" as const } },
  ].filter(({ name }) => (process.env.PW_BROWSERS ?? "chromium").split(",").includes(name)),
});
