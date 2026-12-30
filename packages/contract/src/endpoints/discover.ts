import { z } from "zod";

import * as s from "../schemas/index.ts";
import type { Endpoint } from "./endpoint.ts";
import { listQuery } from "./params.ts";

export const discoverEndpoints = {
  getFeed: {
    method: "GET",
    path: "/feed",
    auth: "required",
    tag: "Discover",
    summary: "Tracks and reposts from you and the accounts you follow",
    query: s.PageQuery,
    response: s.page(s.FeedItem),
  },
  listLatestTracks: {
    method: "GET",
    path: "/tracks/latest",
    auth: "optional",
    tag: "Discover",
    summary: "Newest public tracks",
    query: listQuery,
    response: s.page(s.Track),
  },
  listTrendingTracks: {
    method: "GET",
    path: "/tracks/trending",
    auth: "optional",
    tag: "Discover",
    summary: "Popular tracks of the past days",
    query: listQuery.extend({ days: z.coerce.number().int().min(1).max(90).default(30) }),
    response: s.page(s.Track),
  },
  listTrendingTags: {
    method: "GET",
    path: "/tags/trending",
    auth: "none",
    tag: "Discover",
    summary: "Tags in use, most used first",
    query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) }),
    response: z.object({ items: z.array(z.object({ tag: z.string(), tracks: z.number().int() })) }),
  },
  listSuggestedUsers: {
    method: "GET",
    path: "/users/suggested",
    auth: "optional",
    tag: "Discover",
    summary: "Artists to follow",
    query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(10) }),
    response: z.object({ items: z.array(s.Profile) }),
  },
  search: {
    method: "GET",
    path: "/search",
    auth: "optional",
    tag: "Discover",
    summary: "Search what this server knows. Returns up to `limit` of each type",
    query: z.object({
      q: z.string().trim().min(1).max(200),
      type: z.enum(["all", "tracks", "users", "playlists"]).default("all"),
      limit: z.coerce.number().int().min(1).max(50).default(20),
      offset: z.coerce.number().int().min(0).max(1000).default(0),
    }),
    response: s.SearchResults,
  },
  findRemoteAccount: {
    method: "GET",
    path: "/remote-account",
    auth: "none",
    tag: "Discover",
    summary:
      "Where to send someone with an account on another server, to follow or answer from there",
    query: z.object({ account: z.string().trim().min(3).max(400).describe("`me@other.example`") }),
    response: z.object({
      template: z.string().describe("Put the address of the person or track in place of `{uri}`."),
    }),
  },
  resolve: {
    method: "GET",
    path: "/resolve",
    auth: "required",
    tag: "Discover",
    summary: "Fetch `@user@domain` or a URL from another server. 404 when nothing is there",
    query: z.object({ q: z.string().trim().min(1).max(1000) }),
    response: s.ResolveResult,
  },
} as const satisfies Record<string, Endpoint>;
