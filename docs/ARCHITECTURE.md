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
