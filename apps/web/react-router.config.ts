import type { Config } from "@react-router/dev/config";

export default {
  ssr: true,
  // Send the list of routes with the first page. Asking for it later fails
  // when someone leaves the page in that moment, and after an update.
  routeDiscovery: { mode: "initial" },
} satisfies Config;
