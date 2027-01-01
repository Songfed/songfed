/** Builds the app with a pretend second language, tests switching to it, and cleans up. */
import { spawnSync } from "node:child_process";

const run = (...args) =>
  spawnSync("pnpm", args, {
    stdio: "inherit",
    env: { ...process.env, TEST_LANGUAGES: "1" },
  }).status === 0;

const ok = run("--filter", "@app/i18n", "pseudo") && run("build") && run("test:e2e", "languages");

run("--filter", "@app/i18n", "pseudo", "--remove");
const cleaned = run("build");

process.exit(ok && cleaned ? 0 : 1);
