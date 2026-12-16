// Profile and portfolio editing against the development database. Storage is a fake
// held in memory. Everything made is fictional and removed afterwards.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { purgeStaff } from "../support/staff";
import { getDb } from "@/lib/db";
import { AccessDenied } from "@/modules/access/guard";
import { ROLE_CODES } from "@/modules/access/permissions";
import { seedRoles } from "@/modules/access/setup";
import { addPortfolioPhoto, getOwnMakerId, getProfile, saveProfile, type Profile } from "@/modules/artisans/profile";
import { createMaker } from "@/modules/artisans/service";
import type { MediaStorage } from "@/modules/media/storage";
import { getWeaver } from "@/modules/storefront/weaver";

vi.mock("server-only", () => ({}));
if (existsSync(".env")) process.loadEnvFile(".env");
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

const db = getDb();
const marker = `profile${Date.now()}`;
const actors: Record<string, string> = {};
let mine = "";
let other = "";

const stored: string[] = [];
const storage = () => ({ list: async () => [], upload: async (_bucket: string, key: string) => void stored.push(key) }) as unknown as MediaStorage;
const broken = () =>
  ({
    list: async () => [],
    upload: async () => {
      throw new Error("storage is down");
    },
  }) as unknown as MediaStorage;
const photo = (red: number, width = 800, height = 1000) => sharp({ create: { width, height, channels: 3, background: { r: red, g: 80, b: 60 } } }).jpeg().toBuffer();

async function actor(name: string, roleCode: string, weaverId?: string) {
  const role = await db.role.findUniqueOrThrow({ where: { code: roleCode }, select: { id: true } });
  const user = await db.staffUser.create({ data: { name, email: `${name}.${marker}@staff-test.invalid`, weaverId, roles: { create: { roleId: role.id } } }, select: { id: true } });
  actors[name] = user.id;
}

const draft = (p: Profile, extra: Record<string, unknown> = {}) => ({
  name: p.name,
  location: p.location,
  state: p.state,
  specialities: p.specialities,
  story: p.story,
  photos: p.photos.map(({ id, altText, caption }) => ({ id, altText, caption })),
  removed: [] as string[],
  ...extra,
});
const read = async (who = "manager") => (await getProfile(actors[who], mine))!;

beforeAll(async () => {
  await seedRoles(db);
  await actor("manager", ROLE_CODES.artisanManager);
  const make = async (name: string) => {
    const id = randomUUID();
    await createMaker(actors.manager, { id, name: `${name} ${marker}`, location: "Pochampally", state: "Telangana", specialities: "Ikat", story: "A fictional maker." });
    return id;
  };
  mine = await make("Mine");
  other = await make("Other");
  await actor("artisan", ROLE_CODES.artisan, mine);
  await actor("unlinked", ROLE_CODES.artisan);
  await actor("catalog", ROLE_CODES.catalog);
});

afterAll(async () => {
  await purgeStaff(db, marker);
  await db.weaver.deleteMany({ where: { name: { contains: marker } } });
  await db.$disconnect();
});

describe("who may edit a profile", () => {
  it("lets an artisan reach only their own maker", async () => {
    expect(await getOwnMakerId(actors.artisan)).toBe(mine);
    expect(await getOwnMakerId(actors.unlinked)).toBeNull();
    const theirs = (await getProfile(actors.manager, other))!;
    await expect(getProfile(actors.artisan, other)).rejects.toThrow(AccessDenied);
    await expect(saveProfile(actors.artisan, other, theirs.version, draft(theirs, { story: "Taken over" }))).rejects.toThrow(AccessDenied);
    await expect(addPortfolioPhoto(actors.artisan, other, theirs.version, await photo(1), storage)).rejects.toThrow(AccessDenied);
    for (const who of ["unlinked", "catalog"]) await expect(getProfile(actors[who], mine), who).rejects.toThrow(AccessDenied);
    expect((await getProfile(actors.manager, other))!.story).toBe("A fictional maker.");
  });
});

describe("one record for artisan and manager", () => {
  it("shows each one's change, records who made it and refuses a stale save", async () => {
    const opened = await read();
    const saved = await saveProfile(actors.artisan, mine, opened.version, draft(opened, { story: "Told by the artisan." }));
    expect(saved).toMatchObject({ ok: true, profile: { story: "Told by the artisan.", version: opened.version + 1 } });

    expect(await saveProfile(actors.manager, mine, opened.version, draft(opened, { location: "Koyalagudem" }))).toEqual({ ok: false, problem: "conflict" });
    expect((await read()).location).toBe("Pochampally");

    const now = await read();
    await saveProfile(actors.manager, mine, now.version, draft(now, { location: "Koyalagudem" }));
    expect(await read("artisan")).toMatchObject({ story: "Told by the artisan.", location: "Koyalagudem" });

    const log = await db.auditLog.findMany({ where: { target: `weaver:${mine}`, action: "artisan.profile.update" }, orderBy: { createdAt: "asc" } });
    expect(log.map((l) => l.actorId)).toEqual([actors.artisan, actors.manager]);
    expect(log[1].changes).toMatchObject({ before: { location: "Pochampally" }, after: { location: "Koyalagudem", editedAs: "manager" } });
  });
});

describe("portfolio", () => {
  it("adds, describes, reorders and removes photos, and the public page follows", async () => {
    let now = await read();
    expect(await addPortfolioPhoto(actors.artisan, mine, now.version, await photo(10), storage)).toMatchObject({ ok: true });
    now = await read();
    expect(await addPortfolioPhoto(actors.manager, mine, now.version, await photo(200), storage)).toMatchObject({ ok: true });
    now = await read();
    const [first, second] = now.photos;

    const words = [
      { id: second.id, altText: "Second shown first", caption: "A border" },
      { id: first.id, altText: first.altText, caption: "" },
    ];
    expect(await saveProfile(actors.artisan, mine, now.version, draft(now, { photos: words }))).toMatchObject({ ok: true });
    const shown = (await getWeaver(now.slug))!;
    expect(shown.portfolio.map((s) => s.title)).toEqual(["A border", first.altText]);
    expect(shown.hero?.alt).toBe("Second shown first");
    expect(Object.keys(shown)).not.toContain("login");

    now = await read();
    await saveProfile(actors.manager, mine, now.version, draft(now, { photos: now.photos.slice(1).map(({ id, altText, caption }) => ({ id, altText, caption })), removed: [second.id] }));
    expect((await read()).photos.map((p) => p.id)).toEqual([first.id]);
  });

  it("leaves no photo behind when a file is refused or storage fails", async () => {
    const before = await read();
    expect(await addPortfolioPhoto(actors.manager, mine, before.version, Buffer.from("not a picture"), storage)).toMatchObject({ problem: "image" });
    expect(await addPortfolioPhoto(actors.manager, mine, before.version, await photo(20, 500, 500), storage)).toMatchObject({ problem: "image" });
    expect(await addPortfolioPhoto(actors.manager, mine, before.version, await photo(10), storage)).toEqual({ ok: false, problem: "duplicate" });
    await expect(addPortfolioPhoto(actors.manager, mine, before.version, await photo(30), broken)).rejects.toThrow("storage is down");
    expect(await read()).toMatchObject({ version: before.version, photos: before.photos.map((p) => ({ id: p.id })) });
  });
});
