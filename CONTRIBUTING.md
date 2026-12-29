# Contributing

1. `pnpm install`, then `pnpm demo` to see it running.
2. Make your change. The API is described in `packages/contract`: change it there first, and the server, the web UI and the docs follow.
3. Add a test for what you changed. Federation changes belong in `apps/server/test/federation.test.ts`, which runs several servers against each other.
4. `pnpm format`, then `pnpm typecheck && pnpm lint && pnpm test`

## Where things are

- `apps/server` the API and federation, `apps/web` the web UI, `apps/demo` two servers with invented music, `packages/contract` the API as code
- In `apps/server/src`: `http` answers requests, `services` does the work, `db` holds the tables, `federation` talks to other servers, `present` turns rows into API answers
- In `apps/web`: see its [README](apps/web/README.md)

## Code style

Prettier owns the layout and ESLint the rest; `pnpm lint:fix` repairs what it can. To keep code easy to read, ESLint also sets limits: 250 lines in a file, 100 lines in a function (500 lines in a test file), and no nested `? :`. When you reach one, move a part with a name of its own to a new file next to it. Name files after what they hold, such as `playlist-hero.tsx` or `use-upload.ts`.

Database changes go in a new file in `apps/server/migrations`. Never edit one that was released.

By contributing you agree that your work is under the AGPL-3.0-or-later.
