import { build } from "esbuild";
import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gerarDeclaracoes } from "./declaracoes.mjs";
import { folhaComoTexto } from "./folha-como-texto.mjs";

const raiz = fileURLToPath(new URL("..", import.meta.url));

const opcoes = {
  absWorkingDir: raiz,
  bundle: true,
  splitting: true,
  format: "esm",
  target: "es2022",
  chunkNames: "partes/[name]-[hash]",
  minify: true,
  charset: "utf8",
  legalComments: "none",
  plugins: [folhaComoTexto],
};

await rm(raiz + "dist", { recursive: true, force: true });
await rm(raiz + "testes/dist", { recursive: true, force: true });
await build({ ...opcoes, entryPoints: { index: "src/index.ts" }, outdir: "dist" });
await build({
  ...opcoes,
  entryPoints: { "sem-dom": "testes/sem-dom.ts", sugestoes: "src/sugestoes.ts" },
  outdir: "testes/dist",
});
await gerarDeclaracoes(raiz + "dist");
