import sanitizeHtml from "sanitize-html";

export const isUuid = (value: string | undefined): value is string =>
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value ?? "");

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** Plain text to paragraphs, with links for URLs. */
export function textToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .filter(Boolean)
    .map((paragraph) => {
      const parts = paragraph.split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/g);
      const html = parts.map((part, i) =>
        i % 2 === 1
          ? `<a href="${escapeHtml(part)}" rel="nofollow noopener noreferrer" target="_blank">${escapeHtml(part.replace(/^https?:\/\//, ""))}</a>`
          : escapeHtml(part).replaceAll("\n", "<br>"),
      );

      return `<p>${html.join("")}</p>`;
    })
    .join("");
}

/** Makes HTML from other servers safe to render. */
export function cleanHtml(html: string): string {
  return sanitizeHtml(html.slice(0, 100_000), {
    allowedTags: [
      "p",
      "br",
      "a",
      "span",
      "em",
      "strong",
      "b",
      "i",
      "u",
      "s",
      "del",
      "code",
      "pre",
      "blockquote",
      "ul",
      "ol",
      "li",
    ],
    allowedAttributes: { a: ["href", "rel", "target"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => ({
        tagName,
        attribs: {
          ...(attribs.href ? { href: attribs.href } : {}),
          rel: "nofollow noopener noreferrer",
          target: "_blank",
        },
      }),
    },
  });
}

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  "#39": "'",
  nbsp: " ",
};

/** HTML to plain text, keeping line breaks. */
export function htmlToText(html: string): string {
  const withBreaks = html
    .slice(0, 100_000)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|blockquote|h[1-6])>/gi, "\n\n");

  return sanitizeHtml(withBreaks, { allowedTags: [], allowedAttributes: {} })
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name] ?? "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A URL part made from a title. Keeps letters of every script; may be empty. */
export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/([a-z])[\u0300-\u036f]+/gi, "$1") // é to e, but keep й whole
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .slice(0, 80)
    .replace(/^-+|-+$/g, "");
}

export function normalizeTag(tag: string): string | null {
  const clean = tag.trim().replace(/^#/, "").toLowerCase();

  return /^[\p{L}\p{N}_]{1,50}$/u.test(clean) ? clean : null;
}

export function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const [h, m, s] = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  const pad = (n: number) => String(n).padStart(2, "0");

  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** Like decodeURIComponent, but a broken escape stays as it is instead of throwing. */
export function decodePath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** An http(s) URL as a string, or null. */
export function httpUrl(value: string | URL | null | undefined): string | null {
  if (!value) {
    return null;
  }

  try {
    const url = new URL(value);

    return url.protocol === "https:" || url.protocol === "http:" ? url.href.slice(0, 2000) : null;
  } catch {
    return null;
  }
}
