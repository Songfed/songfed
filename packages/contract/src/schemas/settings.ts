import { z } from "zod";

import { text } from "../text.ts";
import { User } from "./users.ts";

/** What an admin can change about the whole server. */
export const InstanceSettings = z.object({
  name: z
    .string()
    .trim()
    .min(1, text("errors.serverName"))
    .max(40)
    .regex(/^[^\p{Cc}]*$/u, text("errors.singleLine")),
  description: z.string().trim().max(500),
  contactEmail: z.email(text("errors.validEmail")).max(254).nullable(),
  language: z
    .string()
    .max(35)
    .describe("The code of one of the server's language files, such as `en`."),
  primaryColor: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^#[0-9a-f]{6}$/, text("errors.badColor"))
    .nullable()
    .describe("Such as `#ff4a1c`. null means the standard colour."),
  showName: z.boolean().describe("Whether the top bar shows the server's name next to the logo."),
  registrationOpen: z.boolean(),
});

export const TeamMember = z.object({ user: User, role: z.enum(["moderator", "admin"]) });

export type InstanceSettings = z.infer<typeof InstanceSettings>;
export type TeamMember = z.infer<typeof TeamMember>;
