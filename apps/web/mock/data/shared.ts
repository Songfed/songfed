/** Everything here is invented for development. No real people, tracks or numbers. */
export const HOST = process.env.MOCK_DOMAIN ?? "loft.example";
/** Fixed ids, so links in tests keep working. `kind` is a number for each kind of thing. */
export const uid = (kind: number, n: number) =>
  `0000000${kind}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
export const now = Date.now();
export const iso = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString();
export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const html = (s: string) =>
  s
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p>${esc(p)
          .replace(
            /https?:\/\/[^\s<]+/g,
            (u) =>
              `<a href="${u}" rel="nofollow noopener noreferrer" target="_blank">${u.replace(/^https?:\/\//, "")}</a>`,
          )
          .replace(/\n/g, "<br>")}</p>`,
    )
    .join("");

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "track";
