import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const pacote = fileURLToPath(new URL("..", import.meta.url));
const repositorio = join(pacote, "../..");
const IMPORTE_RELATIVO = /["'](\.{1,2}\/[^"']+)\.js["']/g;

async function compilar(destino) {
  const manifesto = createRequire(import.meta.url).resolve("typescript/package.json");
  const { bin } = JSON.parse(await readFile(manifesto, "utf8"));
  const opcoes = ["-p", join(pacote, "tsconfig.json"), "--noEmit", "false", "--declaration", "--emitDeclarationOnly"];
  const pastas = ["--rootDir", repositorio, "--outDir", destino];
  execFileSync(process.execPath, [join(dirname(manifesto), bin.tsc), ...opcoes, ...pastas], { stdio: "inherit" });
}

async function copiarAlcancaveis(origem, destino, arquivo, copiados = new Set()) {
  if (copiados.has(arquivo)) return;
  copiados.add(arquivo);
  const texto = await readFile(join(origem, arquivo), "utf8");
  await mkdir(dirname(join(destino, arquivo)), { recursive: true });
  await writeFile(join(destino, arquivo), texto);
  for (const [, importado] of texto.matchAll(IMPORTE_RELATIVO)) {
    await copiarAlcancaveis(origem, destino, join(dirname(arquivo), importado + ".d.ts"), copiados);
  }
}

export async function gerarDeclaracoes(destino) {
  const temporaria = await mkdtemp(join(tmpdir(), "reforma-declaracoes-"));
  try {
    await compilar(temporaria);
    await copiarAlcancaveis(join(temporaria, relative(repositorio, pacote), "src"), destino, "index.d.ts");
  } finally {
    await rm(temporaria, { recursive: true, force: true });
  }
}
