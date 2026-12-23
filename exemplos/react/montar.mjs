import { build } from "esbuild";
import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL(".", import.meta.url));

await rm(raiz + "dist", { recursive: true, force: true });
await build({
  absWorkingDir: raiz,
  entryPoints: ["src/principal.tsx"],
  outdir: "dist",
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  jsx: "automatic",
  minify: true,
  chunkNames: "partes/[name]-[hash]",
  define: { "process.env.NODE_ENV": '"production"' },
});
