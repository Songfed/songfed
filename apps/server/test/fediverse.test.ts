import { createServer, type Server } from "node:http";

import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { users } from "../src/db/schema/index.ts";
import { parseCsv, readColumns, toCsv } from "../src/lib/csv.ts";
import { pagesOf, queueLinkCheck, relMe, verifyLinks } from "../src/services/users/links.ts";
import {
  failure,
  freePort,
  type Instance,
  type Person,
  publishTrack,
  startInstance,
  until,
} from "./harness.ts";

// What people who come from Mastodon expect: mutes, verified links, lists and remote follows.
let one: Instance;
let two: Instance;
let admin: Person; // on one, as its first account
let bob: Person; // on two

/** A website outside of both servers, whose pages a test can change. */
const pages = new Map<string, string | number>();
let site: Server;
let siteOrigin = "";

beforeAll(async () => {
  [one, two] = await Promise.all([startInstance(), startInstance()]);
  admin = await one.join("chief");
  await one.running.app.db.execute(
    `update accounts set role = 'admin' where user_id = '${admin.me.id}'`,
  );
  bob = await two.join("bob");
  const port = await freePort();

  siteOrigin = `http://localhost:${port}`;
  site = createServer((req, res) => {
    const page = pages.get(req.url ?? "");

    if (typeof page === "string" && page.startsWith("->")) {
      return res.writeHead(302, { location: page.slice(2) }).end();
    }

    if (typeof page !== "string") {
      return res.writeHead(page ?? 404).end();
    }

    return res.writeHead(200, { "content-type": "text/html" }).end(page);
  }).listen(port, "localhost");
});
afterAll(async () => {
  site?.close();
  await Promise.all([one?.stop(), two?.stop()]);
});

const at = (person: string, server: Instance) => ({
  params: { ref: `${person}@${server.domain}` },
});

describe("muting", () => {
  it("hides someone from what comes by itself, and leaves the rest", async () => {
    const loud = await one.join("loud");
    const quiet = await one.join("quiet");
    const fan = await one.join("fan");
    const mine = await publishTrack(fan, "By the fan");
    const track = await publishTrack(loud, "Too loud");
    const calm = await publishTrack(quiet, "Calm");

    for (const ref of ["loud", "quiet"]) {
      await fan.api.follow({ params: { ref } });
    }

    await loud.api.repost({ params: { id: calm.id } });
    await quiet.api.repost({ params: { id: track.id } });
    await loud.api.createComment({ params: { id: mine.id }, body: { text: "FIRST" } });
    expect((await fan.api.getMe()).unreadNotifications).toBe(1);
    expect((await fan.api.getFeed()).items).toHaveLength(5);

    const muted = await fan.api.mute({ params: { ref: "loud" } });

    expect(muted.viewer).toMatchObject({ muting: true, follow: "following", blocking: false });
    await fan.api.mute({ params: { ref: "loud" } }); // twice is fine
    expect((await fan.api.listMutes()).items).toMatchObject([{ handle: "loud" }]);

    const feed = (await fan.api.getFeed()).items;

    expect(feed.map((item) => item.track.title).sort()).toEqual(["By the fan", "Calm"]);
    const titles = async (list: Promise<{ items: { title: string }[] }>) =>
      (await list).items.map((t) => t.title);

    expect(await titles(fan.api.listLatestTracks())).not.toContain("Too loud");
    expect(await titles(fan.api.listTrendingTracks())).not.toContain("Too loud");
    expect((await fan.api.listComments({ params: { id: mine.id } })).items).toHaveLength(0);
    expect((await fan.api.listNotifications()).items).toHaveLength(0);
    expect((await fan.api.getMe()).unreadNotifications).toBe(0);

    // Their own page still works, and so does everything for others.
    expect(await titles(fan.api.listUserTracks({ params: { ref: "loud" } }))).toEqual(["Too loud"]);
    expect(await titles(quiet.api.listLatestTracks())).toContain("Too loud");
    expect((await quiet.api.listComments({ params: { id: mine.id } })).items).toHaveLength(1);
    // Nothing tells the muted person.
    const theirs = await loud.api.getUser({ params: { ref: "fan" } });

    expect(theirs.viewer).toMatchObject({ followsYou: true, muting: false });

    expect((await fan.api.unmute({ params: { ref: "loud" } })).viewer?.muting).toBe(false);
    expect((await fan.api.getFeed()).items).toHaveLength(5);
    expect((await fan.api.getMe()).unreadNotifications).toBe(1);
    expect(await failure(fan.api.mute({ params: { ref: "fan" } }))).toMatchObject({ status: 400 });
    expect(await failure(one.anonymous().mute({ params: { ref: "fan" } }))).toMatchObject({
      status: 401,
    });
  });
});

describe("verified links", () => {
  const linkState = async (person: Person) =>
    Object.fromEntries((await person.api.getMe()).links.map((l) => [l.label, !!l.verifiedAt]));
  const settled = (person: Person, server: Instance) =>
    until("the links to be checked", async () => {
      const [row] = await server.running.app.db
        .select()
        .from(users)
        .where(eq(users.id, person.me.id));

      return row?.links.every((link) => link.checkedAt);
    });

  it("marks only pages that link back with rel=me", async () => {
    const vera = await one.join("vera");
    const back = `${one.origin}/@vera`;

    pages.set("/a", `<p>Hi <a class=x rel="nofollow me" href="${back}/">me</a>`);
    pages.set("/head", `<head><link rel="me" href="${one.origin}/@Vera"></head>`);
    pages.set("/moved", "->/a");
    pages.set("/norel", `<a href="${back}">me</a>`);
    pages.set("/other", `<a rel="me" href="${one.origin}/@veranda">x</a>`);
    pages.set(
      "/script",
      `<script>'<a rel="me" href="${back}">'</script><!-- <a rel="me" href="${back}"> -->`,
    );
    pages.set("/down", 500);
    const names = ["a", "head", "moved", "norel", "other", "script", "down"];

    await vera.api.updateMe({
      body: { links: names.map((label) => ({ label, url: `${siteOrigin}/${label}` })) },
    });
    await settled(vera, one);
    expect(await linkState(vera)).toEqual({
      a: true,
      head: true,
      moved: true,
      norel: false,
      other: false,
      script: false,
      down: false,
    });
    expect((await one.anonymous().getUser({ params: { ref: "vera" } })).links[0]).toMatchObject({
      label: "a",
      verifiedAt: expect.any(String),
    });

    // Saving something else keeps the marks. A site that is down keeps its mark too.
    pages.set("/a", 503);
    pages.set("/head", "<p>Nothing left");
    await vera.api.updateMe({ body: { bio: "New" } });
    expect((await linkState(vera)).a).toBe(true);
    await verifyLinks(one.running.app, vera.me.id);
    expect(await linkState(vera)).toMatchObject({ a: true, head: false });
    // The mark goes when the site stays away, and comes back by itself with the page.
    const long = new Date(Date.now() - 20 * 86_400_000).toISOString();
    const [row] = await one.running.app.db.select().from(users).where(eq(users.id, vera.me.id));
    const links = row!.links.map((link) => ({ ...link, verifiedAt: long, checkedAt: long }));

    await one.running.app.db.update(users).set({ links }).where(eq(users.id, vera.me.id));
    await verifyLinks(one.running.app, vera.me.id);
    expect(await linkState(vera)).toMatchObject({ a: false });
    pages.set("/a", `<a rel="me" href="${back}">me</a>`);
    await one.running.app.db.update(users).set({ links }).where(eq(users.id, vera.me.id));
    await queueLinkCheck(one.running.app, { ...row!, links });
    await settled(vera, one);
    await until("the mark to come back", async () => (await linkState(vera)).a);
    // Another address starts without one.
    await vera.api.updateMe({ body: { links: [{ label: "a", url: `${siteOrigin}/norel` }] } });
    expect(await linkState(vera)).toEqual({ a: false });
  });

  it("doesn't mark a site that only sends visitors on to a page elsewhere", async () => {
    const mallory = await one.join("mallory");
    const elsewhere = siteOrigin.replace("localhost", "127.0.0.1");

    pages.set("/mine", `<a rel="me" href="${one.origin}/@mallory">me</a>`);
    pages.set("/go", `->${elsewhere}/mine`);
    pages.set("/near", `->${siteOrigin}/mine`);
    const names = ["go", "near"];

    await mallory.api.updateMe({
      body: { links: names.map((label) => ({ label, url: `${siteOrigin}/${label}` })) },
    });
    await settled(mallory, one);
    expect(await linkState(mallory)).toEqual({ go: false, near: true });
  });

  it("checks the links of people on other servers when someone opens their page", async () => {
    pages.set("/bob", `<a rel="me" href="${two.origin}/@bob">bob</a>`);
    await bob.api.updateMe({ body: { links: [{ label: "Site", url: `${siteOrigin}/bob` }] } });
    await admin.api.resolve({ query: { q: `@bob@${two.domain}` } });
    const shown = await until("the mark to show", async () => {
      const profile = await admin.api.getUser(at("bob", two));

      return profile.links[0]?.verifiedAt ? profile : null;
    });

    expect(shown.links[0]).toMatchObject({ label: "Site" });
  });

  it("notices a new name when someone opens the page of a person nobody follows", async () => {
    const carol = await two.join("carol");

    await admin.api.resolve({ query: { q: `@carol@${two.domain}` } });
    await carol.api.updateMe({ body: { displayName: "Carol the Second" } });
    const long = new Date(Date.now() - 2 * 86_400_000);

    await until("her tracks to be looked up", async () => {
      const [row] = await one.running.app.db
        .select()
        .from(users)
        .where(eq(users.username, "carol"));

      return row?.backfilledAt;
    });
    await one.running.app.db
      .update(users)
      .set({ fetchedAt: long, backfilledAt: long })
      .where(eq(users.username, "carol"));
    await until("the new name", async () => {
      const profile = await admin.api.getUser(at("carol", two));

      return profile.displayName === "Carol the Second";
    });
  });

  it("doesn't believe a page address on a server that isn't theirs", () => {
    const app = one.running.app;
    const person = (url: string) =>
      pagesOf(app, { domain: "x.example", apId: "https://x.example/u/1", url } as never);

    expect(person("https://x.example/@me")).toContain("https://x.example/@me");
    expect(person("https://mastodon.example/@famous")).toEqual(["https://x.example/u/1"]);
    expect(relMe('<a rel="home" href="/x">')).toEqual([]);
  });
});

describe("following from another server", () => {
  it("finds where to send someone, and offers the same to other servers", async () => {
    const found = await one
      .anonymous()
      .findRemoteAccount({ query: { account: `@bob@${two.domain}` } });

    expect(found.template).toBe(`${two.origin}/authorize_interaction?uri={uri}`);

    for (const account of [`nobody@${two.domain}`, `bob@${new URL(siteOrigin).host}`]) {
      expect(
        await failure(one.anonymous().findRemoteAccount({ query: { account } })),
      ).toMatchObject({ status: 502 });
    }

    for (const account of ["bob", "bob@", "a@b@c", "a@b/c"]) {
      expect(
        await failure(one.anonymous().findRemoteAccount({ query: { account } })),
      ).toMatchObject({ status: 400 });
    }
  });

  it("refuses a server that sends people somewhere odd", async () => {
    const host = new URL(siteOrigin).host;
    const path = `/.well-known/webfinger?resource=${encodeURIComponent(`acct:eve@${host}`)}`;
    const rel = "http://ostatus.org/schema/1.0/subscribe";
    const ask = () =>
      failure(one.anonymous().findRemoteAccount({ query: { account: `eve@${host}` } }));

    for (const links of [
      [{ rel, template: "javascript:alert('{uri}')" }],
      [{ rel, template: "https://x.example/" }],
      [null],
      "none",
    ]) {
      pages.set(path, JSON.stringify({ links }));
      expect(await ask()).toMatchObject({ status: 404 });
    }
  });
});

describe("lists of follows", () => {
  it("moves follows from one server to another", async () => {
    const mover = await one.join("mover");

    await one.join("local1");
    await mover.api.follow({ params: { ref: "local1" } });
    await mover.api.resolve({ query: { q: `@bob@${two.domain}` } });
    await mover.api.follow(at("bob", two));
    await until(
      "the follow to be accepted",
      async () => (await mover.api.getUser(at("bob", two))).viewer?.follow === "following",
    );
    const { csv } = await mover.api.exportFollows();

    expect(csv).toBe(
      "Account address,Show boosts,Notify on new posts,Languages\n" +
        `bob@${two.domain},true,false,\nlocal1@${one.domain},true,false,\n`,
    );

    const moved = await two.join("moved");
    const withMissing = `${csv}ghost@${two.domain},true,false,\nmoved@${two.domain},true,false,\n`;
    const started = await moved.api.importFollows({ body: { csv: withMissing } });

    expect(started.failed).toEqual([]);
    const follows = await until("the import", async () => {
      const { items } = await moved.api.listFollowing({ params: { ref: "moved" } });

      return items.length === 2 && items.map((u) => u.handle).sort();
    });

    expect(follows).toEqual(["bob", `local1@${one.domain}`]);
    expect((await one.anonymous().getUser({ params: { ref: "local1" } })).counts.followers).toBe(2);
    const end = await until(
      "the missing one to be given up",
      async () => {
        const state = await moved.api.getFollowImport();

        return state.waiting === 0 && state;
      },
      40_000,
    );

    expect(end.failed).toEqual([`ghost@${two.domain}`]);
    expect(await mover.api.getFollowImport()).toEqual({ waiting: 0, failed: [] });
  }, 60_000);

  it("lets a short list in between a long one", async () => {
    const long = Array.from(
      { length: 5000 },
      (_, i) => `person${i}@${"long-name.".repeat(4)}invalid`,
    );
    const [first, second] = await Promise.all([one.join("collector"), one.join("newcomer")]);
    const { waiting } = await first.api.importFollows({ body: { csv: long.join("\n") } });

    expect(waiting).toBeGreaterThan(4900);
    await second.api.importFollows({ body: { csv: `chief@${one.domain}` } });
    await until("the short list", async () => (await second.api.getFollowImport()).waiting === 0);
    expect((await second.api.getUser({ params: { ref: "chief" } })).viewer?.follow).toBe(
      "following",
    );
    await one.running.app.db.execute(`delete from jobs where type = 'import-follow'`);
  });

  it("refuses files without accounts", async () => {
    for (const csv of ["Account address\n", "hello world", '"']) {
      expect(await failure(bob.api.importFollows({ body: { csv } }))).toMatchObject({
        status: 400,
      });
    }
  });
});

describe("lists of blocked servers", () => {
  it("blocks what a Mastodon list blocks, and nothing it only limits", async () => {
    await admin.api.resolve({ query: { q: `@bob@${two.domain}` } });
    await one.running.app.db
      .update(users)
      .set({ domain: "music.bad.example" })
      .where(eq(users.username, "bob"));
    await admin.api.adminBlockDomain({
      params: { domain: "old.example" },
      body: { reason: "Mine" },
    });
    const csv = [
      "#domain,#severity,#reject_media,#reject_reports,#public_comment,#obfuscate",
      'Bad.example,suspend,TRUE,TRUE,"Spam, and ""worse""",FALSE',
      "limited.example,silence,FALSE,FALSE,,FALSE",
      "b*d.example,suspend,FALSE,FALSE,,TRUE",
      "old.example,suspend,FALSE,FALSE,Theirs,FALSE",
      "bücher.example,suspend,FALSE,FALSE,,FALSE",
      "",
    ].join("\r\n");

    expect(await admin.api.adminImportDomainBlocks({ body: { csv } })).toEqual({
      added: 2,
      known: 1,
      skipped: 2,
    });
    const { items } = await admin.api.adminListDomainBlocks();

    expect(items).toMatchObject([
      { domain: "bad.example", reason: 'Spam, and "worse"' },
      { domain: "old.example", reason: "Mine" },
      { domain: "xn--bcher-kva.example", reason: "" },
    ]);
    expect(
      await failure(admin.api.getUser({ params: { ref: "bob@music.bad.example" } })),
    ).toMatchObject({
      status: 404,
    });
    // People of this server stay.
    expect((await admin.api.getMe()).handle).toBe("chief");
    const out = await admin.api.adminExportDomainBlocks();

    expect(readColumns(out.csv, ["domain", "severity", "public_comment"])[0]).toEqual({
      domain: "bad.example",
      severity: "suspend",
      public_comment: 'Spam, and "worse"',
    });
    await admin.api.adminUnblockDomain({ params: { domain: "bad.example" } });
    await admin.api.getUser({ params: { ref: "bob@music.bad.example" } });
  });

  it("is for admins", async () => {
    expect(await failure(bob.api.adminExportDomainBlocks())).toMatchObject({ status: 403 });
    expect(
      await failure(bob.api.adminImportDomainBlocks({ body: { csv: "x.example" } })),
    ).toMatchObject({ status: 403 });
  });
});

describe("CSV", () => {
  it("reads quotes, line breaks and files without a header", () => {
    expect(parseCsv('\uFEFFa, b ,"c ""1"",\n2"\r\n\r\n,x\n"open')).toEqual([
      ["a", "b", 'c "1",\n2'],
      ["", "x"],
      ['"open'],
    ]);
    expect(readColumns("a@b.example\nc@d.example", ["Account address"])).toHaveLength(2);
    const rows = [["a,b", 'say "hi"', "two\nlines"]];

    expect(parseCsv(toCsv(rows))).toEqual(rows);
    const start = performance.now();

    parseCsv('"'.repeat(200_000));
    parseCsv(`"${"a".repeat(200_000)}`);
    parseCsv(`"${'""'.repeat(100_000)}x`);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
