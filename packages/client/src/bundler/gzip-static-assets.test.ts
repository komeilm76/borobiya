import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { gzipStaticAsset } from "./gzip-static-assets";

describe("precompressed static assets", () => {
  it("creates a smaller valid gzip sidecar for sizeable text assets", () => {
    const js = `${"const startupPayload = 'Borobiya';\n".repeat(160)}`;
    const compressed = gzipStaticAsset("assets/index-abc123.js", js);
    expect(compressed?.fileName).toBe("assets/index-abc123.js.gz");
    expect(compressed).toBeDefined();
    expect(gunzipSync(compressed!.source).toString()).toBe(js);
    expect(compressed!.source.byteLength).toBeLessThan(Buffer.byteLength(js));
  });

  it("skips tiny, binary, and already-incompressible files", () => {
    expect(gzipStaticAsset("assets/tiny.js", "console.log(1)")).toBeNull();
    expect(gzipStaticAsset("assets/photo.png", new Uint8Array(4096))).toBeNull();
    let seed = 0x12345678;
    const noisy = Uint8Array.from({ length: 16_384 }, () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed >>> 24;
    });
    expect(gzipStaticAsset("assets/noisy.css", noisy)).toBeNull();
  });
});
