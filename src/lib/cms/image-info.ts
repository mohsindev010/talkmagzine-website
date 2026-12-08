/**
 * Identifies an uploaded image from its bytes (never from the file name or the browser's
 * claimed type) and reads its pixel size. SVG is not accepted: it can carry scripts.
 */
export type ImageInfo = { mime: string; ext: string; width: number | null; height: number | null };

export function imageInfo(b: Uint8Array): ImageInfo | null {
  const u16be = (o: number) => (b[o] << 8) | b[o + 1];
  const u16le = (o: number) => b[o] | (b[o + 1] << 8);
  const u32be = (o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (b.length < 12) return null;

  // PNG
  if (b[0] === 0x89 && ascii(1, 3) === "PNG") {
    return { mime: "image/png", ext: "png", width: b.length >= 24 ? u32be(16) : null, height: b.length >= 24 ? u32be(20) : null };
  }
  // GIF
  if (ascii(0, 4) === "GIF8") return { mime: "image/gif", ext: "gif", width: u16le(6), height: u16le(8) };
  // JPEG: walk the segments to the first start-of-frame marker.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) { o++; continue; }
      const marker = b[o + 1];
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { o += 2; continue; }
      const len = u16be(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { mime: "image/jpeg", ext: "jpg", width: u16be(o + 7), height: u16be(o + 5) };
      }
      o += 2 + len;
    }
    return { mime: "image/jpeg", ext: "jpg", width: null, height: null };
  }
  // WebP
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP" && b.length >= 30) {
    const kind = ascii(12, 4);
    if (kind === "VP8X") return { mime: "image/webp", ext: "webp", width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)), height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)) };
    if (kind === "VP8 ") return { mime: "image/webp", ext: "webp", width: u16le(26) & 0x3fff, height: u16le(28) & 0x3fff };
    if (kind === "VP8L") {
      const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
      return { mime: "image/webp", ext: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    return { mime: "image/webp", ext: "webp", width: null, height: null };
  }
  // AVIF (ISO-BMFF "ftyp" box with an avif/avis brand)
  if (ascii(4, 4) === "ftyp" && /avi[fs]/.test(ascii(8, Math.min(32, b.length - 8)))) {
    return { mime: "image/avif", ext: "avif", width: null, height: null };
  }
  return null;
}
