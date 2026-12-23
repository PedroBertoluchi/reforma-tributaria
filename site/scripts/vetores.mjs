import { readdir, readFile } from "node:fs/promises";
import { numeroBr } from "./html.mjs";

const CONJUNTOS = {
  "regime-geral": "Venda pelo regime normal",
  observabilidade: "Venda com erro, apontado item por item",
  "simples-nacional": "Simples Nacional",
  "base-calculo": "Valor sobre o qual se calcula o imposto",
  pedagio: "Pedágio",
  "base-alterada": "Regras inventadas para testar mudanças",
  regressao: "Erros que já corrigimos",
};
const TABELAS_DE_APOIO = "linhas.json";

async function contarCasos(pasta) {
  const arquivos = (await readdir(pasta)).filter((nome) => nome !== TABELAS_DE_APOIO);
  const conteudos = await Promise.all(arquivos.map((nome) => readFile(pasta + "/" + nome, "utf8")));
  return conteudos.reduce((total, conteudo) => total + JSON.parse(conteudo).length, 0);
}

export async function contarVetores(vetores) {
  const pastas = await readdir(vetores);
  const semNome = pastas.filter((pasta) => !(pasta in CONJUNTOS));
  if (semNome.length > 0) throw new Error("conjunto de vetores sem nome na página: " + semNome.join(", "));
  const conjuntos = await Promise.all(
    pastas.map(async (pasta) => ({ nome: CONJUNTOS[pasta], casos: await contarCasos(vetores + pasta) })),
  );
  return conjuntos.sort((a, b) => b.casos - a.casos);
}

export const linhasDosConjuntos = (conjuntos) =>
  conjuntos.map(({ nome, casos }) => `<tr><th scope="row">${nome}</th><td>${numeroBr(casos)}</td></tr>`).join("");

export const totalDosConjuntos = (conjuntos) => numeroBr(conjuntos.reduce((total, { casos }) => total + casos, 0));
