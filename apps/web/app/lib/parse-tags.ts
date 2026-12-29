export const parseTags = (s: string) => [
  ...new Set(
    s
      .split(/[\s,]+/)
      .map((t) => t.replace(/^#/, "").replace(/-/g, "_").toLowerCase())
      .filter(Boolean),
  ),
];
