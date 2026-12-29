# API

The contract is `packages/contract`. `src/endpoints.ts` lists every endpoint, `src/schemas.ts`
has every shape, and `openapi.json` is generated from both with `pnpm openapi`.

```ts
import { createClient, ApiClientError, type Track } from "@app/contract";

const api = createClient(); // browser
const ssr = createClient({ baseUrl: process.env.API_ORIGIN, headers: { cookie } }); // SSR

const me = await api.login({ body: { login: "alice", password } });
const feed = await api.getFeed({ query: { limit: 20 } });
const next = await api.getFeed({ query: { cursor: feed.nextCursor ?? undefined } });
await api.like({ params: { id: track.id } }); // returns the track
```

- **Session:** an HTTP-only cookie set by register and login. Login during server rendering must
  pass `set-cookie` on, so prefer to call auth endpoints from the browser.
- **CSRF:** the server rejects writes whose `Origin` header is another site. Nothing to send.
- **Errors:** always `{ "error": { "code", "message", "fields"? } }`. The client throws
  `ApiClientError` with `status`, `code`, `message` and `fields`.
- **Lists:** `{ items, nextCursor }`. `nextCursor` is null on the last page.
- **`viewer`** is null when signed out. Writes such as like and follow return the fresh object.
- **User references:** `:ref` takes an id, `alice`, or `bob@other.example`.

## Uploading

The body is the file itself, not a form. For progress, use XMLHttpRequest:

```ts
import { endpointUrl } from "@app/contract";
const xhr = new XMLHttpRequest();
xhr.open("POST", endpointUrl("uploadTrack", { query: { filename: file.name } }));
xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
xhr.upload.onprogress = (e) => setProgress(e.loaded / e.total);
xhr.send(file); // 201 with a Track in state "processing"
```

The new track is private and titled from the file's metadata or name. Send its details with
`updateTrack` straight away; there is no need to wait for processing. Poll `getTrack` every
second or two until `state` is `ready` or `failed`. A track made public while it is still
processing is announced to followers when it is ready.

Artwork, avatars and banners work the same way with `PUT` and an image body.
