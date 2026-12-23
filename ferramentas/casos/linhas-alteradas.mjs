import { CBS, IBS_MUN, IBS_UF, SELETIVO } from "./tributos.mjs";

export const primeiroId = 900001;

const linha = (id, campos, inicio, fim = null) => ({ id: primeiroId + id, ...campos, inicio, fim });

const deReferencia = (id, tributo, valor, inicio, fim) => linha(id, { tributo, valor }, inicio, fim);

function propria({ id, referencia, uf = null, municipio = null, formaAplicacao, valor, inicio = "2026-01-01", fim }) {
  const idDaReferencia = referencia < 100 ? referencia : primeiroId + referencia - 100;
  return linha(id, { referencia: idDaReferencia, uf, municipio, valor, formaAplicacao }, inicio, fim);
}

const adValorem = (id, valor, inicio, fim) => linha(id, { classificacao: null, tributo: SELETIVO, valor }, inicio, fim);

const adValoremDaClassificacao = (id, tributo, valor) =>
  linha(id, { classificacao: 6, tributo, valor }, "2026-07-01", "2026-12-31");

const servico = (id, nbs, aliquota, inicio = "2027-01-01", fim = null) =>
  linha(id, { nbs, aliquota: primeiroId + aliquota }, inicio, fim);

const produto = (id, ncm, aliquota, inicio = "2027-01-01", fim = null) =>
  linha(id, { ncm, aliquota: primeiroId + aliquota }, inicio, fim);

const aliquotasReferencia = [
  deReferencia(0, CBS, 8.8, "2027-01-01", "2027-06-30"),
  deReferencia(1, CBS, 8.5, "2027-07-01", "2028-12-31"),
  deReferencia(2, CBS, 8.7, "2029-01-01", "2032-12-31"),
  deReferencia(3, CBS, 8.9, "2033-01-01", "2033-12-31"),
  deReferencia(10, IBS_UF, 0.05, "2027-01-01", "2028-12-31"),
  deReferencia(11, IBS_UF, 1.77, "2029-01-01", "2029-12-31"),
  deReferencia(12, IBS_UF, 3.54, "2030-01-01", "2030-12-31"),
  deReferencia(13, IBS_UF, 5.31, "2031-01-01", "2032-12-31"),
  deReferencia(14, IBS_UF, 17.7, "2033-01-01", "2033-12-31"),
  deReferencia(20, IBS_MUN, 0.05, "2027-01-01", "2028-12-31"),
  deReferencia(21, IBS_MUN, 0.3333, "2029-01-01", "2030-12-31"),
  deReferencia(22, IBS_MUN, 0.6, "2032-01-01", "2032-12-31"),
  deReferencia(23, IBS_MUN, 2.9876, "2033-01-01", "2033-12-31"),
];

const aliquotasPadrao = [
  { id: 0, referencia: 1, formaAplicacao: "SUBSTITUICAO", valor: 1.2, inicio: "2026-07-01", fim: "2026-12-31" },
  { id: 1, referencia: 2, uf: 43, formaAplicacao: "ACRESCIMO", valor: 1.5 },
  { id: 2, referencia: 3, municipio: 4314902, formaAplicacao: "ACRESCIMO", valor: 0.5 },
  {
    id: 3,
    referencia: 2,
    uf: 35,
    formaAplicacao: "SUBSTITUICAO",
    valor: 9.75,
    inicio: "2026-04-15",
    fim: "2026-12-31",
  },
  { id: 4, referencia: 3, municipio: 3550308, formaAplicacao: "SUBSTITUICAO", valor: 2.25, fim: "2026-12-31" },
  { id: 5, referencia: 2, uf: 31, formaAplicacao: "DECRESCIMO", valor: 0.04, inicio: "2026-03-01", fim: "2026-09-30" },
  { id: 6, referencia: 2, uf: 33, formaAplicacao: "DECRESCIMO", valor: 5 },
  { id: 7, referencia: 3, municipio: 2927408, formaAplicacao: "DECRESCIMO", valor: 0.01 },
  { id: 8, referencia: 2, uf: 41, municipio: 4106902, formaAplicacao: "SUBSTITUICAO", valor: 50 },
  { id: 9, referencia: 2, uf: 23, formaAplicacao: "ACRESCIMO", valor: 1 },
  { id: 10, referencia: 2, uf: 23, formaAplicacao: "ACRESCIMO", valor: 2, inicio: "2026-06-01" },
  { id: 11, referencia: 2, uf: 53, formaAplicacao: "SUBSTITUICAO", valor: 0.1234 },
  { id: 12, referencia: 3, municipio: 5300108, formaAplicacao: "ACRESCIMO", valor: 0.0567 },
  { id: 13, referencia: 2, uf: 13, formaAplicacao: "SUBSTITUICAO", valor: 0 },
  { id: 14, referencia: 1, uf: 41, formaAplicacao: "SUBSTITUICAO", valor: 33 },
  { id: 20, referencia: 101, formaAplicacao: "ACRESCIMO", valor: 0.25, inicio: "2027-09-01", fim: "2028-12-31" },
  { id: 21, referencia: 102, formaAplicacao: "SUBSTITUICAO", valor: 9.1, inicio: "2029-01-01", fim: "2029-12-31" },
  {
    id: 22,
    referencia: 110,
    uf: 43,
    formaAplicacao: "SUBSTITUICAO",
    valor: 0.07,
    inicio: "2027-01-01",
    fim: "2027-12-31",
  },
  { id: 23, referencia: 111, uf: 43, formaAplicacao: "ACRESCIMO", valor: 0.2, inicio: "2029-01-01", fim: "2029-12-31" },
  { id: 24, referencia: 114, uf: 43, formaAplicacao: "DECRESCIMO", valor: 0.7, inicio: "2033-01-01" },
  {
    id: 25,
    referencia: 120,
    municipio: 4314902,
    formaAplicacao: "ACRESCIMO",
    valor: 0.02,
    inicio: "2028-01-01",
    fim: "2028-12-31",
  },
  {
    id: 26,
    referencia: 121,
    municipio: 4314902,
    formaAplicacao: "SUBSTITUICAO",
    valor: 0.6543,
    inicio: "2029-01-01",
    fim: "2030-12-31",
  },
  { id: 27, referencia: 123, municipio: 4314902, formaAplicacao: "ACRESCIMO", valor: 1.1111, inicio: "2033-01-01" },
  {
    id: 28,
    referencia: 121,
    municipio: 3550308,
    formaAplicacao: "DECRESCIMO",
    valor: 0.1,
    inicio: "2029-07-01",
    fim: "2030-12-31",
  },
  {
    id: 29,
    referencia: 112,
    uf: 31,
    formaAplicacao: "SUBSTITUICAO",
    valor: 4.5,
    inicio: "2030-01-01",
    fim: "2030-12-31",
  },
  { id: 30, referencia: 113, uf: 31, formaAplicacao: "ACRESCIMO", valor: 0.5, inicio: "2031-07-01", fim: "2032-12-31" },
  {
    id: 31,
    referencia: 120,
    municipio: 4106902,
    formaAplicacao: "SUBSTITUICAO",
    valor: 0.9,
    inicio: "2027-01-01",
    fim: "2033-12-31",
  },
];

const aliquotasAdValorem = [
  adValorem(0, 3.5, "2027-01-01", "2033-12-31"),
  adValorem(1, 12.25, "2027-07-01"),
  adValorem(2, null, "2027-01-01"),
  adValorem(3, 0, "2027-01-01"),
  adValorem(4, 7.5, "2027-01-01", "2028-12-31"),
  adValorem(5, 22.12345, "2027-07-01"),
  adValoremDaClassificacao(10, CBS, 7.25),
  adValoremDaClassificacao(11, IBS_UF, 0.35),
  adValoremDaClassificacao(12, IBS_MUN, 0.05),
];

const aliquotasAdValoremServico = [
  servico(0, "101011100", 0),
  servico(1, "10102", 1, "2027-07-01"),
  servico(2, "101031000", 2),
  servico(3, "101040000", 3),
  servico(4, "10105", 0),
  servico(5, "101051100", 1),
  servico(6, "10106", 0, "2029-01-01", "2029-12-31"),
  servico(7, "114011100", 1),
  servico(8, "11806", 0),
  servico(20, "126011000", 10, "2026-07-01", "2026-12-31"),
  servico(21, "126011000", 11, "2026-07-01", "2026-12-31"),
  servico(22, "126011000", 12, "2026-07-01", "2026-12-31"),
];

const excecoesAdValoremServico = [
  linha(0, { nbs: "101021100", vinculo: primeiroId + 1 }, "2027-01-01"),
  linha(1, { nbs: "118", vinculo: primeiroId + 8 }, "2028-01-01", "2028-12-31"),
];

const aliquotasAdValoremProduto = [
  produto(0, "88026000", 4),
  produto(1, "88021100", 5, "2027-07-01"),
  produto(2, "89031100", 4),
  produto(3, "33030010", 1, "2027-07-01"),
  produto(4, "87032100", 4, "2028-01-01"),
  produto(5, "22030000", 4),
  produto(6, "2201", 0, "2029-01-01", "2029-12-31"),
];

const aliquotasAdRem = [
  linha(0, { tributo: SELETIVO, unidade: 2, valor: 1.5 }, "2027-01-01", "2033-12-31"),
  linha(1, { tributo: SELETIVO, unidade: 5, valor: 0.45678 }, "2027-01-01"),
  linha(2, { tributo: SELETIVO, unidade: primeiroId, valor: 2.75 }, "2027-01-01"),
  linha(3, { tributo: SELETIVO, unidade: 4, valor: null }, "2027-01-01"),
];

const aliquotasAdRemProduto = [
  produto(0, "24021000", 0, "2027-07-01"),
  produto(1, "24022000", 1, "2028-01-01"),
  produto(2, "22030000", 1),
  produto(3, "22019000", 2),
  produto(4, "33030010", 3, "2029-01-01"),
];

const excecoesNbsAplicavel = [
  linha(0, { nbs: "115012000", vinculo: 102 }, "2027-07-01"),
  linha(1, { nbs: "123011100", vinculo: 9 }, "2026-07-01", "2026-12-31"),
  linha(2, { nbs: "122011100", vinculo: 1 }, "2026-01-01"),
  linha(3, { nbs: "111032100", vinculo: 55 }, "2028-01-01"),
];

function idExistente(tabelas, tabela, filtro) {
  const achada = tabelas[tabela].find(filtro);
  if (!achada) throw new Error(`linha de partida não encontrada em ${tabela}`);
  return achada.id;
}

function excecoesAdValoremProduto(tabelas) {
  const vinculado = (ncm) =>
    idExistente(
      tabelas,
      "aliquotasAdValoremProduto",
      (aliquota) => aliquota.ncm === ncm && aliquota.inicio <= "2027-01-01",
    );
  const posicao = idExistente(tabelas, "aliquotasAdValoremProduto", (aliquota) => aliquota.ncm === "8903");
  const cervejas = tabelas.aliquotasAdValoremProduto.filter((aliquota) => aliquota.ncm === "22030000");
  return [
    linha(0, { ncm: "89032100", vinculo: vinculado("89032100") }, "2028-01-01"),
    linha(1, { ncm: "87032100", vinculo: vinculado("87032100") }, "2028-01-01"),
    ...cervejas.map((cerveja, i) => linha(2 + i, { ncm: "22030000", vinculo: cerveja.id }, "2027-01-01")),
    linha(10, { ncm: "88026000", vinculo: vinculado("88026000") }, "2027-01-01"),
    linha(11, { ncm: "88021100", vinculo: vinculado("88021100") }, "2027-07-01"),
    linha(12, { ncm: "89031100", vinculo: vinculado("89031100") }, "2027-01-01"),
    linha(13, { ncm: "89032100", vinculo: posicao }, "2029-01-01"),
    linha(20, { ncm: "22011000", vinculo: primeiroId + 6 }, "2029-01-01"),
  ];
}

function excecoesAdRemProduto(tabelas) {
  const vinculado = (ncm) => idExistente(tabelas, "aliquotasAdRemProduto", (aliquota) => aliquota.ncm === ncm);
  return [
    linha(0, { ncm: "24021000", vinculo: vinculado("24021000") }, "2027-07-01"),
    linha(1, { ncm: "24022000", vinculo: vinculado("24022000") }, "2028-01-01"),
    linha(2, { ncm: "22019000", vinculo: primeiroId + 3 }, "2030-01-01", "2030-12-31"),
  ];
}

export function linhasAlteradas({ tabelas }) {
  return {
    unidadesMedida: [linha(0, { sigla: "GL", UNMD_NOME: "Galão", UNMD_DESCRICAO: "Galão" }, "2027-01-01")],
    aliquotasReferencia,
    aliquotasPadrao: aliquotasPadrao.map(propria),
    aliquotasAdValorem,
    aliquotasAdValoremServico,
    excecoesAdValoremServico,
    aliquotasAdValoremProduto,
    excecoesAdValoremProduto: excecoesAdValoremProduto(tabelas),
    aliquotasAdRem,
    aliquotasAdRemProduto,
    excecoesAdRemProduto: excecoesAdRemProduto(tabelas),
    excecoesNbsAplicavel,
  };
}
