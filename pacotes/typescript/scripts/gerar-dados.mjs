import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ler = (nome) => JSON.parse(readFileSync(new URL(`../../../dados/${nome}.json`, import.meta.url), "utf8"));
const { erros, tabelas } = ler("nucleo");
const literal = (valor) => JSON.stringify(JSON.stringify(valor));

const complementos = ler("complementos");
mkdirSync(new URL("../src/gerado/", import.meta.url), { recursive: true });
writeFileSync(
  new URL("../src/gerado/nucleo.ts", import.meta.url),
  `export const NUCLEO: string = ${literal({ erros, tabelas })};\nexport const COMPLEMENTOS: string = ${literal(complementos.aliquotas)};\n`,
);
writeFileSync(
  new URL("../src/gerado/complementos.ts", import.meta.url),
  `export const COBRANCA: string = ${literal(complementos.cobranca)};\nexport const SELETIVO: string = ${literal({ linhas: complementos.seletivo, semPercentualFixo: complementos.seletivoSemPercentualFixo })};\n`,
);

const catalogo = ler("catalogo");
const pares = (nome, chave, texto) => {
  const { colunas, linhas } = catalogo[nome];
  return linhas.map((l) => [l[colunas.indexOf(chave)], l[colunas.indexOf(texto)]]);
};
const nomes = {
  municipios: pares("municipios", "codigo", "nome"),
  classificacoes: pares("classificacoes", "id", "descricao"),
  situacoes: pares("situacoesTributarias", "id", "descricao"),
};
writeFileSync(new URL("../src/gerado/nomes.ts", import.meta.url), `export const NOMES: string = ${literal(nomes)};\n`);
writeFileSync(
  new URL("../src/gerado/catalogo.ts", import.meta.url),
  `export const CATALOGO: string = ${literal({ ncm: pares("ncm", "codigo", "descricao"), nbs: pares("nbs", "codigo", "descricao") })};\n`,
);
const { motor, base, dataBase, motorSimples } = ler("versao");
writeFileSync(new URL("../src/gerado/versao.ts", import.meta.url), `export const VERSAO = ${JSON.stringify({ motor, base, data: dataBase, motorSimples })} as const;\n`);
writeFileSync(new URL("../src/gerado/simples.ts", import.meta.url), `export const SIMPLES: string = ${literal(ler("simples"))};\n`);
