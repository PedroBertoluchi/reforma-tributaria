import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const ler = (nome) => JSON.parse(readFileSync(new URL(`../../../dados/${nome}.json`, import.meta.url), "utf8"));
const literal = (valor) => JSON.stringify(JSON.stringify(valor));
const texto = (nome, valor) => `export const ${nome}: string = ${literal(valor)};`;
const gravar = (arquivo, ...linhas) =>
  writeFileSync(new URL(`../src/gerado/${arquivo}.ts`, import.meta.url), linhas.map((linha) => `${linha}\n`).join(""));

mkdirSync(new URL("../src/gerado/", import.meta.url), { recursive: true });

const { erros, tabelas } = ler("nucleo");
const complementos = ler("complementos");
gravar("nucleo", texto("NUCLEO", { erros, tabelas }));
const seletivo = { linhas: complementos.seletivo, semPercentualFixo: complementos.seletivoSemPercentualFixo };
gravar(
  "complementos",
  texto("COMPLEMENTOS", complementos.aliquotas),
  texto("COBRANCA", complementos.cobranca),
  texto("SELETIVO", seletivo),
);

const catalogo = ler("catalogo");
const pares = (nome, chave, descricao) => {
  const { colunas, linhas } = catalogo[nome];
  return linhas.map((linha) => [linha[colunas.indexOf(chave)], linha[colunas.indexOf(descricao)]]);
};
const nomes = {
  municipios: pares("municipios", "codigo", "nome"),
  classificacoes: pares("classificacoes", "id", "descricao"),
  situacoes: pares("situacoesTributarias", "id", "descricao"),
};
gravar("nomes", texto("NOMES", nomes));
const nomenclaturas = { ncm: pares("ncm", "codigo", "descricao"), nbs: pares("nbs", "codigo", "descricao") };
gravar("catalogo", texto("CATALOGO", nomenclaturas));

const { motor, base, dataBase, motorSimples } = ler("versao");
gravar("versao", `export const VERSAO = ${JSON.stringify({ motor, base, data: dataBase, motorSimples })} as const;`);
gravar("simples", texto("SIMPLES", ler("simples")));
