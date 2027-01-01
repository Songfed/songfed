// Starts the mock API and the UI's dev server together. No backend needed.
import { spawn } from "node:child_process";
const env = { ...process.env, MOCK_PORT: "3000", API_ORIGIN: "http://127.0.0.1:3000" };
const run = (cmd, args) => spawn(cmd, args, { stdio: "inherit", env });
const children = [
  run(process.execPath, ["mock/server.ts"]),
  run("pnpm", ["exec", "react-router", "dev"]),
];
const stop = () => children.forEach((c) => c.kill());

children.forEach((c) => c.on("exit", stop));
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
