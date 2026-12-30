# Songfed

Songfed is an open source SoundCloud alternative that you can host yourself, connected to the fediverse. Upload tracks, get a waveform with timed comments, make playlists, and follow people on any server that speaks ActivityPub.

**[Live demo](https://music.songfed.org/)**: listen without an account. Sign-ups are closed there.

![Someone replies "1:12 love this part" to a track on Mastodon. On Songfed, the comment appears on the waveform and opens when the track reaches 1:12.](docs/images/comment-from-mastodon.gif)

A reply on Mastodon that starts with a time lands on that second of the waveform. This is a real Mastodon 5.0 and a real Songfed, on a private network. [Watch it with sound](https://songfed.org/#mastodon)

**Version 0.2 is an early release.** It works and is tested, but expect changes, and back up before you update. [What is in it](CHANGELOG.md)

## What it looks like

| | |
| --- | --- |
| ![A track playing, with a comment open under the waveform](docs/images/track.webp) | ![The feed, with tracks from several servers](docs/images/feed.webp) |
| A track, with comments on its waveform | The feed, with people from any server |
| ![An artist's profile in dark colors](docs/images/profile.webp) | ![The statistics page: plays for each of the last 90 days](docs/images/statistics.webp) |
| A profile, in dark | Statistics for artists, in the next version |

## Try it on your computer

You need [Node.js](https://nodejs.org) 22.18 or newer. PostgreSQL and ffmpeg come with the packages.

```sh
git clone https://github.com/Songfed/songfed.git
cd songfed
corepack enable        # once, to get pnpm; or: npm install -g pnpm@10
pnpm install
pnpm demo
```

This starts two servers that talk to each other, filled with generated music, and prints their addresses and logins. Everything it stores is in `data/demo`.

## Run your own server

See [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md). In short: get the newest release, copy `.env.example` to `.env`, fill in two values, and run `docker compose up -d`. Without Docker, follow [docs/DEBIAN.md](docs/DEBIAN.md).

## Work on it

| Command                       | What it does                                                                    |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `pnpm demo`                   | Everything together, with demo content                                          |
| `pnpm dev`                    | Server and web UI, restarting on changes (needs your own PostgreSQL and ffmpeg) |
| `pnpm test`                   | Unit and federation tests; they start their own PostgreSQL                      |
| `pnpm typecheck`, `pnpm lint` | Types and style                                                                 |
| `pnpm openapi`                | Rebuild the API description after changing the contract                         |

- [Website](https://songfed.org), with its code in [its own repository](https://github.com/Songfed/songfed-website)
- [Architecture](docs/ARCHITECTURE.md): how the parts fit together
- [API](docs/API.md): for apps and bots
- [Translating](docs/TRANSLATING.md): how to add a language, and where texts belong
- [Changelog](CHANGELOG.md): what is in each version
- [Roadmap](ROADMAP.md): what comes next
- [Discussions](https://github.com/Songfed/songfed/discussions): questions and ideas
- [Contributing](CONTRIBUTING.md) and [security](SECURITY.md)

## Fediverse support

Tested with real Mastodon 5.0, GoToSocial 0.22 and Funkwhale 2.0 servers on a private network. Mastodon works both ways: people there can follow, play, favourite, boost and reply. GoToSocial and Funkwhale work in part. [What works with which server](docs/FEDERATION.md)

## RSS

Every artist has a feed at `/@name/feed.xml`, and every public playlist at `/@name/sets/playlist/feed.xml`. The audio is included, so podcast apps can play them. Only public tracks are in a feed: the newest 100 of an artist, or the whole playlist in its order.

## Player for other websites

"Embed" in the menu of a track or playlist gives the code that puts its player on another page, with the waveform and the comments on it. Pasting only the link works too on websites that support [oEmbed](https://oembed.com) for every address. Private tracks have no player, and it sets no cookies.

## Written with AI

Most of this code was written with AI (Claude), directed and tested by Tigran. Commits name it in a `Co-Authored-By` line. If you find a mistake, please [open an issue](https://github.com/Songfed/songfed/issues). For questions, use [Discussions](https://github.com/Songfed/songfed/discussions).

## License

[AGPL-3.0-or-later](LICENSE). If you change it and let others use it over a network, share your changes.

Songfed is an independent project, not affiliated with SoundCloud.
