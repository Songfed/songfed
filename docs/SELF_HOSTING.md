# Run your own server

This page uses Docker. There is also a guide for [Debian without Docker](DEBIAN.md).

## What you need

- A Linux machine with [Docker](https://docs.docker.com/engine/install/) and its Compose plugin. The four parts together used about 310 MB of memory at their peak while one 460 MB file was uploaded and converted. Plan for 1 GB.
- About 3 GB of disk for the software, plus your music. Each track is stored twice: the original and an MP3 for listening.
- A domain name that points to the machine, with ports 80 and 443 open. **Pick the domain carefully: other servers remember it, so it can't change later.**

### How big a server

| Who uses it | Processor | Memory |
| --- | --- | --- |
| You and some friends, up to about 50 people listening at once | 2 cores | 2 GB |
| A community, up to about 1,000 people listening at once | 4 cores | 8 GB |

The first row is an estimate. The second comes from a test on one 4-core machine, which also produced the traffic. It held 100,000 accounts, 200,000 tracks and 3 million likes, follows and comments:

- The database took 2 GB of disk. The server, web UI and database together used about 1 GB of memory.
- 1,000 people listening at once took 320 Mbit/s and a third of one core, and 260 MB more memory. With 3,000 people, the server almost filled one core at 960 Mbit/s.
- It made about 25 home pages or 55 profile pages a second.

Your connection usually fills up before the processor does. One hour of listening sends about 86 MB, so 1 TB of traffic is about 11,500 hours. Converting an upload keeps one core busy for a while; `TRANSCODE_CONCURRENCY` sets how many run at once.

## Start

Get the newest release. [The list of releases](https://github.com/Songfed/songfed/releases) shows its number.

```sh
git clone --branch v0.3.0 https://github.com/Songfed/songfed.git
cd songfed
cp .env.example .env
# Set DOMAIN and POSTGRES_PASSWORD in .env, then:
docker compose up -d
docker compose exec server node src/cli.ts create-user yourname you@example.com --role admin
```

This downloads ready-made images, for x86 and ARM machines. To build them from the code instead, for example after changing it, add `--build` to `docker compose up -d`. Building needs 2 GB of memory.

The last command prints your password. Open `https://your-domain` and sign in. HTTPS certificates are set up for you.

Then open **Server settings** in the menu under your picture. There you set the server's name, logo (with or without the name next to it), primary color, description, contact address and main language, open or close sign-ups, and choose who helps you run it. What you save there wins over `INSTANCE_NAME`, `INSTANCE_DESCRIPTION`, `CONTACT_EMAIL` and `REGISTRATION_OPEN` in `.env`.

With `SMTP_URL`, people confirm their address before they can upload or comment. Without it, no emails are sent: people can still sign up, but can't reset a forgotten password themselves. Run `docker compose exec server node src/cli.ts reset-password theirname` for them.

### Privacy policy and terms

Under **Server settings**, **Privacy policy** and **Terms** hold the texts that tell people what your server does with their data and what they may upload.

- The privacy policy is public from the start, with a standard text that describes what Songfed stores. Until you change it, it follows updates of Songfed.
- Terms appear only after you publish them. New people then have to agree before they get an account. People who already have one are not asked.

Set a contact email first, because both texts use it. Then read them as if you wrote them: they can't know which country you are in, who hosts your server, or how long you keep web server logs and backups. They are a starting point and not legal advice, so let a lawyer look at them before you open sign-ups to everyone. In the United States, protection from copyright claims over what others upload also needs an agent registered with the [Copyright Office](https://www.copyright.gov/dmca-directory/).

## Update

Read [what changed](https://github.com/Songfed/songfed/releases) and make a backup. Then get the new version, here 0.3.0:

```sh
git fetch --tags
git checkout v0.3.0
docker compose up -d
```

The database is updated when the server starts.

## Back up and restore

Three things matter: the database, the media and your `.env`. Keep them somewhere other than this machine.

```sh
# Back up
docker compose exec -T database pg_dump -U app -Fc app > database.dump
docker compose cp server:/data/media ./media-backup

# Restore, on a machine where the services were started once
docker compose stop server web
docker compose exec -T database dropdb -U app app
docker compose exec -T database createdb -U app app
docker compose exec -T database pg_restore -U app -d app --no-owner < database.dump
docker compose cp ./media-backup/. server:/data/media
docker compose run --rm --user root --entrypoint chown server -R node:node /data
docker compose up -d
```

## Keep an eye on it

- `docker compose logs -f server` shows what happens. Each line is JSON.
- `https://your-domain/readyz` answers 200 while the server and its database work. Point your uptime monitor there.
- Reports from people are in the admin pages, where you can also suspend accounts and block other servers.
- The list of blocked servers can be imported and exported as a CSV file in Mastodon's format. Servers that a list only limits are left out, because Songfed can only block. Look through a list from someone else first: people here lose their followers on every server in it, also when you unblock it later.
- Statistics add about 100 bytes to the database for each track on each day that someone plays it: 650 MB a year on a server where 18,000 different tracks are played every day.
- Uploads stop when less than 1 GB is free on the disk, so that the database keeps working. Change this with `MIN_FREE_BYTES`.
- After a crash or restart, a file that was being converted starts again within about two minutes.

## Store media elsewhere

Set the `S3_` values in `.env` to use any S3-compatible storage. Do this before the first upload: files already on the machine are not moved.

## Without Docker

[Install on Debian without Docker](DEBIAN.md) goes through it step by step, with ready files for systemd and nginx.

On other systems you need Node.js 22.18 or newer, PostgreSQL 15 or newer with its `pg_trgm` extension, and ffmpeg. Run `pnpm install`, `pnpm --filter @app/web build`, then `node src/main.ts` in `apps/server` and `NODE_ENV=production node server.ts` in `apps/web`. Settings are the same as in `.env.example`, plus `PUBLIC_URL` and `DATABASE_URL`. Set `TRUST_PROXY=true` only when a reverse proxy on another machine is the only way in, and have it set `X-Forwarded-For`.
