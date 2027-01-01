import { writeFileSync } from "node:fs";

import brand from "@app/brand";

import { buildOpenApi } from "./openapi.ts";

const document = buildOpenApi({
  title: `${brand.name} API`,
  description: brand.description,
  version: "1.0.0",
});

writeFileSync(
  new URL("../openapi.json", import.meta.url),
  `${JSON.stringify(document, null, 2)}\n`,
);
