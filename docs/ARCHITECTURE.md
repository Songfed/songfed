# Architecture

```
packages/brand      The project's name, in brand.json. Nothing else may hard-code it.
packages/contract   The API as zod schemas and a typed endpoint table. Source of the typed
                    client, openapi.json and the server's request validation.
apps/server         TypeScript backend: API, ActivityPub, media, background jobs.
apps/web            Web UI (React Router, server rendered). Talks to the API over HTTP only.
docs                Documentation.
```

## One origin

The server is the front door on port 3000. It answers these paths itself and passes
everything else to the web UI (`WEB_ORIGIN`, by default `http://127.0.0.1:3001`):

| Path                                      | What                                                 |
| ----------------------------------------- | ---------------------------------------------------- |
| `/api/v1/*`                               | JSON API                                             |
| `/api/openapi.json`                       | OpenAPI document                                     |
| `/media/*`                                | Audio and images, with Range support                 |
| `/ap/*`                                   | ActivityPub actors, objects, inboxes and collections |
| `/@…/feed.xml`, `/@…/sets/…/feed.xml`     | RSS feeds with audio                                 |
| `/.well-known/*`, `/nodeinfo/*`           | WebFinger and NodeInfo                               |
| `/healthz`, `/readyz`                     | Health checks                                        |
| `/@…` with an ActivityPub `Accept` header | Redirects to the matching `/ap/` object              |

So the browser always uses same-origin URLs, and cookies need no CORS. While rendering on the
server, the web UI calls `API_ORIGIN` (by default `http://127.0.0.1:3000`) and forwards the
visitor's `cookie` header.

## Web UI paths

Other servers and emails link to these, so the UI must serve them:

| Path                      | Page                                        |
| ------------------------- | ------------------------------------------- |
| `/@{handle}`              | Profile. `alice` or `bob@other.example`     |
| `/@{handle}/{slug}`       | Track. `#comment-{id}` scrolls to a comment |
| `/@{handle}/sets/{slug}`  | Playlist                                    |
| `/reset-password?token=…` | New password form                           |
| `/verify-email?token=…`   | Confirms the address                        |
| `/authorize_interaction?uri=…` | Opens a person or track, for people whose handle was typed on another server. WebFinger names it |
| `/embed/tracks/{id}`, `/embed/playlists/{id}` | The player for other websites. `?theme=dark` or `light` fixes its colors, `?autoplay=1` starts it |
| `/oembed?url=…`           | [oEmbed](https://oembed.com): the player for the address of a track or playlist |

The two `/embed/` pages are the only ones that other websites may show in a frame. They are drawn
for a visitor without an account, so they never show anything private, and hold no button that
acts for someone. In a frame with `sandbox` but no `allow-same-origin`, as WordPress makes for
sites it doesn't know, the player works but its plays are not counted.

## Work in the background

PostgreSQL is the only service besides the two Node processes. It also holds the queues:

- `jobs` holds our own work (`src/jobs.ts`, and what each job does in `src/job-handlers.ts`). Converting uploads, fetching audio from other
  servers, reading their lists of tracks, and following everyone in a list have workers of their own, so none of them keeps
  the rest waiting, such as emails.
- `fedify_inbox`, `fedify_fanout` and `fedify_message_v2` hold incoming, fan-out and outgoing
  ActivityPub messages. A server that doesn't answer keeps a worker for 30 seconds, so sending
  has many workers, and incoming messages never wait for it.

## Rules that keep it fast

- Inside `db.transaction`, use only `tx`. Asking `app.db` for a second connection there can stop
  the whole server: when every request holds one connection and waits for another, none goes on.
- Save files and call other servers before or after a transaction, never inside. For pictures,
  `replaceImage` in `services/files.ts` does this and cleans up when something fails.
- When a change must not be saved without what follows from it, such as an announcement, add a job
  with `jobs.add(…, { tx })` in the same transaction, and call `jobs.wake` after it.
- Ask other servers through a new `signedLoader` for each piece of work. It limits how many
  requests that work may make and how long it may take, whatever the other server sends.
- When one person can add thousands of jobs at once, use `jobs.addMany`. It spreads them out in time, so that others don't wait behind them.
- Most lists are paged by the last row seen, not by a page number, and need an index in the same order.
- Counters are columns that triggers keep. Make a trigger run once for each statement, not for
  each row, or adding many rows at once becomes very slow.
- `track_days` holds one number for each track and day, and nothing about who listened. The rows in
  `plays` that know a listener only stop one person from counting twice, and go after a day.
- `app.cache` keeps answers that are the same for everyone for some seconds. Never put anything
  in it that depends on who asks.

## One server process

Run one server process for now. Several could share the database, queues and media, but request
limits and caches are kept in each process. The web UI keeps nothing, so you can run several of it
behind a load balancer.
