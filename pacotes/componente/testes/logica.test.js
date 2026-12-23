import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import {
  contraste,
  dataValida,
  digitarValor,
  escolherTratamento,
  FALHA_TECNICA,
  falar,
  hojeEmSaoPaulo,
  lerQuantidade,
  lerTaxa,
  lerValor,
  mascararValor,
  moedaBr,
  percentualBr,
  POPULARES,
  procurar,
  resumir,
  traduzirErro,
} from "./dist/sem-dom.js";
import { daTabelaOficial, doCatalogo, exemploDaVenda, juntar, populares } from "./dist/sugestoes.js";

test("formatação brasileira", () => {
  assert.equal(moedaBr("1250.4"), "R$ 1.250,40");
  assert.equal(percentualBr("4.20"), "4,2%");
  assert.equal(percentualBr("0.00"), "0%");
  assert.equal(percentualBr("10.40"), "10,4%");
  assert.equal(falar("50.40"), "50 reais e 40 centavos");
  assert.equal(falar("1.01"), "1 real e 1 centavo");
});

test("leitura do valor digitado", () => {
  const casos = {
    1200: "1200.00",
    "1.200,5": "1200.50",
    "R$ 1.200,00": "1200.00",
    "100.00": "100.00",
    "0,5": "0.50",
    ",5": "0.50",
    abc: null,
    "": null,
  };
  for (const [digitado, lido] of Object.entries(casos)) assert.equal(lerValor(digitado), lido, digitado);
  assert.equal(mascararValor("1234567"), "1.234.567");
  assert.equal(lerTaxa("10,4"), "10.4");
  assert.equal(lerTaxa("101"), null);
  assert.equal(lerTaxa("x"), null);
});

test("datas", () => {
  assert.equal(dataValida("2027-02-30"), false);
  assert.equal(dataValida("2027-02-28"), true);
  assert.equal(hojeEmSaoPaulo(new Date("2027-01-01T01:00:00Z")), "2026-12-31");
});

const nomes = {
  200003: { condicional: true, direto: ["100630"] },
  200038: { condicional: true },
  515001: { condicional: true },
  200031: { condicional: true },
  200008: { condicional: true },
  "000002": { condicional: false },
};
const escolher = (codigo, lista) =>
  escolherTratamento(
    codigo,
    lista.map(([cClassTrib, prefixo]) => ({ cClassTrib, prefixo })),
    (k) => nomes[k],
  );

test("escolha do tratamento", () => {
  assert.deepEqual(
    escolher("10063021", [
      ["200003", "100630"],
      ["200038", "10"],
    ]),
    { tipo: "aplicar", cClassTrib: "200003" },
  );
  assert.deepEqual(escolher("10064099", [["200003", "1006"]]), { tipo: "perguntar", opcoes: ["200003"] });
  assert.deepEqual(
    escolher("85171300", [
      ["200031", "85171"],
      ["200008", "85171"],
    ]),
    { tipo: "perguntar", opcoes: ["200031", "200008"] },
  );
  assert.deepEqual(escolher("22030000", []), { tipo: "comum" });
  assert.deepEqual(escolher("22030000", [["000001", "2203"]]), { tipo: "comum" });
  assert.deepEqual(escolher("1", [["000002", "1"]]), { tipo: "aplicar", cClassTrib: "000002" });
});

test("tradução dos erros", () => {
  assert.equal(traduzirErro("http://localhost/errors/ncm-nao-vinculada").codigo, "REG-011");
  assert.equal(traduzirErro("http://localhost/errors/erro-falta-implementacao").codigo, "CAL-007");
  const falha = traduzirErro("http://localhost/errors/erro-de-sistema-nao-previsto", "TypeError em /a/b.js");
  assert.equal(falha.tecnico, true);
  assert.equal(falha.texto, FALHA_TECNICA);
  assert.equal(traduzirErro("constructor").tecnico, true);
});

test("resumo", () => {
  const saida = {
    total: {
      tribCalc: {
        ISTot: { vIS: "15.00" },
        IBSCBSTot: { gCBS: { vCBS: "17.16" }, gIBS: { gIBSUF: { vIBSUF: "0.08" }, gIBSMun: { vIBSMun: "0.08" } } },
      },
    },
  };
  assert.deepEqual(resumir(saida, "150.00", true), {
    total: "32.32",
    percentual: "21.55",
    cbs: "17.16",
    ibsEstado: "0.08",
    ibsMunicipio: "0.08",
    seletivo: "15.00",
    simulacao: true,
  });
  assert.equal(resumir({}, "0.00", false).total, "0.00");
});

test("contraste", () => {
  assert.ok(contraste("#000000", "#FFFFFF") > 20);
  assert.ok(contraste("#ff0", "#fff") < 1.2);
});

test("sugestões", () => {
  const lista = [
    { nome: "Arroz", termos: ["arroz branco"], tipo: "ncm", codigo: "10063021" },
    { nome: "Pão", termos: ["padaria"], tipo: "ncm", opcoes: [] },
  ];
  assert.equal(populares(lista, "ARRÓZ")[0].codigo, "10063021");
  assert.equal(populares(lista, "pao")[0].nome, "Pão");
  assert.equal(populares(lista, "a").length, 0);
  const catalogo = doCatalogo(
    { ncm: [{ codigo: "10063021", descricao: "Polido", caminho: ["Cereais.", "Arroz.", "- <i>Polido</i>"] }], nbs: [] },
    "arroz",
  );
  assert.deepEqual([catalogo[0].nome, catalogo[0].caminho], ["Polido", "Cereais > Arroz"]);
  assert.equal(juntar(populares(lista, "arroz"), catalogo).length, 1);
});

test("ponto e vírgula no valor", () => {
  assert.equal(mascararValor("1,234.50"), "1.234,50");
  assert.equal(mascararValor("1.234,50"), "1.234,50");
  assert.equal(mascararValor("1.234"), "1.234");
  assert.equal(mascararValor("12.50"), "12,50");
});

test("valor digitado tecla a tecla", () => {
  const digitar = (teclas, inicio = "") =>
    [...teclas].reduce((estado, tecla) => digitarValor(estado, estado.texto + tecla, estado.texto.length + 1, false), {
      texto: inicio,
      virgulaDePonto: false,
    }).texto;
  const casos = {
    "12.50": "12,50",
    "99.90": "99,90",
    "1.500": "1.500",
    "1.500,75": "1.500,75",
    "1.500.75": "1.500,75",
    "1.500.000": "1.500.000",
    "12,5.": "12,5",
    "12,505": "12,50",
    1234.5: "1.234,5",
    0.5: "0,5",
    150000: "150.000",
  };
  for (const [teclas, mostrado] of Object.entries(casos)) assert.equal(digitar(teclas), mostrado, teclas);
});

test("valor apagado, colado e trocado", () => {
  const antes = (texto) => ({ texto, virgulaDePonto: false });
  assert.equal(digitarValor(antes("1.234"), "1.23", 4, false).texto, "123");
  assert.equal(digitarValor(antes("12.345"), "12.39", 5, false).texto, "1.239");
  assert.equal(digitarValor(antes("1.234,56"), "12.50", 5, false).texto, "12,50");
  assert.equal(digitarValor(antes("1.500"), "1.50", 4, true).texto, "1,50");
  assert.equal(digitarValor(antes(""), "1,234.50", 8, true).texto, "1.234,50");
  assert.equal(digitarValor(antes("1.234"), "5", 1, false).texto, "5");
  assert.equal(digitarValor(antes("1.234"), "", 0, false).texto, "");
});

test("leitura da quantidade", () => {
  const casos = {
    "1.000": "1000",
    1000: "1000",
    "1,5": "1.5",
    1.5: "1.5",
    "1.234,5": "1234.5",
    "0,125": "0.125",
    " 20 ": "20",
    "": null,
    dez: null,
    "1,2,3": null,
    "-1": null,
  };
  for (const [digitado, lido] of Object.entries(casos)) assert.equal(lerQuantidade(digitado), lido, digitado);
});

test("toda opção que diz o produto tem exemplo", async () => {
  const linguagem = JSON.parse(await readFile(new URL("../../../dados/linguagem.json", import.meta.url), "utf8"));
  for (const { nome, opcoes = [] } of linguagem.populares)
    for (const { cClassTrib, rotulo } of opcoes)
      if (!cClassTrib) assert.ok(exemploDaVenda(rotulo), nome + " " + rotulo);
});

const sugerir = (consulta) => {
  const nossos = populares(POPULARES, consulta);
  return juntar(nossos, doCatalogo(procurar(consulta, "2027-03-01"), consulta, nossos.length > 0));
};
const codigosDe = (consulta) => sugerir(consulta).map((sugestao) => sugestao.codigo);

test("remédio aparece em primeiro pelo nome do princípio ativo", () => {
  for (const consulta of ["Paracetamol", "Losartana", "Anti-inflamatório", "Insulina", "Pomada"]) {
    const { nome, caminho } = sugerir(consulta)[0];
    assert.deepEqual([nome, caminho], [consulta, "Remédio"]);
  }
});

test("nome que serve a dois produtos pergunta qual deles é vendido", () => {
  const [codorna] = sugerir("codorna");
  assert.deepEqual([codorna.nome, codorna.opcoes.map(({ codigo }) => codigo)], ["Codorna", ["04072900", "02089000"]]);
});

test("a escolha na tabela oficial guarda o nome digitado e a descrição", () => {
  const daTabela = { nome: "Pintados", caminho: "Aço > Laminados", tipo: "ncm", codigo: "72107010" };
  const descricao = "Pintados, em Aço > Laminados";
  const nomeECodigo = (consulta) => {
    const { nome, descricaoOficial, codigo } = daTabelaOficial(daTabela, consulta);
    return [nome, descricaoOficial, codigo];
  };
  assert.deepEqual(nomeECodigo(" chapa pintada "), ["Chapa pintada", descricao, "72107010"]);
  assert.deepEqual(nomeECodigo("7210.70.10"), ["NCM 7210.70.10", descricao, "72107010"]);
});

test("combustível aparece em primeiro pelo nome popular", () => {
  const casos = { gasolina: "27101259", diesel: "27101921", etanol: "22071090", botijão: "27111910" };
  for (const [consulta, codigo] of Object.entries(casos)) assert.equal(codigosDe(consulta)[0], codigo, consulta);
});

test("produto do dia a dia aparece em primeiro pelo nome", () => {
  const casos = {
    bolo: "Bolo",
    calça: "Calça",
    cadeira: "Cadeira",
    cama: "Cama ou guarda-roupa",
    colchão: "Colchão",
    livro: "Livro",
    marmita: "Marmita",
    mesa: "Mesa",
    pneu: "Pneu",
    shampoo: "Shampoo",
    vestido: "Vestido",
  };
  for (const [consulta, nome] of Object.entries(casos)) assert.equal(sugerir(consulta)[0].nome, nome, consulta);
});

test("nome popular leva ao código do próprio produto, não ao do parecido", () => {
  const casos = {
    "açúcar mascavo": "17011400",
    "arroz integral": "10062020",
    "asa de frango": "02071413",
    colônia: "33030020",
    creche: "122011100",
    "extrato de tomate": "20029000",
    "filé de frango": "02071422",
    "filé de peixe": "03043100",
    "leite desnatado": "04011010",
    pãozinho: "19059090",
    parmesão: "04069010",
    "queijo coalho": "04069020",
    "queijo minas": "04061090",
    "queijo ralado": "04062000",
  };
  for (const [consulta, codigo] of Object.entries(casos)) assert.equal(sugerir(consulta)[0].codigo, codigo, consulta);
  const queijos = sugerir("queijo").map(({ nome }) => nome);
  for (const nome of ["Queijo mozarela", "Queijo prato ou coalho", "Queijo parmesão", "Queijo gorgonzola"]) {
    assert.ok(queijos.includes(nome), nome);
  }
});

test("busca no catálogo: o termo precisa começar uma palavra", () => {
  const achado = (codigo, ...caminho) => ({ codigo, descricao: "", caminho });
  const ncm = [achado("1", "Armas de fogo", "Pistolas de êmbolo"), achado("2", "Massas", "Misturas (bolo e pão)")];
  assert.deepEqual(
    doCatalogo({ ncm, nbs: [] }, "bolo", false).map((sugestao) => sugestao.codigo),
    ["2"],
  );
});

test("busca no catálogo: quem só cita o termo de passagem sai da lista", () => {
  const semRuido = { cerveja: /^3807/, medicamento: /^1905/, gasolina: /^(2620|3811)/ };
  for (const [consulta, ruido] of Object.entries(semRuido)) {
    const codigos = codigosDe(consulta);
    assert.ok(codigos.length > 1, consulta);
    assert.deepEqual(
      codigos.filter((codigo) => ruido.test(codigo)),
      [],
      consulta,
    );
  }
  assert.ok(codigosDe("cerveja").includes("22030000"));
});

test("busca no catálogo: o termo no pai mantém os tipos do produto", () => {
  for (const codigo of ["10061010", "10062010", "10062020", "10064000"]) {
    assert.ok(codigosDe("arroz").slice(0, 7).includes(codigo), codigo);
  }
  for (const codigo of ["10061091", "10063011", "10063029"]) assert.ok(codigosDe("arroz").includes(codigo), codigo);
  assert.ok(codigosDe("leite").slice(0, 7).includes("04011010"));
});

test("busca no catálogo: nome vale mais que o pai, e o começo do nome mais que o meio", () => {
  const achado = (codigo, ...caminho) => ({ codigo, descricao: "", caminho });
  const ncm = [
    achado("1", "Vinho", "Tinto"),
    achado("2", "Barris para vinho"),
    achado("3", "Vinho branco"),
    achado("4", "Rolhas, mesmo para vinho"),
  ];
  const ordenados = doCatalogo({ ncm, nbs: [] }, "vinho", false).map((sugestao) => sugestao.codigo);
  assert.deepEqual(ordenados, ["3", "2", "1"]);
});

test("busca por número mantém todos os achados do catálogo", () => {
  const { ncm } = procurar("3004", "2027-03-01");
  assert.equal(sugerir("3004").length, ncm.length);
});
