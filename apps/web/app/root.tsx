import "./styles/index.css";

import { directionOf } from "@app/i18n";
import overpass from "@fontsource-variable/overpass/files/overpass-latin-wght-normal.woff2?url";
import { type ReactNode, useState } from "react";
import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
  type ShouldRevalidateFunctionArgs,
  useLocation,
  useRouteLoaderData,
} from "react-router";

import type { Route } from "./+types/root";
import { ErrorPage } from "./components/shell/error-page";
import { Offline } from "./components/shell/offline";
import { Shell } from "./components/shell/shell";
import { shadesOf } from "./lib/accent";
import { ApiError } from "./lib/api/client";
import { anonymous, serverApi } from "./lib/api/server";
import { isEmbed } from "./lib/embed";
import { useLanguage } from "./lib/i18n";
import { inTheirLanguage } from "./lib/i18n/request.server";
import { isOffline } from "./lib/offline";
import { publicOrigin } from "./lib/origin";
import type { RootData, Theme } from "./lib/session";

const THEME = /(?:^|[;?&]\s*)theme=(light|dark)/;

export const links: Route.LinksFunction = () => [
  { rel: "preload", href: overpass, as: "font", type: "font/woff2", crossOrigin: "anonymous" },
  { rel: "manifest", href: "/site.webmanifest" },
];

export const middleware: Route.MiddlewareFunction[] = [inTheirLanguage];

export async function loader({ request }: Route.LoaderArgs): Promise<RootData> {
  const { pathname, search } = new URL(request.url);
  const embed = isEmbed(pathname);
  const api = serverApi(embed ? anonymous(request) : request);
  // A player on another website looks as that site asked, not as the visitor chose here.
  const cookie = embed ? "" : (request.headers.get("cookie") ?? "");
  const [instance, me] = await Promise.all([
    api.getInstance(),
    // Signed out is a normal state here, not an error.
    embed
      ? null
      : api.getMe().catch((err: unknown) => {
          if (err instanceof ApiError && err.status === 401) {
            return null;
          }

          throw err;
        }),
  ]).catch((err: unknown) => {
    throw err instanceof ApiError ? new Response(err.message, { status: 503 }) : err;
  });

  return {
    instance,
    me,
    theme: (THEME.exec(embed ? search : cookie)?.[1] ?? "system") as Theme,
    hasPlayer: /(?:^|;\s*)player=1/.test(cookie),
    origin: publicOrigin(request),
  };
}

/** Account and instance data only change through actions that revalidate on purpose. */
export const shouldRevalidate = ({ currentUrl, nextUrl }: ShouldRevalidateFunctionArgs) =>
  currentUrl.href === nextUrl.href;

export function Layout({ children }: { children: ReactNode }) {
  const root = useRouteLoaderData<RootData>("root");
  // Later changes go straight to the attribute, so navigation must not overwrite them.
  const [{ theme, hasPlayer }] = useState({ theme: root?.theme, hasPlayer: root?.hasPlayer });
  const language = useLanguage();
  const embed = isEmbed(useLocation().pathname);

  return (
    <html
      lang={language}
      dir={directionOf(language)}
      className={hasPlayer ? "has-player" : undefined}
      data-theme={theme && theme !== "system" ? theme : undefined}
      style={shadesOf(root?.instance.primaryColor)}
      suppressHydrationWarning
    >
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#111010" />
        <link rel="icon" href={root?.instance.logoUrl ?? "/favicon.svg"} />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        {/* Not in frames: it needs storage, which some websites take away from them. */}
        {!embed && <ScrollRestoration />}
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  const language = useLanguage();

  if (isEmbed(useLocation().pathname)) {
    return <Outlet />;
  }

  // A new key draws everything again, so that no text stays in the old language.
  return (
    <Shell key={language}>
      <Outlet />
    </Shell>
  );
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const root = useRouteLoaderData<RootData>("root");

  if (root && isOffline(error)) {
    return (
      <Shell>
        <Offline />
      </Shell>
    );
  }

  if (import.meta.env.DEV && error instanceof Error) {
    console.error(error);
  }

  const page = <ErrorPage status={isRouteErrorResponse(error) ? error.status : 500} />;

  return root ? <Shell>{page}</Shell> : <main id="main">{page}</main>;
}
