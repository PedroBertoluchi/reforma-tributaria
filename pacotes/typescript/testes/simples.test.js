import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { Calculadora as Principal } from "../dist/index.js";
import { Calculadora, ErroDeCalculo, ErroDeItens } from "../dist/simples/index.js";

const pasta = new URL("../../../vetores/simples-nacional/", import.meta.url);
const calc = new Calculadora();
const casos = readdirSync(pasta).flatMap((arquivo) => JSON.parse(readFileSync(new URL(arquivo, pasta), "utf8")));
const apuracao = (caso) => (caso.caminho.endsWith("nao-assistido") ? "naoAssistida" : "assistida");
const operacao = {
  id: "venda",
  versao: "1.0.0",
  data: "2027-03-15",
  tpDoc: "55",
  CRT: "1",
  itens: [
    {
      numero: 1,
      cAtivSN: "01",
      cClassTrib: "000001",
      ncm: "00000000",
      baseCalculo: "500.00",
      valorImpostoSeletivo: "0.00",
      pIBSSN: "0.0129",
      pCBSSN: "1.1612",
    },
  ],
};

test("fatorR em texto aceita controle em volta e recusa outros espaços", () => {
  const rota = "observabilidade/simples-nacional/nao-assistido";
  const status = (fatorR) => calc.executar(rota, JSON.stringify({ ...operacao, aliquotasEfetivas: { fatorR } })).status;
  assert.notEqual(status("\u0001true\u0001"), 400);
  for (const espaco of ["\u2003", "\u00a0"]) assert.equal(status(espaco + "true"), 400);
});

test("percentual gigante em número acusa o item, sem recusar o pedido", () => {
  const corpo = JSON.stringify(operacao).replace('"pCBSSN":"1.1612"', '"pCBSSN":1e201');
  const { status, corpo: resposta } = calc.executar("observabilidade/simples-nacional", corpo);
  assert.equal(status, 200);
  assert.equal(resposta.objetos[0].erros[0].code, "VSN-005");
});

test("calcularSimplesNacional reproduz todos os vetores do Simples Nacional", () => {
  const erradas = [];
  for (const caso of casos) {
    let obtido;
    try {
      obtido = calc.calcularSimplesNacional(caso.entrada, apuracao(caso));
    } catch (e) {
      if (!(e instanceof ErroDeItens)) throw e;
      obtido = { status: e.status, errors: e.erros };
    }
    const esperado = caso.status === 200 ? caso.saida : { status: caso.status, errors: caso.saida.errors };
    if (JSON.stringify(obtido) !== JSON.stringify(esperado)) erradas.push(caso.nome);
  }
  assert.equal(casos.length, 590);
  assert.deepEqual(erradas.slice(0, 10), [], `${erradas.length} divergências`);
});

test("calcularSimplesNacional usa a apuração assistida quando não informada", () => {
  const saida = calc.calcularSimplesNacional(operacao);
  assert.equal(saida.objetos[0].tribCalc.vCBSSN, "5.81");
  assert.equal(saida.total.totalTributos, "5.87");
  assert.equal("resolucaoAliquotas" in saida, false);
});

test("recusa da operação lança ErroDeItens com a lista de erros", () => {
  assert.throws(
    () => calc.calcularSimplesNacional({ ...operacao, itens: [] }),
    (e) =>
      e instanceof ErroDeCalculo &&
      e.status === 422 &&
      e.erros[0].code === "VSN-011" &&
      e.erros[0].pointer === "#/itens",
  );
});

test("corpo ilegível responde 400 como nas outras rotas", () => {
  for (const corpo of ["", "null", "[]", '"x"', '{"itens":1}', '{"itens":[1]}', "{"]) {
    const r = calc.executar("observabilidade/simples-nacional", corpo);
    assert.equal(r.status, 400, corpo);
    assert.equal(r.corpo.instance, "/api/calculadora/observabilidade/simples-nacional");
  }
});

test("chaves herdadas de objeto não viram rota nem campo", () => {
  assert.equal(calc.executar("__proto__", "{}").status, 404);
  assert.equal(calc.executar("observabilidade/simples-nacional", '{"__proto__":{"id":"x"}}').status, 422);
});

test("o ponto de entrada principal não carrega o Simples Nacional e o ./simples calcula o regime geral", () => {
  const principal = new Principal();
  assert.equal(principal.executar("observabilidade/simples-nacional", "{}").status, 404);
  assert.equal(principal.calcularSimplesNacional, undefined);
  assert.equal(calc.executar("regime-geral", "{}").status, principal.executar("regime-geral", "{}").status);
});

test("versao vem da base e aliquotasVigentes confere só o local informado", () => {
  const { motor, base, dataBase, motorSimples } = JSON.parse(
    readFileSync(new URL("../../../dados/versao.json", import.meta.url), "utf8"),
  );
  assert.deepEqual(Calculadora.versaoEmbutida(), { motor, base, data: dataBase, motorSimples });
  const sem = calc.aliquotasVigentes("2026-06-01");
  assert.deepEqual(calc.aliquotasVigentes("2026-06-01", "SP", 3550308), sem);
  assert.deepEqual(calc.aliquotasVigentes("2026-06-01", "sp"), sem);
  assert.deepEqual(calc.aliquotasVigentes("2026-06-01", undefined, 3550308), sem);
  assert.throws(() => calc.aliquotasVigentes("2026-06-01", "XX"), { codigo: "UfNaoEncontrada" });
  assert.throws(() => calc.aliquotasVigentes("2026-06-01", undefined, 1234567), { codigo: "MunicipioNaoEncontrado" });
  assert.throws(() => calc.aliquotasVigentes("2026-06-01", "RJ", 3550308), { codigo: "MunicipioNaoPertencente" });
});
