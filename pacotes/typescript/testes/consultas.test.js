import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Calculadora } from "../dist/catalogo/index.js";

const ler = (nome) => JSON.parse(readFileSync(new URL(`../../../dados/${nome}.json`, import.meta.url), "utf8"));
const { tabelas } = ler("nucleo");
const catalogo = ler("catalogo");
const complementos = ler("complementos").aliquotas;
const calc = new Calculadora();
const vigentes = (tabela, data) => {
  const { colunas, linhas } = tabelas[tabela];
  return linhas.filter(
    (l) =>
      l[colunas.indexOf("inicio")] <= data && (l[colunas.indexOf("fim")] === null || data <= l[colunas.indexOf("fim")]),
  );
};
const calcularItem = (ncm, cClassTrib) =>
  calc.executar(
    "regime-geral",
    JSON.stringify({
      id: "consulta",
      versao: "1.0.0",
      dhFatoGerador: "2026-06-01T10:00:00-03:00",
      municipio: 3550308,
      uf: "SP",
      itens: [
        { numero: 1, ncm, cst: cClassTrib.slice(0, 3), cClassTrib, baseCalculo: 100, quantidade: 1, unidade: "KG" },
      ],
    }),
  );

test("municipios lista os da UF com nome, em ordem do português", () => {
  const rr = calc.municipios("RR");
  assert.equal(rr.length, tabelas.municipios.linhas.filter((l) => l[1] === 14).length);
  assert.deepEqual(rr[0], { codigo: 1400050, nome: "Alto Alegre" });
  const ordem = new Intl.Collator("pt-BR");
  const sp = calc.municipios("sp");
  assert.ok(sp.every((m, i) => i === 0 || ordem.compare(sp[i - 1].nome, m.nome) <= 0));
  assert.ok(sp.some((m) => m.codigo === 3550308 && m.nome === "São Paulo"));
  assert.throws(() => calc.municipios("XX"), { codigo: "UfNaoEncontrada", status: 404 });
});

test("classificacoes traz só as vigentes na data, com CST e descrição", () => {
  const lista = calc.classificacoes("2026-06-01");
  assert.equal(lista.length, vigentes("classificacoes", "2026-06-01").length);
  const integral = lista.find((c) => c.codigo === "000001");
  assert.equal(integral.cst, "000");
  assert.equal(integral.descricao, "Situações tributadas integralmente pelo IBS e CBS.");
  assert.ok(lista.every((c) => c.descricao !== ""));
  assert.deepEqual(calc.classificacoes("2025-12-31"), []);
  assert.throws(() => calc.classificacoes("2026-02-30"), { status: 400 });
});

test("situacoes traz só as vigentes na data, em ordem de CST", () => {
  const lista = calc.situacoes("2026-06-01");
  assert.equal(lista.length, vigentes("situacoesTributarias", "2026-06-01").length);
  assert.equal(lista[0].cst, "000");
  assert.equal(lista[0].descricao, "Tributação integral");
  assert.equal(lista[0].gIBSCBS, true);
  assert.deepEqual(calc.situacoes("2025-12-31"), []);
  assert.throws(() => calc.situacoes("ontem"), { status: 400 });
});

test("buscarNcm acha por código com ponto e por texto sem acento no caminho inteiro", () => {
  const porTexto = calc.buscarNcm("cavalos reprodutores raca pura").map((i) => i.codigo);
  assert.deepEqual(porTexto, ["01012100"]);
  const [item] = calc.buscarNcm("0101.21.00");
  assert.equal(item.descricao, "-- Reprodutores de raça pura");
  assert.deepEqual(item.caminho, [
    "Animais vivos.",
    "Cavalos, asininos e muares, vivos.",
    "- Cavalos:",
    "-- Reprodutores de raça pura",
  ]);
  assert.equal(calc.buscarNcm("").length, 0);
  assert.equal(calc.buscarNcm("   ").length, 0);
  assert.equal(calc.buscarNcm("01012100", "2022-03-31").length, 0);
  assert.equal(calc.buscarNcm("01012100", "2022-04-01").length, 1);
  assert.equal(calc.buscarNcm("0101").length, catalogo.ncm.linhas.filter((l) => l[0].startsWith("0101")).length);
});

test("buscarNbs acha por código e por texto", () => {
  assert.equal(calc.buscarNbs("1.0101")[0].codigo, "10101");
  assert.ok(calc.buscarNbs("construcao residenciais").some((i) => i.codigo === "101011"));
  assert.equal(calc.buscarNbs("xyzxyz").length, 0);
  assert.equal(calc.buscarNbs("construção", "2025-12-31").length, 0);
});

test("aliquotasVigentes marca a origem oficial", () => {
  assert.deepEqual(calc.aliquotasVigentes("2026-06-01", "SP", 3550308), [
    { tributo: "CBS", origem: "oficial", valor: "0.90" },
    { tributo: "IBSUF", origem: "oficial", valor: "0.10" },
    { tributo: "IBSMun", origem: "oficial", valor: "0.00" },
  ]);
});

test("aliquotasVigentes usa o complemento com a fonte ou diz indefinida", () => {
  const [cbs, uf, municipio] = calc.aliquotasVigentes("2027-12-01", "SP", 3550308);
  const extra = complementos.find((c) => c.tributo === "CBS");
  assert.deepEqual(cbs, { tributo: "CBS", origem: "complemento", valor: "10.40", fonte: extra.fonte });
  const fonteDe = (tributo) => complementos.find((c) => c.tributo === tributo).fonte;
  assert.deepEqual(uf, { tributo: "IBSUF", origem: "complemento", valor: "0.05", fonte: fonteDe("IBSUF") });
  assert.deepEqual(municipio, { tributo: "IBSMun", origem: "complemento", valor: "0.05", fonte: fonteDe("IBSMun") });
  assert.deepEqual(
    calc.aliquotasVigentes("2029-01-01", "SP", 3550308).map((a) => a.origem),
    ["indefinida", "indefinida", "indefinida"],
  );
  assert.equal(calc.aliquotasVigentes("2027-12-01", "SP", 3550308, [])[0].origem, "indefinida");
  assert.throws(() => calc.aliquotasVigentes("2026-06-01", "SP", 1234567), { codigo: "MunicipioNaoEncontrado" });
  assert.throws(() => calc.aliquotasVigentes("2026/06/01", "SP", 3550308), { status: 400 });
});

test("localMudaValor é falso enquanto a base não tem alíquota própria de UF ou município", () => {
  assert.equal(tabelas.aliquotasPadrao.linhas.length, 0);
  assert.equal(calc.localMudaValor("2026-06-01"), false);
  assert.equal(calc.localMudaValor("2033-01-01"), false);
});

test("tratamentosDoItem vai do prefixo mais específico para o mais geral", () => {
  assert.deepEqual(calc.tratamentosDoItem("1006.20.10", "2026-06-01"), [
    { cClassTrib: "200003", cst: "200", nomenclatura: "ncm", prefixo: "100620" },
    { cClassTrib: "200038", cst: "200", nomenclatura: "ncm", prefixo: "10" },
    { cClassTrib: "515001", cst: "515", nomenclatura: "ncm", prefixo: "10" },
  ]);
  assert.deepEqual(
    calc.tratamentosDoItem("1006\u00a020 10", "2026-06-01"),
    calc.tratamentosDoItem("10062010", "2026-06-01"),
  );
  for (const t of calc.tratamentosDoItem("10062010", "2026-06-01"))
    assert.equal(calcularItem("10062010", t.cClassTrib).status, 200);
});

test("tratamentosDoItem respeita a exceção de NCM da base, como o cálculo", () => {
  const codigos = (ncm) => calc.tratamentosDoItem(ncm, "2026-06-01").map((t) => t.cClassTrib);
  assert.ok(codigos("02071100").includes("200003"));
  assert.ok(!codigos("02074300").includes("200003"));
  assert.equal(calcularItem("02071100", "200003").status, 200);
  assert.notEqual(calcularItem("02074300", "200003").status, 200);
});

test("tratamentosDoItem aceita NBS e recusa código fora da base", () => {
  const nbs = calc.tratamentosDoItem("1.2201.11.00", "2026-06-01");
  assert.ok(nbs.length > 0);
  assert.ok(nbs.every((t) => t.nomenclatura === "nbs" && "122011100".startsWith(t.prefixo)));
  assert.ok(nbs.every((t, i) => i === 0 || nbs[i - 1].prefixo.length >= t.prefixo.length));
  assert.throws(() => calc.tratamentosDoItem("02071200", "2026-06-01"), { codigo: "NcmNaoEncontrada" });
  for (const codigo of ["abc", "1006\u200320 10"])
    assert.throws(() => calc.tratamentosDoItem(codigo, "2026-06-01"), { status: 400 });
});

test("calcularPedagio devolve a saída tipada e o erro do oficial", () => {
  const entrada = {
    dataHoraEmissao: "2026-06-03T03:00:00-03:00",
    codigoMunicipioOrigem: 1200013,
    ufMunicipioOrigem: "AC",
    cst: "000",
    cClassTrib: "000002",
    baseCalculo: 200,
    trechos: [{ numero: 1, uf: "AC", municipio: 1200013, extensao: 10 }],
  };
  assert.equal(calc.calcularPedagio(entrada).total.cbsTotal.valorDevido, "1.80");
  assert.throws(() => calc.calcularPedagio({ ...entrada, codigoMunicipioOrigem: 1234567 }), { status: 404 });
});

test("código acima de 20 caracteres é recusado sem corte", () => {
  const codigo = "22030000            XYZ";
  assert.equal(calc.aliquotaDoSeletivo(codigo, "2027-06-01"), null);
  assert.throws(() => calc.tratamentosDoItem(codigo, "2027-06-01"), { codigo: "CampoInvalido", status: 400 });
});

test("complemento com valor que não é alíquota é campo inválido", () => {
  const fonte = { titulo: "t", data: "2026-01-01", url: "u" };
  for (const valor of ["8,8", "", "-1", undefined]) {
    const complemento = { tributo: "CBS", valor, inicio: "2027-01-01", fim: null, fonte };
    assert.throws(() => calc.aliquotasVigentes("2027-06-01", undefined, undefined, [complemento]), {
      name: "ErroDeCalculo",
      codigo: "CampoInvalido",
      status: 400,
    });
  }
});

test("alterar a alíquota do Seletivo devolvida não muda a consulta seguinte", () => {
  for (const codigo of ["2203", "87032100"]) {
    const primeira = calc.aliquotaDoSeletivo(codigo, "2027-12-15");
    const esperada = structuredClone(primeira);
    primeira.fonte.url = "x";
    for (const variante of primeira.variantes ?? []) variante.adValorem = "999";
    assert.deepEqual(calc.aliquotaDoSeletivo(codigo, "2027-12-15"), esperada);
  }
});

test("complemento com vigência malformada ou invertida é campo inválido", () => {
  const fonte = { titulo: "t", data: "2026-01-01", url: "u" };
  const vigencias = [
    { inicio: "2027-01-01", fim: "31/12/2027" },
    { inicio: "2027-1-1", fim: null },
    { inicio: "2027-02-30", fim: null },
    { inicio: "2027-01-01" },
    { inicio: "2027-12-31", fim: "2027-01-01" },
  ];
  for (const vigencia of vigencias) {
    const complemento = { tributo: "CBS", valor: "8.8", ...vigencia, fonte };
    assert.throws(() => calc.aliquotasVigentes("2029-06-01", undefined, undefined, [complemento]), {
      name: "ErroDeCalculo",
      codigo: "CampoInvalido",
      status: 400,
    });
  }
});
