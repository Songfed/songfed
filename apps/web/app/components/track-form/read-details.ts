import type { License, Track, TrackUpdate, Visibility } from "~/lib/api/client";
import { parseTags } from "~/lib/parse-tags";

/** What was filled in, in the shape the API takes. */
export function readDetails(form: HTMLFormElement, track: Track | null): TrackUpdate {
  const data = new FormData(form);
  const text = (name: string) => String(data.get(name) ?? "").trim();
  const slug = text("slug");

  return {
    title: text("title"),
    description: text("description"),
    genre: text("genre") || null,
    tags: parseTags(text("tags")),
    license: text("license") as License,
    visibility: text("visibility") as Visibility,
    downloadable: data.get("downloadable") === "on",
    ...(track && slug && slug !== track.slug ? { slug } : {}),
  };
}
