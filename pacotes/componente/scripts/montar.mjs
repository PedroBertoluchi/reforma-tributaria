import { build } from "esbuild";
import { copyFile, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));

await rm(raiz + "dist", { recursive: true, force: true });
await build({
  absWorkingDir: raiz,
  entryPoints: { index: "src/index.ts", logica: "src/logica.ts", sugestoes: "src/sugestoes.ts" },
  outdir: "dist",
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  chunkNames: "partes/[name]-[hash]",
  minify: true,
  charset: "utf8",
  legalComments: "none",
});
await copyFile(raiz + "src/tipos.d.ts", raiz + "dist/index.d.ts");
