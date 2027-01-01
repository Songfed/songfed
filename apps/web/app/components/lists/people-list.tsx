import type { ReactNode } from "react";

import { PeopleGrid } from "~/components/people/people-grid";
import type { Page, User } from "~/lib/api/client";
import { usePages } from "~/lib/use-pages";

import { More } from "./more";
import type { Next } from "./next";

export function PeopleList({
  first,
  next,
  empty,
}: {
  first: Page<User>;
  next: Next<User>;
  empty: ReactNode;
}) {
  const pages = usePages(first, next);

  if (!pages.items.length) {
    return empty;
  }

  return (
    <>
      <PeopleGrid people={pages.items} />
      <More pages={pages} />
    </>
  );
}
