# Install on Debian without Docker

For Debian 12 and 13, also on a machine that already runs Mastodon, Nextcloud or other services. Plan about half an hour.

Songfed gets its own user, database and Node.js, so your other services keep theirs. The code, music and settings are all in `/home/songfed`. It needs 1 GB of free memory, 2 GB while it builds, and about 2 GB of disk plus your music.

**Pick the address first**, for example `music.example`, and point it to your machine. A subdomain is fine. Other servers remember it, so it can't change later: use a different one for a test. If the domain is at Cloudflare, set the record to "DNS only", because its proxy refuses uploads over 100 MB.

Run everything as root (`sudo -i`).

## 1. Install what it needs

```sh
apt update
apt install --no-install-recommends git curl ca-certificates xz-utils ffmpeg rsync
```

PostgreSQL and nginx only if you don't have them yet. Check with `pg_lsclusters` and `ss -ltnp`, because a second PostgreSQL or web server could get in the way of the first:

```sh
apt install postgresql
apt install nginx certbot python3-certbot-nginx
```

Songfed uses ports 3100 and 3101, on this machine only. This must print nothing. If it does print something, choose other ports in step 4:

```sh
ss -ltn | grep -E ':310[01] '
```

## 2. Get Songfed

```sh
useradd --system --user-group --home-dir /home/songfed --shell /usr/sbin/nologin songfed
install -d -o songfed -g songfed -m 750 /home/songfed /home/songfed/app /home/songfed/media /home/songfed/tmp
cd /home/songfed
runuser -u songfed -- git clone https://github.com/Songfed/songfed.git /home/songfed/app

cd /home/songfed/app/deploy/debian
install -m 755 songfed /usr/local/bin/songfed
songfed build
```

[`songfed`](../deploy/debian/songfed) is a short script that you can read first. `songfed build` puts Node.js in `/home/songfed/node` and builds the web pages. You can run it again at any time.

## 3. Create the database

```sh
cd /
runuser -u postgres -- createuser songfed
runuser -u postgres -- createdb --owner songfed --encoding UTF8 --template template0 songfed
```

There is no password: PostgreSQL lets the system user `songfed` in by its name.

## 4. Fill in the settings

```sh
cd /home/songfed/app/deploy/debian
install -m 640 -o songfed -g songfed songfed.env web.env /home/songfed/
nano /home/songfed/songfed.env
```

Set `PUBLIC_URL` to your address, with `https://`. Sign-ups are closed until you open them.

## 5. Start it

```sh
cd /home/songfed/app/deploy/debian
install -m 644 songfed.service songfed-web.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now songfed songfed-web
sleep 5
curl http://127.0.0.1:3100/readyz
```

It answers `{"ok":true}` after a few seconds. If not, look at `journalctl -u songfed -n 50`.

Create your account. This prints your password:

```sh
songfed create-user yourname you@example.com --role admin
```

## 6. Put it online

With nginx:

```sh
cd /home/songfed/app/deploy/debian
install -m 644 nginx.conf /etc/nginx/sites-available/songfed
nano /etc/nginx/sites-available/songfed    # set server_name to your address
ln -s /etc/nginx/sites-available/songfed /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
certbot --nginx -d music.example           # adds HTTPS to this site only
```

With Caddy, add this to your `Caddyfile` instead, then run `systemctl reload caddy`:

```
music.example {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3100 {
		header_up X-Forwarded-For {remote_host}
	}
}
```

Open `https://your-address` and sign in. The server's name, logo, color and sign-ups are under **Server settings** in the menu under your picture.

## Update

```sh
songfed update
```

It saves the database in `/var/backups/songfed`, gets the newest code and restarts. That is the `main` branch, which can be newer than the latest [release](https://github.com/Songfed/songfed/releases). Visitors may see errors for a minute or two while it builds. If it stops with an error, fix the cause and run it again.

## Back up and restore

```sh
songfed backup /path/to/backup
```

This saves the database, music and settings. Copy that folder to another machine. To do it every night at 4:30:

```sh
echo '30 4 * * * root /usr/local/bin/songfed backup /path/to/backup' > /etc/cron.d/songfed
```

To restore on a new machine, follow steps 1 to 4, then run this before step 5:

```sh
cd /
backup=/path/to/backup
install -m 640 -o songfed -g songfed $backup/settings/*.env /home/songfed/
runuser -u songfed -- pg_restore -d songfed --no-owner --single-transaction < $backup/database.dump
rsync -a --chown=songfed:songfed $backup/media/ /home/songfed/media/
```

## Move the music to another disk

Here the bigger disk is at `/mnt/music`. Uploads and music are offline while it copies.

```sh
systemctl stop songfed
mv /home/songfed/media /home/songfed/media-old
install -d -o songfed -g songfed -m 750 /mnt/music/songfed /home/songfed/media
rsync -a /home/songfed/media-old/ /mnt/music/songfed/
echo '/mnt/music/songfed /home/songfed/media none bind 0 0' >> /etc/fstab
systemctl daemon-reload
mount /home/songfed/media
systemctl start songfed
```

When the music plays, delete `/home/songfed/media-old`.

## Remove it

**If other servers know yours, delete the accounts first**, each in the app under its settings. Songfed then asks those servers to forget the account and its music. Leave it running for a day, so that servers that are offline get the message too. They may not all follow it.

Then remove Songfed. **This deletes all its music and accounts for good.** Your other services stay as they are. If you moved the music to another disk, first remove its line from `/etc/fstab` and run `umount /home/songfed/media` after the first command here.

```sh
systemctl disable --now songfed songfed-web
rm /etc/systemd/system/songfed.service /etc/systemd/system/songfed-web.service
systemctl daemon-reload
rm /etc/nginx/sites-enabled/songfed /etc/nginx/sites-available/songfed
nginx -t && systemctl reload nginx
certbot delete --cert-name music.example

cd /
runuser -u postgres -- dropdb songfed
runuser -u postgres -- dropuser songfed
userdel songfed
rm -rf /home/songfed /var/backups/songfed
rm -f /usr/local/bin/songfed /etc/cron.d/songfed
```

Don't install a new Songfed at the same address afterwards: other servers remember the old one and may refuse it. Use a new address.

## When something doesn't work

- **Logs:** `journalctl -u songfed -f` for the server, `journalctl -u songfed-web -f` for the pages.
- **PostgreSQL uses another port:** `pg_lsclusters` shows it. If it isn't 5432, set `PGPORT` in `songfed.env`, and add `--port 5433` (or yours) after `createuser` and `createdb` in step 3.
- **"Too many connections":** Songfed opens up to 23, and PostgreSQL allows 100 for all your services together. Set `DATABASE_POOL=5` in `songfed.env` to use fewer.
- **Songfed and your own Mastodon at home don't see each other:** Songfed only talks to public addresses, for safety. On this machine, `getent hosts mastodon.example` must show your public address, not one like `192.168.1.10` or `127.0.0.1`, and your router must let you reach your public address from inside.
