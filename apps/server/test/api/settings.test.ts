import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ensureInstanceActor } from "../../src/federation/instance.ts";
import { failure, image, type Instance, type Person, startInstance, until } from "../harness.ts";

let server: Instance;
let boss: Person;
let bob: Person;
const nobody = () => server.anonymous();

beforeAll(async () => {
  server = await startInstance({ CONTACT_EMAIL: "env@example.com", INSTANCE_NAME: "From env" });
  boss = await server.join("boss");
  bob = await server.join("bob");
  await server.running.app.db.execute(
    "update accounts set role = 'admin' where email like 'boss%'",
  );
});
afterAll(() => server?.stop());

type Changes = NonNullable<Parameters<Person["api"]["adminUpdateSettings"]>[0]>["body"];
const update = (body: Changes, who = boss) => who.api.adminUpdateSettings({ body });

describe("server settings", () => {
  it("starts from the environment and is for admins only", async () => {
    expect(await nobody().getInstance()).toMatchObject({
      name: "From env",
      contactEmail: "env@example.com",
      language: "en",
      logoUrl: null,
      primaryColor: null,
      registrationOpen: true,
    });
    expect(await failure(update({ name: "Mine" }, bob))).toMatchObject({ status: 403 });
    expect(await failure(bob.api.adminListTeam())).toMatchObject({ status: 403 });
    expect(await failure(bob.api.adminSetLogo({ file: await image() }))).toMatchObject({
      status: 403,
    });
  });

  it("gives its own actor the current name at each start, and an admin's name wins", async () => {
    const { app } = server.running;
    const actorName = async (envName: string) => {
      await ensureInstanceActor({ ...app, config: { ...app.config, INSTANCE_NAME: envName } });
      const [actor] = await app.db.execute<{ display_name: string }>(
        "select display_name from users where kind = 'instance'",
      );

      return actor?.display_name;
    };

    expect(await actorName("New env")).toBe("New env");
    await update({ name: "Mine" });
    expect(await actorName("Newer env")).toBe("Mine");
  });

  it("changes the name everywhere, one field at a time", async () => {
    await update({ name: "  Night Shift  " });
    await update({ description: "", contactEmail: null });
    expect(await nobody().getInstance()).toMatchObject({
      name: "Night Shift",
      description: "",
      contactEmail: null,
    });
    const nodeInfo = await (await fetch(`${server.origin}/nodeinfo/2.1`)).json();

    expect(nodeInfo).toMatchObject({ metadata: { nodeName: "Night Shift" } });
    const openApi = await (await fetch(`${server.origin}/api/openapi.json`)).json();

    expect(openApi).toMatchObject({ info: { title: "Night Shift API" } });
    const [actor] = await server.running.app.db.execute(
      "select display_name from users where kind = 'instance'",
    );

    expect(actor).toMatchObject({ display_name: "Night Shift" });
  });

  it("explains values that can't be used", async () => {
    for (const body of [
      { name: " " },
      { name: "a\nb" },
      { contactEmail: "nope" },
      { language: "xx" },
      { primaryColor: "red" },
      { primaryColor: "#fff;}" },
    ]) {
      expect(await failure(update(body))).toMatchObject({
        status: 400,
        fields: { [Object.keys(body)[0] ?? ""]: expect.any(String) },
      });
    }

    expect((await nobody().getInstance()).name).toBe("Night Shift");
  });

  it("takes a primary color, and goes back to the standard one", async () => {
    expect((await update({ primaryColor: "#1A73E8" })).primaryColor).toBe("#1a73e8");
    expect((await nobody().getInstance()).primaryColor).toBe("#1a73e8");
    expect(await failure(update({ primaryColor: null }, bob))).toMatchObject({ status: 403 });
    expect((await update({ primaryColor: null })).primaryColor).toBeNull();
  });

  it("hides the name next to the logo, and shows it again", async () => {
    expect((await nobody().getInstance()).showName).toBe(true);
    expect(await failure(update({ showName: false }, bob))).toMatchObject({ status: 403 });
    expect((await update({ showName: false })).showName).toBe(false);
    expect(await nobody().getInstance()).toMatchObject({ name: "Night Shift", showName: false });
    expect((await update({ showName: true })).showName).toBe(true);
  });

  it("closes and opens sign-ups", async () => {
    await update({ registrationOpen: false });
    expect(await failure(server.join("late"))).toMatchObject({ code: "registration_closed" });
    await update({ registrationOpen: true });
    await server.join("late");
  });

  it("turns a logo into a square, transparent PNG and removes the old file", async () => {
    const svg = new Blob(
      [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16"><path d="M0 0h32v16H0z"/></svg>',
      ],
      { type: "image/svg+xml" },
    );
    const { logoUrl } = await boss.api.adminSetLogo({ file: svg });
    const response = await fetch(logoUrl ?? "");

    expect(response.headers.get("content-type")).toBe("image/png");
    const logo = sharp(Buffer.from(await response.arrayBuffer()));

    expect(await logo.metadata()).toMatchObject({ width: 512, height: 512, hasAlpha: true });
    const { data, info } = await logo.raw().toBuffer({ resolveWithObject: true });
    const alpha = (x: number, y: number) => data[(y * info.width + x) * info.channels + 3];

    expect([alpha(256, 5), alpha(256, 256)]).toEqual([0, 255]);

    const next = await boss.api.adminSetLogo({ file: await image() });

    expect(next.logoUrl).not.toBe(logoUrl);
    await until("the old file to go", async () => (await fetch(logoUrl ?? "")).status === 404);
    expect(await failure(boss.api.adminSetLogo({ file: new Blob(["x"]) }))).toMatchObject({
      status: 415,
    });
    expect((await boss.api.adminDeleteLogo()).logoUrl).toBeNull();
  });

  it("lists the team", async () => {
    await boss.api.adminSetRole({ params: { ref: "bob" }, body: { role: "moderator" } });
    const team = async () =>
      (await boss.api.adminListTeam()).items.map((m) => [m.user.handle, m.role]);

    expect(await team()).toEqual([
      ["boss", "admin"],
      ["bob", "moderator"],
    ]);
    await boss.api.adminSetRole({ params: { ref: "bob" }, body: { role: "user" } });
    expect(await team()).toEqual([["boss", "admin"]]);
  });
});
