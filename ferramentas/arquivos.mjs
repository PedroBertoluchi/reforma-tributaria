import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ordenar } from "./ordem.mjs";

export const raiz = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function gravar(caminho, texto) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, texto);
}

export function gravarJson(caminho, valor) {
  gravar(caminho, JSON.stringify(ordenar(valor)) + "\n");
}

export function sha256(caminho) {
  return createHash("sha256").update(readFileSync(caminho)).digest("hex");
}

export const lerJson = (caminho) => JSON.parse(readFileSync(resolve(raiz, caminho), "utf8"));

export function tentarJson(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
}
