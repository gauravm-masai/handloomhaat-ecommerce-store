import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { classify } from "@/modules/catalog/cleanup";
import { VARIATION_NAMES } from "@/modules/media/image-config";
import { deliver, IMAGE_RULES, kindOf, tryOnKey, variationNameOf } from "@/modules/media/image-delivery";
import { baseKey, identifierOf, masterKey, variationKey, versionHashOf } from "@/modules/media/image-keys";
import { processProductImage } from "@/modules/media/image-processor";
import { ImageRejected, inspectMaster, prepareFromMaster, storePrepared } from "@/modules/media/image-service";
import type { MediaStorage } from "@/modules/media/storage";

const ALL = ["THUMBNAIL", "SMALL", "MEDIUM", "LARGE", "XL", "XXL", "ZOOM"];
const picture = { baseKey: "products/HH-1/HH-1-front-1920/aaaaaaaaaaaaaaaaaaaaaaaa", kinds: ALL };
const sizeOf = (key: string) => key.split("/").pop();

describe("storage layout", () => {
  it("builds the folder and file names from the code, picture and version", () => {
    const base = baseKey("products", "HH-SAR-001", "HH-SAR-001-front-1920", "715f89a27431e3595902099f");
    expect(base).toBe("products/HH-SAR-001/HH-SAR-001-front-1920/715f89a27431e3595902099f");
    expect(variationKey(base, "thumbnail")).toBe(`${base}/thumbnail.webp`);
    expect(variationKey(base, "try-on")).toBe(`${base}/try-on.jpg`);
    expect(masterKey(base, "Front.JPG")).toBe(`${base}/master.jpg`);
    expect(identifierOf("HH-SAR-001-front-1920.jpg")).toBe("HH-SAR-001-front-1920");
  });

  it("refuses a code or picture name that could escape the folder", () => {
    expect(() => baseKey("products", "../x", "a", "b")).toThrow();
    expect(() => baseKey("products", "A", "a/b", "c")).toThrow();
  });

  it("gives the same folder to the same original and a new one to a different original", () => {
    expect(versionHashOf("abc")).toBe(versionHashOf("abc"));
    expect(versionHashOf("abc")).not.toBe(versionHashOf("abd"));
    expect(versionHashOf("abc")).toMatch(/^[0-9a-f]{24}$/);
  });
});

describe("choosing a stored size", () => {
  it("follows the places the brief lists", () => {
    const main = (use: keyof typeof IMAGE_RULES) => sizeOf(deliver(picture, use)!.key);
    expect(main("autocomplete")).toBe("thumbnail.webp");
    expect(main("miniCart")).toBe("thumbnail.webp");
    expect(main("cart")).toBe("thumbnail.webp");
    expect(main("checkout")).toBe("thumbnail.webp");
    expect(main("orderHistory")).toBe("thumbnail.webp");
    expect(main("wishlist")).toBe("small.webp");
    expect(main("listing")).toBe("large.webp");
    expect(main("homeCard")).toBe("large.webp");
    expect(main("recent")).toBe("medium.webp");
    expect(main("gallery")).toBe("xl.webp");
    expect(main("fullscreen")).toBe("zoom.webp");
    expect(main("zoom")).toBe("zoom.webp");
  });

  it("offers a sharper size for high-density screens, smallest first", () => {
    const widths = deliver(picture, "cart")!.candidates.map((c) => c.width);
    expect(widths).toEqual([160, 320]);
    const gallery = deliver(picture, "gallery")!.candidates.map((c) => c.width);
    expect(gallery).toEqual([480, 640, 960, 1280]);
  });

  it("never sends the full-size file to a small card", () => {
    for (const use of ["autocomplete", "cart", "wishlist", "listing", "homeCard", "recent"] as const) {
      expect(deliver(picture, use)!.candidates.map((c) => sizeOf(c.key))).not.toContain("zoom.webp");
    }
  });

  it("falls back to the nearest larger size, then the nearest smaller, when a size was never made", () => {
    const small = { baseKey: picture.baseKey, kinds: ["THUMBNAIL", "SMALL"] };
    expect(sizeOf(deliver(small, "gallery")!.key)).toBe("small.webp");
    const noThumb = { baseKey: picture.baseKey, kinds: ["SMALL", "LARGE"] };
    expect(sizeOf(deliver(noThumb, "cart")!.key)).toBe("small.webp");
    expect(deliver({ baseKey: picture.baseKey, kinds: [] }, "cart")).toBeNull();
  });

  it("gives a stable pixel size for the layout", () => {
    expect(deliver(picture, "gallery")).toMatchObject({ width: 960, height: 1200 });
  });

  it("finds the try-on file only when there is one", () => {
    expect(tryOnKey(picture)).toBeNull();
    expect(tryOnKey({ ...picture, kinds: [...ALL, "TRY_ON"] })).toBe(`${picture.baseKey}/try-on.jpg`);
  });

  it("converts between enum values and size names", () => {
    expect(VARIATION_NAMES.map(kindOf)).toEqual([...ALL, "TRY_ON"]);
    expect(variationNameOf("TRY_ON")).toBe("try-on");
    expect(variationNameOf("NOPE")).toBeNull();
  });
});

async function jpeg(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: "#a33" } }).jpeg().toBuffer();
}

describe("the shared image processor", () => {
  it("makes every size from a large original, and a try-on file when asked", async () => {
    const result = await processProductImage(await jpeg(1920, 2400), { tryOn: true });
    expect(result.variants.map((v) => v.name)).toEqual([...VARIATION_NAMES]);
    expect(result.variants.filter((v) => v.name !== "try-on").every((v) => v.contentType === "image/webp")).toBe(true);
    expect(result.variants.find((v) => v.name === "try-on")?.contentType).toBe("image/jpeg");
    expect(result.warnings).toEqual([]);
  });

  it("never enlarges: a small original only gets the sizes it can fill, and says so", async () => {
    const result = await processProductImage(await jpeg(400, 500));
    expect(result.variants.map((v) => v.name)).toEqual(["thumbnail", "small"]);
    expect(result.warnings.join(" ")).toMatch(/medium skipped due to insufficient resolution/);
  });

  it("corrects a sideways phone photo", async () => {
    const sideways = await sharp({ create: { width: 2400, height: 1920, channels: 3, background: "#33a" } })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const result = await processProductImage(sideways);
    expect(result.originalWidth).toBe(1920);
    expect(result.originalHeight).toBe(2400);
  });
});

describe("a manager's upload", () => {
  it("checks the real picture, not its name", async () => {
    const png = await sharp({ create: { width: 800, height: 1000, channels: 3, background: "#333" } }).png().toBuffer();
    await expect(inspectMaster(png, "front.jpg")).rejects.toBeInstanceOf(ImageRejected);
    await expect(inspectMaster(Buffer.from("junk"), "front.jpg")).rejects.toThrow(/not a readable image/);
    await expect(inspectMaster(await jpeg(100, 100), "tiny.jpg")).rejects.toThrow(/at least 200/);
    await expect(inspectMaster(png, "front.png")).resolves.toMatchObject({ mimeType: "image/png", width: 800 });
  });

  it("makes one prepared picture with versioned keys, checksums and no manual sizes", async () => {
    const prepared = await prepareFromMaster({ owner: "products", ownerCode: "HH-9", fileName: "HH-9-front.jpg", bytes: await jpeg(1280, 1600), tryOn: false });
    expect(prepared.baseKey).toMatch(/^products\/HH-9\/HH-9-front\/[0-9a-f]{24}$/);
    expect(prepared.masterKey).toBe(`${prepared.baseKey}/master.jpg`);
    expect(prepared.variations.map((v) => v.name)).toEqual(["thumbnail", "small", "medium", "large", "xl", "xxl"]);
    expect(prepared.warnings.join(" ")).toMatch(/zoom skipped/);
    expect(prepared.variations.every((v) => /^[0-9a-f]{64}$/.test(v.checksum) && v.sizeBytes > 0)).toBe(true);
  });

  it("uploads what is missing and reuses what is already stored", async () => {
    const stored = new Map<string, number>();
    const calls: string[] = [];
    const storage = {
      list: async (bucket: string, folder: string) =>
        [...stored].filter(([k]) => k.startsWith(`${bucket}:${folder}/`)).map(([k, size]) => ({ key: k.split(":")[1]!, size })),
      upload: async (bucket: string, key: string, bytes: Buffer) => {
        stored.set(`${bucket}:${key}`, bytes.length);
        calls.push(`${bucket}:${key}`);
      },
    } as unknown as MediaStorage;

    const prepared = await prepareFromMaster({ owner: "weavers", ownerCode: "WT", fileName: "WT-a.jpg", bytes: await jpeg(800, 1000), fit: "cover" });
    const first = await storePrepared(storage, prepared);
    expect(first.uploaded).toBe(prepared.variations.length + 1); // sizes plus the original
    expect(calls.some((c) => c.startsWith("masters:"))).toBe(true);
    expect(calls.filter((c) => c.startsWith("public:"))).toHaveLength(prepared.variations.length);

    calls.length = 0;
    const again = await storePrepared(storage, prepared);
    expect(again.uploaded).toBe(0);
    expect(again.reused).toBe(prepared.variations.length + 1);
    expect(calls).toEqual([]);
  });
});

describe("telling old storage files from new", () => {
  it("keeps what the database uses and finds old-layout and abandoned files", () => {
    const current = "products/HH-1/HH-1-front/aaaaaaaaaaaaaaaaaaaaaaaa/thumbnail.webp";
    const orphan = "products/HH-1/HH-1-front/bbbbbbbbbbbbbbbbbbbbbbbb/thumbnail.webp";
    const legacy = "products/HH-1/HH-1-front.jpg";
    const objects = [current, orphan, legacy, "weavers/WV001/WV001-a.jpg"].map((key) => ({ key, size: 10 }));
    const result = classify(objects, new Set([current]));
    expect(result.referenced.map((o) => o.key)).toEqual([current]);
    expect(result.orphaned.map((o) => o.key)).toEqual([orphan]);
    expect(result.legacy.map((o) => o.key)).toEqual([legacy, "weavers/WV001/WV001-a.jpg"]);
  });
});
