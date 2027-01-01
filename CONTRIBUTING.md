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

Prettier owns the layout and ESLint the rest; `pnpm lint:fix` repairs what it can. Every `if` and loop has braces. An empty line comes before `return`, after a group of `const`s, and around `if`, loop, `switch` and `try` blocks. Give a long condition a name or an `if` of its own, and use whole words as names: `track`, not `t`. To keep code easy to read, ESLint also sets limits: 275 lines in a file, 110 lines in a function (600 lines in a test file), and no nested `? :`. When you reach one, move a part with a name of its own to a new file next to it. Name files after what they hold, such as `playlist-hero.tsx` or `use-upload.ts`.

Database changes go in a new file in `apps/server/migrations`. Never edit one that was released.

## Releases

1. Set the new number in every `package.json` that has a `version`. Servers show it to each other.
2. Add it to `CHANGELOG.md`, and change the number in `compose.yaml` and `docs/SELF_HOSTING.md`.
3. When the checks pass on `main`, push a tag such as `v0.2.0`. GitHub then builds the Docker images.
4. When they are ready, publish a GitHub release for the tag.
5. Change `version` in `src/brand.json` of the website.

By contributing you agree that your work is under the AGPL-3.0-or-later.
