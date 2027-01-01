import { chmodSync } from "node:fs";

import ffmpeg from "@ffmpeg-installer/ffmpeg";
import ffprobe from "@ffprobe-installer/ffprobe";
import { defineConfig } from "vitest/config";

for (const { path } of [ffmpeg, ffprobe]) {
  chmodSync(path, 0o755);
}

export default defineConfig({
  test: {
    globalSetup: "./test/global-setup.ts",
    include: ["test/**/*.test.ts"],
    testTimeout: 40_000,
    hookTimeout: 60_000,
    maxWorkers: 3,
    env: {
      FFMPEG_PATH: process.env.FFMPEG_PATH ?? ffmpeg.path,
      FFPROBE_PATH: process.env.FFPROBE_PATH ?? ffprobe.path,
    },
  },
});
