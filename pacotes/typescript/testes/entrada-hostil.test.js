import assert from "node:assert/strict";
import { test } from "node:test";
import { Calculadora } from "../dist/index.js";
import { Calculadora as CalculadoraSimples } from "../dist/simples/index.js";

const calc = new Calculadora();
const ROTAS = [
  "regime-geral",
  "observabilidade/regime-geral",
  "base-calculo/base-calculo-unificada",
  "base-calculo/base-calculo-unificada-nfse",
  "base-calculo/is-mercadorias",
  "base-calculo/cbs-ibs-mercadorias",
];
const base = { anoFatoGerador: 2027, valorBem: 100 };
const CIBS = "base-calculo/cbs-ibs-mercadorias";

const recusada = (corpo, rotas = ROTAS) => {
  for (const rota of rotas) assert.equal(calc.executar(rota, corpo).status, 400, `${rota} ${corpo.slice(0, 60)}`);
};

test("JSON enorme é recusado", () => {
  for (const corpo of [`{"id":"${"x".repeat(6_000_000)}"}`, "[".repeat(6_000_000)]) {
    recusada(corpo);
    for (const rota of ROTAS) assert.match(calc.executar(rota, corpo).corpo.detail, /grande demais/);
  }
});

test("profundidade excessiva é recusada sem estourar a pilha", () => {
  recusada("[".repeat(100_000) + "]".repeat(100_000));
  recusada('{"a":'.repeat(100_000) + "1" + "}".repeat(100_000));
});

test("número com 10 mil dígitos ou expoente gigante é recusado", () => {
  const numero = "9".repeat(10_000);
  recusada(`{"anoFatoGerador":2027,"valorBem":${numero}}`);
  recusada(`{"anoFatoGerador":2027,"valorBem":"${numero}"}`, [CIBS]);
  recusada('{"anoFatoGerador":2027,"valorBem":1e999999999}', [CIBS]);
  recusada('{"anoFatoGerador":2027,"valorBem":"1e999999999"}', [CIBS]);
  recusada('{"anoFatoGerador":1e201,"valorBem":1}', [CIBS]);
});

test("número grande dentro do limite continua exato", () => {
  const r = calc.executar(CIBS, '{"anoFatoGerador":2027,"valorBem":"12345678901234567890.01"}');
  assert.equal(r.status, 200);
  assert.match(JSON.stringify(r.corpo), /12345678901234567890\.01/);
});

test("tipo trocado é recusado", () => {
  recusada('{"anoFatoGerador":{},"valorBem":1}', [CIBS]);
  recusada('{"anoFatoGerador":2027,"valorBem":[]}', [CIBS]);
  recusada('{"anoFatoGerador":2027,"valorBem":"dez"}', [CIBS]);
  recusada('{"itens":"x"}', ["regime-geral", "observabilidade/regime-geral"]);
  recusada('{"itens":[1]}', ["regime-geral", "observabilidade/regime-geral"]);
  recusada('{"municipio":[]}', ["regime-geral", "observabilidade/regime-geral"]);
  recusada('{"documentos":{}}', ["base-calculo/base-calculo-unificada-nfse"]);
  recusada('"texto"');
  recusada("[]");
  recusada("123");
});

test("corpo vazio, nulo ou truncado é recusado", () => {
  for (const corpo of [
    "",
    "   ",
    "null",
    "{",
    '{"a"',
    '{"a":',
    '{"a":"',
    "{,}",
    '{"a":1,}',
    "NaN",
    "Infinity",
    "\u0000",
  ])
    recusada(corpo);
});

test("campo repetido vale o último", () => {
  const r = calc.executar(CIBS, '{"anoFatoGerador":2027,"valorBem":1,"valorBem":7}');
  assert.deepEqual(r, calc.executar(CIBS, '{"anoFatoGerador":2027,"valorBem":7}'));
});

test("__proto__, constructor e toString não contaminam objetos", () => {
  const sujo = `{"__proto__":{"anoFatoGerador":1900,"poluido":true},"constructor":{"prototype":{"poluido":true}},"toString":1,"anoFatoGerador":2027,"valorBem":100}`;
  assert.deepEqual(calc.executar(CIBS, sujo), calc.executar(CIBS, JSON.stringify(base)));
  assert.equal({}.poluido, undefined);
  assert.equal(Object.prototype.poluido, undefined);
  assert.equal(calc.executar(CIBS, '{"__proto__":{"anoFatoGerador":2027,"valorBem":100}}').status, 400);
});

test("rota com nome de propriedade herdada não existe", () => {
  for (const rota of ["__proto__", "constructor", "toString", "hasOwnProperty", ""])
    assert.equal(calc.executar(rota, "{}").status, 404, rota);
});

test("item nulo na lista responde sem lançar", () => {
  const corpo =
    '{"id":"a","versao":"1","dhFatoGerador":"2026-01-01T00:00:00-03:00","municipio":4314902,"uf":"RS","itens":[null]}';
  for (const rota of ["regime-geral", "observabilidade/regime-geral"])
    assert.ok(calc.executar(rota, corpo).status >= 400, rota);
});

const segundosDeCpu = (acao) => {
  const antes = process.cpuUsage();
  acao();
  return process.cpuUsage(antes).user / 1e6;
};

test("384 KB de chave repetida gastam menos de 2 s de CPU", () => {
  const corpo = `{${'"a":1,'.repeat(65_536)}"a":1}`;
  assert.ok(segundosDeCpu(() => recusada(corpo, ["regime-geral"])) < 2);
});

const comItens = (quantidade) =>
  JSON.stringify({
    id: "1",
    versao: "1.0.0",
    dhFatoGerador: "2026-05-05T10:00:00-03:00",
    municipio: 4314902,
    uf: "RS",
    itens: Array.from({ length: quantidade }, (_, i) => ({
      numero: i + 1,
      cst: "000",
      cClassTrib: "000001",
      baseCalculo: 1,
    })),
  });

test("2.001 itens são recusados e 2.000 aceitos", () => {
  for (const rota of ["regime-geral", "observabilidade/regime-geral"]) {
    const r = calc.executar(rota, comItens(2001));
    assert.equal(r.status, 400, rota);
    assert.equal(r.corpo.title, "Erro de sistema não previsto", rota);
    assert.equal(r.corpo.detail, "JSON parse error: Quantidade de itens acima do limite", rota);
    assert.equal(calc.executar(rota, comItens(2000)).status, 200, rota);
  }
});

const simples = new CalculadoraSimples();
const SIMPLES = "observabilidade/simples-nacional";
const recusadaPor = (calculadora, rota, corpo, detalhe) => {
  const r = calculadora.executar(rota, corpo);
  assert.equal(r.status, 400, rota);
  assert.equal(r.corpo.detail, `JSON parse error: ${detalhe}`, rota);
};
const vazios = (quantidade) => `[${Array(quantidade).fill("{}").join(",")}]`;
const lista = (quantidade, item) => Array.from({ length: quantidade }, (_, i) => item(i));

const nfse = (quantidade) =>
  JSON.stringify({
    anoFatoGerador: 2027,
    opSimpNac: 1,
    situacao: "comum",
    vServ: 1000,
    documentos: lista(quantidade, () => ({ tpAjusteBC: "101", vAjusteAplic: "0.01" })),
  });
const pedagio = (quantidade) =>
  JSON.stringify({
    dataHoraEmissao: "2026-10-07T12:00:00-03:00",
    codigoMunicipioOrigem: 2703403,
    ufMunicipioOrigem: "AL",
    cst: "000",
    cClassTrib: "000001",
    baseCalculo: 44.19,
    trechos: lista(quantidade, (i) => ({ numero: i + 1, municipio: 2701100, uf: "AL", extensao: 1 })),
  });

test("2.000 documentos são calculados e 2.001 recusados", () => {
  const rota = "base-calculo/base-calculo-unificada-nfse";
  const r = calc.executar(rota, nfse(2000));
  assert.equal(r.status, 200);
  assert.equal(r.corpo.baseRG, 980);
  recusadaPor(calc, rota, nfse(2001), "Lista de documentos inválida");
});

test("2.000 trechos são calculados e 2.001 recusados", () => {
  assert.equal(calc.executar("pedagio", pedagio(2000)).status, 200);
  recusadaPor(calc, "pedagio", pedagio(2001), "Quantidade de trechos acima do limite");
});

test("Simples Nacional aceita 2.000 itens e recusa 2.001", () => {
  for (const rota of [SIMPLES, `${SIMPLES}/nao-assistido`]) {
    assert.notEqual(simples.executar(rota, `{"itens":${vazios(2000)}}`).status, 400, rota);
    recusadaPor(simples, rota, `{"itens":${vazios(2001)}}`, "Quantidade de itens acima do limite");
  }
});

test("o teto vale para a soma das chaves repetidas", () => {
  const repetida = (nome) => `{"${nome}":${vazios(1001)},"${nome}":${vazios(1000)}}`;
  for (const rota of ["regime-geral", "observabilidade/regime-geral"])
    recusadaPor(calc, rota, repetida("itens"), "Quantidade de itens acima do limite");
  for (const rota of [SIMPLES, `${SIMPLES}/nao-assistido`])
    recusadaPor(simples, rota, repetida("itens"), "Quantidade de itens acima do limite");
  recusadaPor(calc, "pedagio", repetida("trechos"), "Quantidade de trechos acima do limite");
  recusadaPor(calc, "base-calculo/base-calculo-unificada-nfse", repetida("documentos"), "Lista de documentos inválida");
});

test("4 MiB de itens repetidos são recusados com menos de 5 s de CPU", () => {
  const corpo = `{${Array(697)
    .fill(`"itens":${vazios(2000)}`)
    .join(",")}}`;
  for (const [calculadora, rota] of [
    [calc, "regime-geral"],
    [calc, "observabilidade/regime-geral"],
    [simples, SIMPLES],
  ]) {
    const recusar = () => recusadaPor(calculadora, rota, corpo, "Quantidade de itens acima do limite");
    assert.ok(segundosDeCpu(recusar) < 5, rota);
  }
});

test("o corpo é limitado a 4 MiB em UTF-8", () => {
  const corpo = (texto) => `{"enchimento":"${texto}"}`;
  const folga = 4 * 1024 * 1024 - corpo("").length;
  for (const [calculadora, rota] of [
    [calc, "regime-geral"],
    [calc, "pedagio"],
    [simples, SIMPLES],
  ]) {
    assert.doesNotMatch(
      String(calculadora.executar(rota, corpo("x".repeat(folga))).corpo.detail),
      /grande demais/,
      rota,
    );
    recusadaPor(calculadora, rota, corpo("x".repeat(folga + 1)), "Corpo da requisição grande demais");
    recusadaPor(calculadora, rota, corpo("é".repeat(folga / 2 + 1)), "Corpo da requisição grande demais");
  }
});
