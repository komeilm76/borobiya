import { gzipSync } from "node:zlib";
import type { Plugin } from "vite";

type StaticOutput =
  | { type: "chunk"; code: string }
  | { type: "asset"; source: string | Uint8Array };

const GZIP_CONTENT_TYPES = /\.(?:css|html|js|json|mjs|svg)$/i;
const MIN_GZIP_BYTES = 1024;

export function gzipStaticAsset(
  fileName: string,
  content: string | Uint8Array
): { fileName: string; source: Uint8Array } | null {
  if (!GZIP_CONTENT_TYPES.test(fileName)) return null;
  const input = Buffer.from(content);
  if (input.byteLength < MIN_GZIP_BYTES) return null;
  const compressed = gzipSync(input, { level: 9 });
  if (compressed.byteLength >= input.byteLength) return null;
  return { fileName: `${fileName}.gz`, source: compressed };
}

function outputContent(file: StaticOutput): string | Uint8Array | null {
  if (file.type === "chunk") return file.code;
  return file.source;
}

/** Emit sidecar .gz files; nginx gzip_static serves them when the request accepts gzip. */
export function gzipStaticAssets(): Plugin {
  return {
    name: "borobiya-gzip-static-assets",
    apply: "build",
    generateBundle(_options, bundle) {
      const assets: Array<{ fileName: string; source: Uint8Array }> = [];
      for (const [fileName, output] of Object.entries(bundle)) {
        const content = outputContent(output);
        if (!content) continue;
        const compressed = gzipStaticAsset(fileName, content);
        if (compressed) assets.push(compressed);
      }
      for (const asset of assets) {
        this.emitFile({ type: "asset", fileName: asset.fileName, source: asset.source });
      }
    }
  };
}
