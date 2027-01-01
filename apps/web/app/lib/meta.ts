import brand from "@app/brand";
import { t } from "@app/i18n";
import type { MetaDescriptor } from "react-router";

import type { RootData } from "./session";

interface PageMeta {
  title?: string;
  description?: string;
  path?: string;
  image?: string | null;
  type?: string;
  /** Pages that live on another server point search engines there. */
  original?: string | null;
  noindex?: boolean;
  extra?: MetaDescriptor[];
}

const clean = (s: string) => {
  const text = s.replace(/\s+/g, " ").trim();

  return text.length > 200 ? `${text.slice(0, 197)}...` : text;
};

/** What a shared link shows. The wide picture has the project's own name and logo, so a renamed server uses its icon. */
function picture(root: RootData | undefined, own: string | null | undefined, origin: string) {
  const { name = brand.name, logoUrl } = root?.instance ?? {};
  const wide = !own && !logoUrl && name === brand.name;
  const path = own ?? logoUrl ?? (wide ? "/share.png" : "/icon-512.png");

  return { wide, image: new URL(path, origin || "http://localhost").href };
}

export function pageMeta(root: RootData | undefined, m: PageMeta): MetaDescriptor[] {
  const site = root?.instance.name || brand.name;
  const title = m.title ? `${m.title} | ${site}` : `${site}: ${t("home.tagline")}`;
  const description = clean(m.description || root?.instance.description || brand.description);
  const origin = root?.origin ?? "";
  const url = m.path ? origin + m.path : undefined;
  const { image, wide } = picture(root, m.image, origin);
  const canonical = m.original ?? url;

  return [
    { title },
    { name: "description", content: description },
    ...(m.noindex || m.original ? [{ name: "robots", content: "noindex, follow" }] : []),
    ...(canonical ? [{ tagName: "link", rel: "canonical", href: canonical }] : []),
    { property: "og:site_name", content: site },
    { property: "og:title", content: m.title ?? title },
    { property: "og:description", content: description },
    { property: "og:type", content: m.type ?? "website" },
    ...(url ? [{ property: "og:url", content: url }] : []),
    { property: "og:image", content: image },
    { name: "twitter:card", content: wide ? "summary_large_image" : "summary" },
    ...(m.extra ?? []),
  ];
}

/** The root loader's data out of a route's `matches`, for `meta` functions. */
export const rootOf = (matches: readonly unknown[]) =>
  (matches as ({ id: string; loaderData?: unknown } | undefined)[]).find((m) => m?.id === "root")
    ?.loaderData as RootData | undefined;
