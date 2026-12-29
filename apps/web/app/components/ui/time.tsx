import { ago } from "~/lib/format";

export const Time = ({ iso }: { iso: string }) => (
  <time dateTime={iso} title={`${iso.slice(0, 16).replace("T", " ")} UTC`} suppressHydrationWarning>
    {ago(iso)}
  </time>
);
