import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import * as L from "../dist/logica.js";
import { doCatalogo, exemploDaVenda, juntar, populares } from "../dist/sugestoes.js";

test("formatação brasileira", () => {
  assert.equal(L.moedaBr("1250.4"), "R$ 1.250,40");
  assert.equal(L.percentualBr("4.20"), "4,2%");
  assert.equal(L.percentualBr("0.00"), "0%");
  assert.equal(L.percentualBr("10.40"), "10,4%");
  assert.equal(L.falar("50.40"), "50 reais e 40 centavos");
  assert.equal(L.falar("1.01"), "1 real e 1 centavo");
});

test("leitura do valor digitado", () => {
  const casos = { "1200": "1200.00", "1.200,5": "1200.50", "R$ 1.200,00": "1200.00", "100.00": "100.00", "0,5": "0.50", ",5": "0.50", "abc": null, "": null };
  for (const [digitado, lido] of Object.entries(casos)) assert.equal(L.lerValor(digitado), lido, digitado);
  assert.equal(L.mascararValor("1234567"), "1.234.567");
  assert.equal(L.lerTaxa("10,4"), "10.4");
  assert.equal(L.lerTaxa("101"), null);
  assert.equal(L.lerTaxa("x"), null);
});

test("datas", () => {
  assert.equal(L.dataValida("2027-02-30"), false);
  assert.equal(L.dataValida("2027-02-28"), true);
  assert.equal(L.hojeEmSaoPaulo(new Date("2027-01-01T01:00:00Z")), "2026-12-31");
});

const nomes = { "200003": { condicional: true, direto: ["100630"] }, "200038": { condicional: true }, "515001": { condicional: true }, "200031": { condicional: true }, "200008": { condicional: true }, "000002": { condicional: false } };
const escolher = (codigo, lista) => L.escolherTratamento(codigo, lista.map(([cClassTrib, prefixo]) => ({ cClassTrib, prefixo })), (k) => nomes[k]);

test("escolha do tratamento", () => {
  assert.deepEqual(escolher("10063021", [["200003", "100630"], ["200038", "10"]]), { tipo: "aplicar", cClassTrib: "200003" });
  assert.deepEqual(escolher("10064099", [["200003", "1006"]]), { tipo: "perguntar", opcoes: ["200003"] });
  assert.deepEqual(escolher("85171300", [["200031", "85171"], ["200008", "85171"]]), { tipo: "perguntar", opcoes: ["200031", "200008"] });
  assert.deepEqual(escolher("22030000", []), { tipo: "comum" });
  assert.deepEqual(escolher("22030000", [["000001", "2203"]]), { tipo: "comum" });
  assert.deepEqual(escolher("1", [["000002", "1"]]), { tipo: "aplicar", cClassTrib: "000002" });
});

test("tradução dos erros", () => {
  assert.equal(L.traduzirErro("http://localhost/errors/ncm-nao-vinculada").codigo, "REG-011");
  assert.equal(L.traduzirErro("http://localhost/errors/erro-falta-implementacao").codigo, "CAL-007");
  const falha = L.traduzirErro("http://localhost/errors/erro-de-sistema-nao-previsto", "TypeError em /a/b.js");
  assert.equal(falha.tecnico, true);
  assert.equal(falha.texto, L.FALHA_TECNICA);
  assert.equal(L.traduzirErro("constructor").tecnico, true);
});

test("resumo", () => {
  const saida = { total: { tribCalc: { ISTot: { vIS: "15.00" }, IBSCBSTot: { gCBS: { vCBS: "17.16" }, gIBS: { gIBSUF: { vIBSUF: "0.08" }, gIBSMun: { vIBSMun: "0.08" } } } } } };
  assert.deepEqual(L.resumir(saida, "150.00", true), { total: "32.32", percentual: "21.55", cbs: "17.16", ibsEstado: "0.08", ibsMunicipio: "0.08", seletivo: "15.00", simulacao: true });
  assert.equal(L.resumir({}, "0.00", false).total, "0.00");
});

test("contraste", () => {
  assert.ok(L.contraste("#000000", "#FFFFFF") > 20);
  assert.ok(L.contraste("#ff0", "#fff") < 1.2);
});

test("sugestões", () => {
  const lista = [{ nome: "Arroz", termos: ["arroz branco"], tipo: "ncm", codigo: "10063021" }, { nome: "Pão", termos: ["padaria"], tipo: "ncm", opcoes: [] }];
  assert.equal(populares(lista, "ARRÓZ")[0].codigo, "10063021");
  assert.equal(populares(lista, "pao")[0].nome, "Pão");
  assert.equal(populares(lista, "a").length, 0);
  const catalogo = doCatalogo({ ncm: [{ codigo: "10063021", descricao: "Polido", caminho: ["Cereais.", "Arroz.", "- <i>Polido</i>"] }], nbs: [] }, "arroz");
  assert.deepEqual([catalogo[0].nome, catalogo[0].caminho], ["Polido", "Cereais > Arroz"]);
  assert.equal(juntar(populares(lista, "arroz"), catalogo).length, 1);
});

test("ponto e vírgula no valor", () => {
  assert.equal(L.mascararValor("1,234.50"), "1.234,50");
  assert.equal(L.mascararValor("1.234,50"), "1.234,50");
  assert.equal(L.mascararValor("1.234"), "1.234");
  assert.equal(L.mascararValor("12.50"), "12,50");
});

test("valor digitado tecla a tecla", () => {
  const digitar = (teclas, inicio = "") => [...teclas].reduce((estado, tecla) => L.digitarValor(estado, estado.texto + tecla, estado.texto.length + 1, false), { texto: inicio, virgulaDePonto: false }).texto;
  const casos = { "12.50": "12,50", "99.90": "99,90", "1.500": "1.500", "1.500,75": "1.500,75", "1.500.75": "1.500,75", "1.500.000": "1.500.000", "12,5.": "12,5", "12,505": "12,50", "1234.5": "1.234,5", "0.5": "0,5", "150000": "150.000" };
  for (const [teclas, mostrado] of Object.entries(casos)) assert.equal(digitar(teclas), mostrado, teclas);
});

test("valor apagado, colado e trocado", () => {
  const antes = (texto) => ({ texto, virgulaDePonto: false });
  assert.equal(L.digitarValor(antes("1.234"), "1.23", 4, false).texto, "123");
  assert.equal(L.digitarValor(antes("12.345"), "12.39", 5, false).texto, "1.239");
  assert.equal(L.digitarValor(antes("1.234,56"), "12.50", 5, false).texto, "12,50");
  assert.equal(L.digitarValor(antes("1.500"), "1.50", 4, true).texto, "1,50");
  assert.equal(L.digitarValor(antes(""), "1,234.50", 8, true).texto, "1.234,50");
  assert.equal(L.digitarValor(antes("1.234"), "5", 1, false).texto, "5");
  assert.equal(L.digitarValor(antes("1.234"), "", 0, false).texto, "");
});

test("leitura da quantidade", () => {
  const casos = { "1.000": "1000", "1000": "1000", "1,5": "1.5", "1.5": "1.5", "1.234,5": "1234.5", "0,125": "0.125", " 20 ": "20", "": null, "dez": null, "1,2,3": null, "-1": null };
  for (const [digitado, lido] of Object.entries(casos)) assert.equal(L.lerQuantidade(digitado), lido, digitado);
});

test("toda opção de venda tem exemplo", async () => {
  const linguagem = JSON.parse(await readFile(new URL("../../../dados/linguagem.json", import.meta.url), "utf8"));
  for (const t of linguagem.tratamentos) assert.ok(exemploDaVenda(t.cClassTrib, ""), t.cClassTrib);
  for (const p of linguagem.populares) for (const o of p.opcoes ?? []) assert.ok(exemploDaVenda(o.cClassTrib, o.rotulo), p.nome + " " + o.rotulo);
});
