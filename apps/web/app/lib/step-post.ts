const headerHeight = () => document.querySelector(".top")?.clientHeight ?? 0;

/** The post to go to: next to the focused one, or else counted from the first one in view. */
function target(posts: HTMLElement[], by: 1 | -1) {
  const focused = posts.findIndex((p) => p.contains(document.activeElement));

  if (focused >= 0) {
    return posts[focused + by];
  }

  const top = headerHeight() + 8;
  const inView = posts.findIndex((p) => p.getBoundingClientRect().bottom > top);

  return posts[by === 1 ? Math.max(0, inView) : inView - 1];
}

/** Moves the keyboard to the title of the next or previous post. False on pages without posts. */
export function stepPost(by: 1 | -1) {
  const posts = [...document.querySelectorAll<HTMLElement>("main .post")];

  if (!posts.length) {
    return false;
  }

  const post = target(posts, by);

  if (!post) {
    return true;
  }

  post.querySelector<HTMLElement>(".post-title a")?.focus({ preventScroll: true });
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  post.scrollIntoView({ block: "start", behavior: calm ? "auto" : "smooth" });

  return true;
}
