import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  browser,
  failure,
  type Instance,
  PASSWORD,
  type Person,
  publishTrack,
  startInstance,
} from "../harness.ts";

let server: Instance;
let alice: Person;
let bob: Person;
const nobody = () => server.anonymous();

beforeAll(async () => {
  server = await startInstance();
  alice = await server.join("alice");
  bob = await server.join("bob");
});
afterAll(() => server?.stop());

describe("social", () => {
  it("follows, fills the feed and notifies", async () => {
    const dj = await server.join("dj");
    const fan = await server.join("fan");
    const track = await publishTrack(dj, "Feed me");

    expect((await fan.api.getFeed()).items).toHaveLength(0);
    expect((await fan.api.follow({ params: { ref: "dj" } })).viewer?.follow).toBe("following");
    expect((await fan.api.getFeed()).items).toMatchObject([
      { type: "track", actor: { handle: "dj" }, track: { id: track.id } },
    ]);

    const other = await publishTrack(alice, "Reposted one");

    await dj.api.repost({ params: { id: other.id } });
    expect((await fan.api.getFeed()).items[0]).toMatchObject({
      type: "repost",
      actor: { handle: "dj" },
      track: { id: other.id, user: { handle: "alice" } },
    });
    expect((await nobody().listUserStream({ params: { ref: "dj" } })).items).toHaveLength(2);

    expect((await dj.api.getMe()).unreadNotifications).toBe(1);
    expect((await dj.api.listNotifications()).items).toMatchObject([
      { type: "follow", actor: { handle: "fan" }, read: false },
    ]);
    await dj.api.markNotificationsRead();
    expect((await dj.api.getMe()).unreadNotifications).toBe(0);
    expect((await fan.api.unfollow({ params: { ref: "dj" } })).viewer?.follow).toBe("none");
    expect((await fan.api.getFeed()).items).toHaveLength(0);
  });

  it("asks before following an approval-only account", async () => {
    const shy = await server.join("shy");

    await shy.api.updateMe({ body: { requiresFollowApproval: true } });
    expect((await bob.api.follow({ params: { ref: "shy" } })).viewer?.follow).toBe("requested");
    expect((await shy.api.getUser({ params: { ref: "shy" } })).counts.followers).toBe(0);
    expect((await shy.api.listFollowRequests()).items).toMatchObject([{ handle: "bob" }]);
    await shy.api.acceptFollowRequest({ params: { ref: "bob" } });
    expect((await bob.api.getUser({ params: { ref: "shy" } })).viewer?.follow).toBe("following");
    expect((await bob.api.listNotifications()).items[0]).toMatchObject({ type: "follow_accepted" });
  });

  it("likes once, counts right and undoes", async () => {
    const track = await publishTrack(alice, "Likeable");

    await Promise.all([1, 2, 3].map(() => bob.api.like({ params: { id: track.id } })));
    const liked = await bob.api.getTrack({ params: { id: track.id } });

    expect(liked).toMatchObject({ counts: { likes: 1 }, viewer: { liked: true, reposted: false } });
    expect((await nobody().listLikers({ params: { id: track.id } })).items).toMatchObject([
      { handle: "bob" },
    ]);
    expect((await nobody().listUserLikes({ params: { ref: "bob" } })).items[0]?.id).toBe(track.id);
    expect((await bob.api.unlike({ params: { id: track.id } })).counts.likes).toBe(0);
  });

  it("comments at a moment, replies one level deep, and limits who deletes", async () => {
    const track = await publishTrack(alice, "Discussed");
    const params = { id: track.id };
    const first = await bob.api.createComment({
      params,
      body: { text: "Nice <b>drop</b>", timestampMs: 1500 },
    });

    expect(first).toMatchObject({ timestampMs: 1500, parentId: null, canDelete: true });
    expect(first.html).toBe("<p>Nice &#60;b&#62;drop&#60;/b&#62;</p>");
    const reply = await alice.api.createComment({
      params,
      body: { text: "Thanks", parentId: first.id },
    });
    const deeper = await bob.api.createComment({
      params,
      body: { text: "Sure", parentId: reply.id },
    });

    expect(deeper.parentId).toBe(first.id);
    expect((await bob.api.listNotifications()).items[0]).toMatchObject({
      type: "reply",
      comment: { text: "Thanks" },
    });
    expect(
      await failure(
        bob.api.createComment({ params, body: { text: "Late", timestampMs: 999_999 } }),
      ),
    ).toMatchObject({ status: 400 });
    expect(
      (await nobody().listComments({ params, query: { sort: "timestamp" } })).items[0]?.id,
    ).toBe(first.id);
    const stranger = await server.join("stranger");

    expect(await failure(stranger.api.deleteComment({ params: { id: first.id } }))).toMatchObject({
      status: 403,
    });
    await alice.api.deleteComment({ params: { id: first.id } });
    expect((await nobody().getTrack({ params })).counts.comments).toBe(0);
  });

  it("keeps blocked people apart", async () => {
    const mia = await server.join("mia");
    const troll = await server.join("troll");
    const track = await publishTrack(mia, "Peaceful");

    await troll.api.follow({ params: { ref: "mia" } });
    expect((await mia.api.block({ params: { ref: "troll" } })).viewer?.blocking).toBe(true);
    expect((await mia.api.getUser({ params: { ref: "mia" } })).counts.followers).toBe(0);

    for (const attempt of [
      () => troll.api.follow({ params: { ref: "mia" } }),
      () => troll.api.like({ params: { id: track.id } }),
      () => troll.api.createComment({ params: { id: track.id }, body: { text: "hey" } }),
    ]) {
      expect(await failure(attempt())).toMatchObject({ status: 403 });
    }

    expect((await troll.api.listLatestTracks()).items.some((t) => t.id === track.id)).toBe(false);
    expect((await mia.api.listBlocks()).items).toMatchObject([{ handle: "troll" }]);
    await mia.api.unblock({ params: { ref: "troll" } });
    await troll.api.like({ params: { id: track.id } });
  });
});

describe("moderation", () => {
  it("handles reports, suspensions and roles", async () => {
    const boss = await server.join("boss");
    const bad = await server.join("bad");
    const track = await publishTrack(bad, "Stolen");

    await bob.api.createReport({
      body: { targetType: "track", targetId: track.id, reason: "copyright", details: "Mine" },
    });
    expect(await failure(boss.api.adminListReports())).toMatchObject({ status: 403 });
    await server.running.app.db.execute(
      `update accounts set role = 'admin' where user_id = '${boss.me.id}'`,
    );
    const [report] = (await boss.api.adminListReports()).items;

    expect(report).toMatchObject({
      reason: "copyright",
      track: { id: track.id },
      targetUser: { handle: "bad" },
      reporter: { handle: "bob" },
    });
    await boss.api.adminSuspendUser({ params: { ref: "bad" } });
    expect(await failure(bad.api.getMe())).toMatchObject({ status: 401 });
    expect(
      await failure(
        browser(server.origin).api.login({ body: { login: "bad", password: PASSWORD } }),
      ),
    ).toMatchObject({ status: 403 });
    expect(await failure(nobody().getTrack({ params: { id: track.id } }))).toMatchObject({
      status: 404,
    });
    expect((await fetch(track.streamUrl ?? "")).status).toBe(404);
    expect((await boss.api.adminListSuspendedUsers()).items.map((u) => u.handle)).toEqual(["bad"]);
    expect(await failure(bob.api.adminListSuspendedUsers())).toMatchObject({ status: 403 });
    await boss.api.adminUnsuspendUser({ params: { ref: "bad" } });
    expect((await boss.api.adminListSuspendedUsers()).items).toEqual([]);
    expect((await nobody().getTrack({ params: { id: track.id } })).title).toBe("Stolen");
    expect(
      (
        await boss.api.adminUpdateReport({
          params: { id: report?.id ?? "" },
          body: { status: "resolved" },
        })
      ).status,
    ).toBe("resolved");
    await boss.api.adminSetRole({ params: { ref: "bob" }, body: { role: "moderator" } });
    expect((await bob.api.getMe()).role).toBe("moderator");
    expect(await failure(bob.api.adminSuspendUser({ params: { ref: "boss" } }))).toMatchObject({
      status: 403,
    });
    await boss.api.deleteTrack({ params: { id: track.id } });
  });
});
