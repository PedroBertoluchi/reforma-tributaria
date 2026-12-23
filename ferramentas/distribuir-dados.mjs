import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { raiz } from "./arquivos.mjs";

const DADOS_DO_RUST = "pacotes/rust/dados";
const pacotesComLicenca = ["typescript", "componente", "react", "rust"];
const somenteConferir = process.argv.includes("--conferir");

function copiasDosDados() {
  const nomes = ["nucleo.json", "simples.json", "complementos.json", "versao.json", "catalogo.json"];
  return nomes.map((nome) => ({ origem: `dados/${nome}`, copia: `${DADOS_DO_RUST}/${nome}`, rotulo: nome }));
}

function copiasDasLicencas() {
  return pacotesComLicenca.flatMap((pacote) =>
    ["LICENSE", "AVISOS.md"].map((nome) => {
      const copia = `pacotes/${pacote}/${nome}`;
      return { origem: nome, copia, rotulo: copia };
    }),
  );
}

function iguais(origem, copia) {
  return existsSync(copia) && readFileSync(origem).equals(readFileSync(copia));
}

mkdirSync(join(raiz, DADOS_DO_RUST), { recursive: true });
for (const { origem, copia, rotulo } of [...copiasDosDados(), ...copiasDasLicencas()]) {
  if (!somenteConferir) {
    copyFileSync(join(raiz, origem), join(raiz, copia));
  } else if (!iguais(join(raiz, origem), join(raiz, copia))) {
    console.error(`copia diferente: ${rotulo}`);
    process.exitCode = 1;
  }
}
