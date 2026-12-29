import brand from "./brand.json" with { type: "json" };

/** The one place that holds the project's name. Edit brand.json to rename it. */
export type Brand = {
  /** Display name. */
  name: string;
  /** Lowercase, hyphenated. Used in NodeInfo, the User-Agent and cookie names. */
  slug: string;
  tagline: string;
  description: string;
  /** Greets visitors on a server that has no description of its own. */
  welcome: string;
  repositoryUrl: string;
  websiteUrl: string;
};

export default brand as Brand;
