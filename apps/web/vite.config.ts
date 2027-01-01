import { fileURLToPath } from "node:url";

import { endpoints } from "@app/contract";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig, type Plugin } from "vite";

/** What the browser sends along: a file, JSON or nothing. */
const sends = (endpoint: object) => {
  if ("upload" in endpoint) {
    return "file";
  }

  return "body" in endpoint ? "json" : "";
};

/**
 * The contract's endpoint table carries every zod schema. The browser needs only the
 * method and path of each endpoint, so this ships those and leaves zod on the server.
 */
function endpointTable(): Plugin {
  const id = "virtual:endpoints";

  return {
    name: "endpoint-table",
    resolveId: (source) => (source === id ? `\0${id}` : undefined),
    load: (source) => {
      if (source !== `\0${id}`) {
        return;
      }

      const table = Object.fromEntries(
        Object.entries(endpoints).map(([name, e]) => [name, [e.method, e.path, sends(e)]]),
      );

      return `export default ${JSON.stringify(table)}`;
    },
  };
}

const api = process.env.API_ORIGIN ?? "http://127.0.0.1:3000";
const port = Number(process.env.PORT ?? 3001);

export default defineConfig(({ mode }) => ({
  plugins: [endpointTable(), mode === "test" ? null : reactRouter()],
  resolve: { alias: { "~": fileURLToPath(new URL("./app", import.meta.url)) } },
  ssr: {
    noExternal: ["@app/contract", "@app/brand", "@app/i18n", "@phosphor-icons/react"],
  },
  server: {
    host: process.env.HOST ?? "127.0.0.1",
    port,
    strictPort: true,
    // The backend is the front door and does not proxy websockets, so HMR has its own port.
    hmr: { port: Number(process.env.HMR_PORT ?? 3002), host: "127.0.0.1", protocol: "ws" },
    // Lets this server also be opened directly.
    proxy: Object.fromEntries(
      ["/api", "/media"].map((p) => [p, { target: api, changeOrigin: false }]),
    ),
  },
  test: { environment: "jsdom", include: ["tests/**/*.test.{ts,tsx}"] },
}));
