/** A profile and its tabs, but not the tracks below it, which share its address. */
export const isProfile = (path: string, pathname: string) =>
  pathname === path ||
  (pathname.startsWith(`${path}/`) &&
    /^(tracks|sets|reposts|likes|followers|following)$/.test(pathname.slice(path.length + 1)));
