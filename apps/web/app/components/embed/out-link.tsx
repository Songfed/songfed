import type { AnchorHTMLAttributes } from "react";

/** From the player on another website to a page here, in a new tab. */
export const OutLink = ({
  to,
  ...rest
}: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
  <a {...rest} href={to} target="_blank" rel="noopener" />
);
