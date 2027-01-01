import type { Instance, TeamMember } from "@app/contract";

import { type Handlers, storeFile } from "../context.ts";
import { publicUser } from "../data/people.ts";
import { HOST } from "../data/shared.ts";
import { db } from "../state.ts";

const instance = (): Instance => ({
  name: process.env.MOCK_NAME ?? "The Loft",
  description:
    "A small server for people who make things that make noise. Everyone on it knows at least one other person on it.",
  logoUrl: null,
  primaryColor: null,
  showName: true,
  language: "en",
  domain: HOST,
  version: "mock",
  contactEmail: "ada@loft.example",
  registrationOpen: !db.closed,
  hasTerms: db.policies.has("terms"),
  emailEnabled: true,
  limits: {
    audioBytes: 500 * 1024 ** 2,
    imageBytes: 10 * 1024 ** 2,
    audioTypes: ["audio/*", ".flac", ".opus"],
    imageTypes: ["image/jpeg", "image/png", "image/webp", "image/svg+xml"],
    trackDurationSeconds: 3 * 3600,
  },
  stats: { users: 214, tracks: db.tracks.length, knownServers: 37 },
  ...db.settings,
});

/** The server itself, and what its admin can change about it. */
export const settingsHandlers: Handlers = {
  getInstance: instance,
  adminUpdateSettings: (c) => {
    Object.assign(db.settings, c.body);

    return instance();
  },
  adminSetLogo: (c) => {
    db.settings.logoUrl = storeFile(c);

    return instance();
  },
  adminDeleteLogo: () => {
    db.settings.logoUrl = null;

    return instance();
  },
  adminListTeam: () => ({
    items: [...db.me.values()]
      .filter((account) => account.role !== "user")
      .map((account) => ({ user: publicUser(account), role: account.role as TeamMember["role"] })),
  }),
};
