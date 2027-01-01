import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { EditablePolicy, Policy, PolicyKind } from "@app/contract";
import { SOURCE_LANGUAGE, translator } from "@app/i18n/node";
import { eq } from "drizzle-orm";
import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

import type { App } from "../app.ts";
import { policies } from "../db/schema/index.ts";
import { notFound } from "../lib/errors.ts";
import { getSettings } from "./settings.ts";

/** One file for each text and language, such as `terms.en.md`. */
const STANDARD_DIR = join(import.meta.dirname, "../../policies");
/** Other processes notice a change after this time. */
const CACHE_SECONDS = 5;

const ownTexts = (app: App) =>
  app.cache.get("policies", CACHE_SECONDS, () => app.db.select().from(policies));

const findOwn = async (app: App, kind: PolicyKind) =>
  (await ownTexts(app)).find((policy) => policy.kind === kind);

/** Terms are a promise between two sides, so there are none until an admin publishes them. */
export const hasTerms = async (app: App) => (await findOwn(app, "terms")) !== undefined;

/** In the server's main language when there is a file for it, with this server's name filled in. */
async function standardText(app: App, kind: PolicyKind) {
  const { name, contactEmail, language } = await getSettings(app);
  const translated = join(STANDARD_DIR, `${kind}.${language}.md`);
  const file = existsSync(translated)
    ? translated
    : join(STANDARD_DIR, `${kind}.${SOURCE_LANGUAGE}.md`);

  const values: Record<string, string> = {
    name,
    domain: app.config.domain,
    contact: contactEmail ?? translator(language)("policy.anAdmin", { site: name }),
  };

  return readFileSync(file, "utf8")
    .trim()
    .replace(/\{\{(\w+)\}\}/g, (braces, key: string) => values[key] ?? braces);
}

/** Markdown to HTML. The page has its own `h1`, so headings in the text start below it. */
function toHtml(markdown: string) {
  return sanitizeHtml(marked.parse(markdown, { async: false }), {
    allowedTags: [
      ...["h2", "h3", "h4", "p", "br", "hr", "a", "em", "strong", "del", "code", "pre"],
      ...["blockquote", "ul", "ol", "li", "table", "thead", "tbody", "tr", "th", "td"],
    ],
    allowedAttributes: { a: ["href"], ol: ["start"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: { h1: "h2", h5: "h4", h6: "h4" },
  });
}

export async function getPolicy(app: App, kind: PolicyKind): Promise<Policy> {
  const own = await findOwn(app, kind);

  if (!own && kind === "terms") {
    throw notFound("page");
  }

  return {
    kind,
    html: toHtml(own?.text ?? (await standardText(app, kind))),
    updatedAt: own?.updatedAt.toISOString() ?? null,
  };
}

export async function getEditablePolicy(app: App, kind: PolicyKind): Promise<EditablePolicy> {
  const own = await findOwn(app, kind);

  return {
    kind,
    text: own?.text ?? (await standardText(app, kind)),
    updatedAt: own?.updatedAt.toISOString() ?? null,
  };
}

export async function setPolicy(app: App, kind: PolicyKind, input: string) {
  // Browsers send forms with Windows line ends.
  const text = input.replaceAll("\r\n", "\n");

  // Saved without a change, the standard privacy policy keeps following updates of the software.
  if (kind === "privacy" && text === (await standardText(app, kind))) {
    return removePolicy(app, kind);
  }

  const values = { text, updatedAt: new Date() };

  await app.db
    .insert(policies)
    .values({ kind, ...values })
    .onConflictDoUpdate({ target: policies.kind, set: values });
  app.cache.delete("policies");

  return getEditablePolicy(app, kind);
}

export async function removePolicy(app: App, kind: PolicyKind) {
  await app.db.delete(policies).where(eq(policies.kind, kind));
  app.cache.delete("policies");

  return getEditablePolicy(app, kind);
}
