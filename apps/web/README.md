# Web UI

React 19 and React Router 8 in framework mode, rendered on the server. It holds no data of its own: everything comes from the API in `@app/contract`.

    pnpm dev:mock     # UI and an in-memory API with demo music, nothing else to install
    pnpm dev          # UI only, against API_ORIGIN
    pnpm build && pnpm start

`dev:mock` accounts are `mara` (artist), `listener` and `ada` (admin), all with the password `listen-loudly`.

| Variable | Default | |
| --- | --- | --- |
| `PORT`, `HOST` | `3001`, `127.0.0.1` | Read when the server starts |
| `API_ORIGIN` | `http://127.0.0.1:3000` | Where the server reaches the API. Read when the server starts |

People open the backend's address. It passes every page request here. `GET /healthz` answers when this server is up.

## Tests

    pnpm test                                             # units
    pnpm build && pnpm exec playwright install chromium   # once
    pnpm test:e2e                                         # every page and flow, on the mock
    LIVE_URL=http://localhost:3000 pnpm test:e2e live     # one journey on a real server; creates accounts

Set `PW_CHANNEL=chrome` to use the Chrome that is already installed.

## Where things are

- `app/routes` one file for each page: what it loads and how it is put together
- `app/components` the parts, in a folder for each area: `shell` (header, menus, error pages), `player`, `track`, `playlist`, `comments`, `profile`, `upload` and so on. `ui` holds the small ones that know nothing about music, such as `button.tsx` and `menu.tsx`
- `app/lib` everything without a look: `api` the client, `player` the sound and queue, `social` likes, follows and sign-in prompts
- `app/styles/tokens.css` colours, type and spacing. `app/styles/index.css` lists the other files in the order that counts
- `mock` the in-memory API, which checks its answers against the contract: `handlers` answers, `data` holds the invented music
- `DESIGN.md` and `PRODUCT.md` what the interface should feel like, and why

The name comes from `@app/brand`. After changing it, replace the images in `public`.
