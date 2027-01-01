import type { EditablePolicy, Policy, PolicyKind } from "@app/contract";

import type { Context, Handlers } from "../context.ts";
import { missing } from "../errors.ts";
import { db } from "../state.ts";

const standard = (kind: PolicyKind) =>
  kind === "privacy"
    ? "The Loft stores what you publish.\n\n## Cookies\n\nOnly those it needs."
    : "These are the rules of The Loft.\n\n## Your music stays yours\n\nYou keep all rights.";

const kindOf = (c: Context) => c.params.kind as PolicyKind;

const editable = (kind: PolicyKind): EditablePolicy => ({
  kind,
  ...(db.policies.get(kind) ?? { text: standard(kind), updatedAt: null }),
});

/** Only headings and paragraphs. The real server knows Markdown. */
const toHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((part) => (part.startsWith("## ") ? `<h2>${part.slice(3)}</h2>` : `<p>${part}</p>`))
    .join("");

export const policiesHandlers: Handlers = {
  getPolicy: (c): Policy => {
    const kind = kindOf(c);

    if (kind === "terms" && !db.policies.has(kind)) {
      throw missing("That page");
    }

    const { text, updatedAt } = editable(kind);

    return { kind, html: toHtml(text), updatedAt };
  },
  adminGetPolicy: (c) => editable(kindOf(c)),
  adminSetPolicy: (c) => {
    const { text } = c.body as { text: string };

    db.policies.set(kindOf(c), { text, updatedAt: new Date().toISOString() });

    return editable(kindOf(c));
  },
  adminDeletePolicy: (c) => {
    db.policies.delete(kindOf(c));

    return editable(kindOf(c));
  },
};
