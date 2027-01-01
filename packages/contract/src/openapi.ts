import { z } from "zod";

import { API_PREFIX, type Auth, type Endpoint, endpoints } from "./endpoints/index.ts";
import * as schemas from "./schemas/index.ts";

const named = {
  ApiError: schemas.ApiError,
  User: schemas.User,
  Profile: schemas.Profile,
  Me: schemas.Me,
  Track: schemas.Track,
  FeedItem: schemas.FeedItem,
  HistoryItem: schemas.HistoryItem,
  Comment: schemas.Comment,
  Playlist: schemas.Playlist,
  PlaylistDetail: schemas.PlaylistDetail,
  Notification: schemas.Notification,
  SearchResults: schemas.SearchResults,
  ResolveResult: schemas.ResolveResult,
  Instance: schemas.Instance,
  Report: schemas.Report,
  DomainBlock: schemas.DomainBlock,
};

type Json = Record<string, unknown>;

export function buildOpenApi(info: {
  title: string;
  description: string;
  version: string;
  serverUrl?: string;
}) {
  const registry = z.registry<{ id: string }>();

  for (const [name, schema] of Object.entries(named)) {
    registry.add(schema, { id: name });
  }

  const uri = (name: string) => `#/components/schemas/${name}`;
  const components = z.toJSONSchema(registry, { uri, io: "output" }).schemas as Record<
    string,
    Json
  >;

  for (const schema of Object.values(components)) {
    delete schema.$id;
    delete schema.$schema;
  }

  // Schemas nested in an anonymous response are inlined by z.toJSONSchema as
  // $defs; point them at the shared components instead.
  const toJson = (schema: z.ZodType, io: "input" | "output"): Json => {
    for (const [name, known] of Object.entries(named)) {
      if (schema === known) {
        return { $ref: uri(name) };
      }
    }

    const json = z.toJSONSchema(schema, { io, metadata: registry as never }) as Json;

    delete json.$schema;
    delete json.$defs;

    return JSON.parse(JSON.stringify(json).replaceAll("#/$defs/", "#/components/schemas/"));
  };
  const parameters = (schema: z.ZodObject | undefined, location: "path" | "query") => {
    if (!schema) {
      return [];
    }

    const json = toJson(schema, "input") as {
      properties: Record<string, Json>;
      required?: string[];
    };

    return Object.entries(json.properties).map(([name, property]) => ({
      name,
      in: location,
      required: location === "path" || (json.required ?? []).includes(name),
      description: property.description,
      schema: property,
    }));
  };

  const requestBody = (endpoint: Endpoint) => {
    if (endpoint.upload) {
      const file = { schema: { type: "string", format: "binary" } };

      return { required: true, content: { [`${endpoint.upload}/*`]: file } };
    }

    if (!endpoint.body) {
      return undefined;
    }

    const schema = toJson(endpoint.body, "input");

    return { required: true, content: { "application/json": { schema } } };
  };

  /** An empty object means that signing in is optional. */
  const security = (auth: Auth) => {
    if (auth === "none") {
      return [];
    }

    return auth === "optional" ? [{}, { session: [] }] : [{ session: [] }];
  };

  const paths: Record<string, Json> = {};

  for (const [operationId, endpoint] of Object.entries(endpoints) as [string, Endpoint][]) {
    const path = API_PREFIX + endpoint.path.replace(/:(\w+)/g, "{$1}");

    paths[path] ??= {};
    paths[path][endpoint.method.toLowerCase()] = {
      operationId,
      tags: [endpoint.tag],
      summary: endpoint.summary,
      security: security(endpoint.auth),
      parameters: [...parameters(endpoint.params, "path"), ...parameters(endpoint.query, "query")],
      requestBody: requestBody(endpoint),
      responses: {
        ...(endpoint.response
          ? {
              [endpoint.status ?? 200]: {
                description: "OK",
                content: { "application/json": { schema: toJson(endpoint.response, "output") } },
              },
            }
          : { 204: { description: "Done" } }),
        default: {
          description: "Error",
          content: { "application/json": { schema: { $ref: uri("ApiError") } } },
        },
      },
    };
  }

  return {
    openapi: "3.1.0",
    info: { title: info.title, description: info.description, version: info.version },
    servers: [{ url: info.serverUrl ?? "/" }],
    paths,
    components: {
      schemas: components,
      securitySchemes: { session: { type: "apiKey", in: "cookie", name: "session" } },
    },
  };
}
