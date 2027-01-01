import { type Activity, type Recipient, Undo } from "@fedify/vocab";

import type { UserRow } from "../../present/index.ts";
import type { Ctx } from "../objects.ts";

/*
 * Outgoing activities. Every function returns at once: Fedify queues the
 * delivery in PostgreSQL and retries it. Only remote people get anything.
 */

export type Remote = Pick<UserRow, "id" | "apId" | "inbox" | "sharedInbox">;

export function toRecipients(people: Remote[]): Recipient[] {
  const unique = new Map(people.map((person) => [person.id, person]));

  return [...unique.values()].flatMap(({ apId, inbox, sharedInbox }) =>
    apId && inbox
      ? [
          {
            id: new URL(apId),
            inboxId: new URL(inbox),
            endpoints: { sharedInbox: sharedInbox ? new URL(sharedInbox) : null },
          },
        ]
      : [],
  );
}

export async function send(
  ctx: Ctx,
  senderId: string,
  people: Remote[],
  activity: Activity,
  orderingKey?: string,
) {
  const recipients = toRecipients(people);

  if (recipients.length === 0) {
    return;
  }

  await ctx.sendActivity({ identifier: senderId }, recipients, activity, {
    preferSharedInbox: true,
    orderingKey,
  });
}

/** To one person's own inbox. Funkwhale loses a Follow that comes to the shared one. */
export async function sendTo(
  ctx: Ctx,
  senderId: string,
  person: Remote,
  activity: Activity,
  orderingKey: string,
) {
  await ctx.sendActivity({ identifier: senderId }, toRecipients([person]), activity, {
    orderingKey,
  });
}

export const fragment = (base: URL, name: string) => new URL(`#${name}`, base);
export const pairKey = (a: string, b: string) => `${a}:${b}`;

/** Takes an activity back. It goes to the same people. */
export const undo = (activity: Activity) =>
  new Undo({
    id: new URL(`${activity.id?.href}/undo`),
    actor: activity.actorId,
    object: activity,
    tos: activity.toIds,
    ccs: activity.ccIds,
  });
