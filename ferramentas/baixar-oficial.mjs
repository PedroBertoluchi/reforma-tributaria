import { rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { pastaFonte, repositorios } from "./motor-oficial.mjs";
import { executar } from "./processo.mjs";

export function baixarOficial() {
  for (const { nome, url } of repositorios) {
    const destino = join(pastaFonte, nome);
    rmSync(destino, { recursive: true, force: true });
    executar("git", ["clone", "--quiet", "-c", "core.autocrlf=false", "-c", "core.eol=lf", url, destino]);
    console.log(`${nome} ${executar("git", ["-C", destino, "log", "-1", "--format=%H %cs"])}`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) baixarOficial();
