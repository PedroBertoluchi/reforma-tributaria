import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { cp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const dist = join(raiz, "dist");
const compilador = createRequire(import.meta.url).resolve("typescript/package.json");
const { bin } = JSON.parse(await readFile(compilador, "utf8"));

await rm(dist, { recursive: true, force: true });
await build({
  absWorkingDir: raiz,
  entryPoints: { index: "src/index.ts", calculadora: "src/calculadora.ts", "usar-calculadora": "src/usar-calculadora.ts" },
  outdir: "dist",
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  external: ["react", "react/*"],
  alias: { "@bertoluchi/reforma-tributaria-componente": "../componente/src/index.ts" },
  chunkNames: "partes/[name]-[hash]",
  minify: true,
  charset: "utf8",
  legalComments: "none",
});
execFileSync(process.execPath, [join(dirname(compilador), bin.tsc), "-p", join(raiz, "tsconfig.json"), "--emitDeclarationOnly"], { stdio: "inherit" });

await cp(join(raiz, "../typescript/dist"), join(dist, "motor"), { recursive: true, filter: (origem) => !/\.(js|map)$/.test(origem) });
await cp(join(raiz, "../componente/src/tipos.d.ts"), join(dist, "componente.d.ts"));
for (const nome of await readdir(dist)) {
  if (!nome.endsWith(".d.ts")) continue;
  const texto = await readFile(join(dist, nome), "utf8");
  await writeFile(
    join(dist, nome),
    texto.replaceAll('"@bertoluchi/reforma-tributaria-componente"', '"./componente.js"').replaceAll('"@bertoluchi/reforma-tributaria"', '"./motor/index.js"'),
  );
}
