import { describe, expect, it } from "vitest";
import { imageInfo } from "../src/lib/cms/image-info";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

describe("imageInfo", () => {
  it("reads PNG size", () => {
    const png = bytes([0x89], "PNG", [0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], "IHDR", [0, 0, 3, 0x20, 0, 0, 2, 0x58]);
    expect(imageInfo(png)).toEqual({ mime: "image/png", ext: "png", width: 800, height: 600 });
  });
  it("reads GIF size", () => {
    expect(imageInfo(bytes("GIF89a", [0x40, 0x01, 0xf0, 0x00], [0, 0]))).toMatchObject({ ext: "gif", width: 320, height: 240 });
  });
  it("reads JPEG size from the frame header", () => {
    const jpg = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0], [0xff, 0xc0, 0, 17, 8, 0x01, 0xc2, 0x02, 0x80], new Array(12).fill(0));
    expect(imageInfo(jpg)).toMatchObject({ mime: "image/jpeg", width: 640, height: 450 });
  });
  it("rejects SVG and other files", () => {
    expect(imageInfo(bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(imageInfo(bytes("%PDF-1.7 hello world"))).toBeNull();
  });
});
