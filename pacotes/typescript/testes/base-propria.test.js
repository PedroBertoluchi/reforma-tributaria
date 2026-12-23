import assert from "node:assert/strict";
import { test } from "node:test";
import { nucleoEmbutido } from "../dist/dados.js";
import { Calculadora } from "../dist/index.js";

const INICIO = "2026-01-01";
const NBS = "115012000";

function alterada(linhas) {
  const nucleo = structuredClone(nucleoEmbutido());
  for (const [tabela, novas] of Object.entries(linhas)) {
    const t = nucleo.tabelas[tabela];
    t.linhas.push(...novas.map((linha) => t.colunas.map((c) => linha[c] ?? null)));
  }
  return new Calculadora(nucleo);
}

const operacao = (dh, item) =>
  JSON.stringify({
    id: "a",
    versao: "1",
    dhFatoGerador: `${dh}T10:00:00-03:00`,
    municipio: 4314902,
    uf: "RS",
    itens: [{ numero: 1, baseCalculo: 1000, ...item }],
  });
const integral = operacao("2026-03-01", { cst: "000", cClassTrib: "000001" });
const grupo = (r) => {
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  return r.corpo.objetos[0].tribCalc.IBSCBS.gIBSCBS;
};
const propria = (id, referencia, uf, municipio, valor, formaAplicacao, inicio = INICIO) => ({
  id,
  referencia,
  uf,
  municipio,
  valor,
  formaAplicacao,
  inicio,
});

test("alíquota própria por ente: acréscimo, decréscimo e substituição", () => {
  const calc = alterada({
    aliquotasPadrao: [
      propria(1, 1, null, null, "1.1", "SUBSTITUICAO"),
      propria(2, 2, 43, null, "1.5", "ACRESCIMO"),
      propria(3, 3, null, 4314902, "0.5", "ACRESCIMO"),
    ],
  });
  const g = grupo(calc.executar("regime-geral", integral));
  assert.equal(g.gCBS.pCBS, "1.10");
  assert.equal(g.gIBSUF.pIBSUF, "1.60");
  assert.equal(g.gIBSMun.pIBSMun, "0.50");
  assert.equal(g.gCBS.vCBS, "11.00");
  assert.equal(g.gIBSUF.vIBSUF, "16.00");
  assert.equal(g.gIBSMun.vIBSMun, "5.00");
  const menos = alterada({
    aliquotasPadrao: [propria(1, 2, 43, null, "0.04", "DECRESCIMO")],
  });
  assert.equal(grupo(menos.executar("regime-geral", integral)).gIBSUF.pIBSUF, "0.06");
});

test("alíquota própria de outro ente ou fora de vigência não entra", () => {
  const calc = alterada({
    aliquotasPadrao: [
      propria(1, 2, 35, null, "9", "SUBSTITUICAO"),
      propria(2, 3, null, 3550308, "9", "SUBSTITUICAO"),
      propria(3, 1, null, null, "9", "SUBSTITUICAO", "2027-01-01"),
    ],
  });
  assert.deepEqual(calc.executar("regime-geral", integral), new Calculadora().executar("regime-geral", integral));
});

test("alíquota própria inconsistente é erro", () => {
  const negativa = alterada({
    aliquotasPadrao: [propria(1, 2, 43, null, "1", "DECRESCIMO")],
  }).executar("regime-geral", integral);
  assert.equal(negativa.status, 500);
  assert.equal(
    negativa.corpo.detail,
    "Error instantiating class 'br.gov.serpro.rtc.domain.model.dto.AliquotaResultadoDTO'",
  );
  const semForma = alterada({
    aliquotasPadrao: [propria(1, 2, 43, null, "1", null)],
  }).executar("regime-geral", integral);
  assert.equal(semForma.status, 500);
  const semValor = alterada({
    aliquotasPadrao: [propria(1, 2, 43, null, null, "ACRESCIMO")],
  }).executar("regime-geral", integral);
  assert.equal(semValor.status, 500);
});

const seletivo = operacao("2027-01-01", {
  nbs: NBS,
  cst: "000",
  cClassTrib: "000001",
  impostoSeletivo: { cst: "000", cClassTrib: "000001", baseCalculo: 1000 },
  aliquotasNominais: { cbs: 8.4, ibsEstadual: 0.05, ibsMunicipal: 0.05 },
});
const adValorem = { id: 9001, tributo: 1, valor: "3", inicio: INICIO };
const vinculo = (id, nbs, aliquota = 9001) => ({
  id,
  nbs,
  aliquota,
  inicio: INICIO,
});
const tribCalc = (calc, corpo = seletivo) => {
  const r = calc.executar("regime-geral", corpo);
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  return r.corpo.objetos[0].tribCalc;
};

test("Imposto Seletivo ad valorem por NBS, também por prefixo", () => {
  assert.equal(tribCalc(new Calculadora()).IS, undefined);
  for (const nbs of [NBS, NBS.slice(0, 5)]) {
    const calc = alterada({
      aliquotasAdValorem: [adValorem],
      aliquotasAdValoremServico: [vinculo(1, nbs)],
    });
    const { IS } = tribCalc(calc);
    assert.equal(IS.pIS, "3.00");
    assert.equal(IS.vIS, "30.00");
  }
});

test("exceção de ad valorem por NBS retira a incidência", () => {
  const calc = alterada({
    aliquotasAdValorem: [adValorem],
    aliquotasAdValoremServico: [vinculo(1, NBS.slice(0, 5))],
    excecoesAdValoremServico: [{ id: 1, nbs: NBS, vinculo: 1, inicio: INICIO }],
  });
  assert.equal(tribCalc(calc).IS, undefined);
});

test("incidência por NBS sem o grupo do Imposto Seletivo é erro", () => {
  const calc = alterada({
    aliquotasAdValorem: [adValorem],
    aliquotasAdValoremServico: [vinculo(1, NBS)],
  });
  const corpo = JSON.parse(seletivo);
  delete corpo.itens[0].impostoSeletivo;
  const r = calc.executar("regime-geral", JSON.stringify(corpo));
  assert.equal(r.status, 422, JSON.stringify(r.corpo));
  assert.match(r.corpo.detail, /115012000/);
});

test("duas alíquotas para o mesmo NBS são erro", () => {
  const calc = alterada({
    aliquotasAdValorem: [adValorem],
    aliquotasAdValoremServico: [vinculo(1, NBS), vinculo(2, NBS.slice(0, 5))],
  });
  const r = calc.executar("regime-geral", seletivo);
  assert.equal(r.status, 422);
  assert.equal(r.corpo.detail, "Consulta retornou múltiplos valores quando apenas um era esperado.");
});

test("alíquota uniforme setorial procura primeiro o NBS", () => {
  const corpo = operacao("2026-03-01", {
    nbs: NBS,
    cst: "010",
    cClassTrib: "010001",
  });
  const pCBS = (calc) => grupo(calc.executar("regime-geral", corpo)).gCBS.pCBS;
  const calc = alterada({
    aliquotasAdValorem: [{ id: 9001, classificacao: 5, tributo: 2, valor: "7", inicio: INICIO }],
    aliquotasAdValoremServico: [vinculo(1, NBS)],
  });
  assert.equal(pCBS(calc), "7.00");
});

test("alíquota própria entra nas consultas só para o ente informado", () => {
  const calc = alterada({
    aliquotasPadrao: [propria(1, 1, null, null, "1.1", "SUBSTITUICAO"), propria(2, 2, 43, null, "1.5", "ACRESCIMO")],
  });
  const valores = (lista) => lista.map((a) => [a.origem, a.valor]);
  assert.deepEqual(valores(calc.aliquotasVigentes("2026-03-01", "RS", 4314902)), [
    ["oficial", "1.10"],
    ["oficial", "1.60"],
    ["oficial", "0.00"],
  ]);
  assert.deepEqual(valores(calc.aliquotasVigentes("2026-03-01")), [
    ["oficial", "1.10"],
    ["oficial", "0.10"],
    ["oficial", "0.00"],
  ]);
  assert.equal(calc.localMudaValor("2026-03-01"), true);
});

test("núcleo próprio malformado é recusado na construção", () => {
  const curta = structuredClone(nucleoEmbutido());
  curta.tabelas.ufs.linhas[0].pop();
  assert.throws(() => new Calculadora(curta), {
    name: "TypeError",
    message: "Tabela malformada: ufs",
  });
  const semLista = structuredClone(nucleoEmbutido());
  semLista.tabelas.ufs.linhas[0] = { sigla: "SE" };
  assert.throws(() => new Calculadora(semLista), {
    name: "TypeError",
    message: "Tabela malformada: ufs",
  });
  assert.throws(() => new Calculadora({ tabelas: {} }), TypeError);
});

test("núcleo próprio sem uma tabela ou coluna é recusado na construção", () => {
  const semTabela = structuredClone(nucleoEmbutido());
  delete semTabela.tabelas.ncm;
  assert.throws(() => new Calculadora(semTabela), {
    name: "TypeError",
    message: "Tabela ausente: ncm",
  });
  const renomeada = structuredClone(nucleoEmbutido());
  const { colunas } = renomeada.tabelas.tratamentos;
  colunas[colunas.indexOf("possuiPercentualReducao")] = "percentualReducao";
  assert.throws(() => new Calculadora(renomeada), {
    name: "TypeError",
    message: "Tabela tratamentos sem a coluna possuiPercentualReducao",
  });
});

test("base própria sem uma exceção, mensagem ou problema é recusada na construção", () => {
  const recusada = (alterar, message) => {
    const nucleo = structuredClone(nucleoEmbutido());
    alterar(nucleo.erros);
    assert.throws(() => new Calculadora(nucleo), { name: "TypeError", message });
  };
  const vazios = { erros: { excecoes: {}, problemas: [] }, tabelas: nucleoEmbutido().tabelas };
  assert.throws(() => new Calculadora(vazios), TypeError);
  recusada((erros) => delete erros.excecoes.UfNaoEncontradaException, "Exceção ausente: UfNaoEncontradaException");
  recusada(
    (erros) => delete erros.excecoes.UfNaoEncontradaException.mensagens.MESSAGE,
    "Exceção UfNaoEncontradaException sem a mensagem MESSAGE",
  );
  recusada(
    (erros) => delete erros.excecoes.UfNaoEncontradaException.status,
    "Exceção UfNaoEncontradaException sem status",
  );
  recusada(
    (erros) => (erros.problemas = erros.problemas.filter((p) => p.excecao !== "UfNaoEncontradaException")),
    "Problema ausente: UfNaoEncontradaException",
  );
});

test("classificação, situação e município sem nome no pacote saem sem descricao e nome", () => {
  const calc = alterada({
    classificacoes: [{ id: 9001, codigo: "999001", situacao: 1, tipoAliquota: "Padrão", inicio: INICIO }],
    situacoesTributarias: [{ id: 9001, cst: "999", inicio: INICIO }],
    municipios: [{ codigo: 4399999, uf: 43 }],
  });
  const classificacao = calc.classificacoes("2026-03-01").find((c) => c.codigo === "999001");
  const situacao = calc.situacoes("2026-03-01").find((s) => s.cst === "999");
  const municipio = calc.municipios("RS").find((m) => m.codigo === 4399999);
  assert.equal("descricao" in classificacao, false);
  assert.equal("descricao" in situacao, false);
  assert.deepEqual(municipio, { codigo: 4399999 });
});

test("a versão é a da base embutida e vem da classe", () => {
  assert.match(Calculadora.versaoEmbutida().base, /^V\d+$/);
  assert.equal("versao" in new Calculadora(), false);
});
