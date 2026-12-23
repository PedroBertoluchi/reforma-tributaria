import assert from "node:assert/strict";
import { test } from "node:test";
import { readdir, readFile } from "node:fs/promises";
import {
  aplicarEstado,
  avaliar,
  confirmarSubstancia,
  escolherOpcao,
  estadoDaVenda,
  guardarItem,
  Motor,
  novaVenda,
  POPULARES,
  usarRemedio,
  usarSugestao,
} from "./dist/sem-dom.js";

const HOJE = "2026-12-23";
const SAO_PAULO = { uf: "SP", municipio: "3550308" };
const motor = new Motor();
const pertence = (uf, municipio) => motor.municipios(uf).some(({ codigo }) => String(codigo) === municipio);
const aplicar = (nova, estado) => aplicarEstado(nova, estado, HOJE, pertence);
const DIPIRONA = { nome: "Dipirona", caminho: "", tipo: "ncm", codigo: "29331111" };

function venda(estado = {}) {
  const nova = novaVenda();
  aplicar(nova, estado);
  return nova;
}

function escolhida(sugestao, valor = "350.00") {
  const nova = venda({ valor });
  usarSugestao(nova, sugestao);
  return nova;
}

const linhasDaConta = (avaliacao) => avaliacao.recibo.memoria.map((linha) => linha.texto);

const avaliado = (estado) => avaliar(venda(estado), motor, HOJE);

test("vazia: sem item não há conta nem evento", () => {
  const avaliacao = avaliado();
  assert.equal(avaliacao.tipo, "vazia");
  assert.equal(avaliacao.mensagem, "Diga o que você vende e por quanto.");
  assert.equal(avaliacao.tratamento, null);
  assert.deepEqual([avaliacao.detalhe.entrada, avaliacao.detalhe.resumo.total], [null, ""]);
});

test("calculada: arroz da cesta básica não paga CBS nem IBS", () => {
  const avaliacao = avaliado({ codigo: "10063021", valor: "100.00" });
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.resolvido.tratamento, "200003");
  assert.equal(avaliacao.recibo.isento, true);
  assert.equal(avaliacao.recibo.total, "R$ 0,00");
  assert.equal(avaliacao.recibo.valores.comImpostos, "R$ 100,00");
});

test("calculada: imposto pequeno perto de uma venda enorme não vira 0%", () => {
  const nova = venda({ codigo: "22030000", valor: "350.00" });
  guardarItem(nova, avaliar(nova, motor, HOJE).itemAtual);
  aplicar(nova, { codigo: "10063021", valor: "1234567.89" });
  const { recibo } = avaliar(nova, motor, HOJE);
  assert.equal(recibo.total, "R$ 52,99");
  assert.equal(recibo.percentual, "menos de 0,01%");
  assert.match(recibo.textoParaCopiar, /Imposto: R\$ 52,99 \(menos de 0,01%\)/);
});

test("calculada: pré-escola paga com redução e mostra quanto seria sem ela", () => {
  const avaliacao = avaliado({ codigo: "122011200", valor: "1200.00" });
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.resolvido.tratamento, "200028");
  assert.equal(avaliacao.recibo.total, "R$ 50,40");
  assert.equal(avaliacao.recibo.percentual, "4,2%");
  assert.equal(avaliacao.recibo.semReducao, "Sem essa redução seriam R$ 126,00.");
  assert.equal(avaliacao.recibo.exportacao, null);
});

test("calculada: cerveja soma o Imposto Seletivo da lei e oferece o campo da alíquota", () => {
  const avaliacao = avaliado({ codigo: "22030000", valor: "150.00" });
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.detalhe.resumo.seletivo, "6.30");
  assert.equal(avaliacao.seletivo.taxa, "4,2");
  assert.equal(avaliacao.seletivo.podeVoltar, false);
  assert.equal(avaliacao.recibo.simulacao, false);
  assert.ok(avaliacao.recibo.notas.some((nota) => nota.texto.startsWith("Imposto Seletivo: ")));
});

test("calculada: sem valor mostra só o percentual e não emite a entrada", () => {
  const avaliacao = avaliado({ codigo: "122011200" });
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.recibo.total, null);
  assert.equal(avaliacao.recibo.textoParaCopiar, null);
  assert.equal(avaliacao.itemAtual, null);
  assert.deepEqual([avaliacao.detalhe.entrada, avaliacao.detalhe.resumo.percentual], [null, "4.20"]);
});

test("pendente: entre 01/01 e 28/02/2027 não mostra número", () => {
  for (const data of ["2027-01-01", "2027-02-28"]) {
    const avaliacao = avaliado({ codigo: "22030000", valor: "100.00", data });
    assert.equal(avaliacao.tipo, "pendente", data);
    assert.equal(avaliacao.cobranca.botao, "Ver a partir de 1º de março", data);
    assert.equal(avaliacao.detalhe.saida, null, data);
  }
});

test("pendente: em 2029 sem município falta o local", () => {
  const avaliacao = avaliado({ codigo: "10063021", valor: "100.00", data: "2029-02-02", uf: "SP" });
  assert.equal(avaliacao.tipo, "pendente");
  assert.equal(avaliacao.mensagem, "Faltam os percentuais da CBS, do IBS do estado e do IBS do município.");
  assert.equal(avaliacao.formulario.mostraLocal, true);
  assert.ok(avaliacao.formulario.municipios.length > 600);
});

test("pendente: em 2029 com município faltam as alíquotas", () => {
  const avaliacao = avaliado({ codigo: "10063021", valor: "100.00", data: "2029-02-02", ...SAO_PAULO });
  assert.equal(avaliacao.tipo, "pendente");
  assert.equal(avaliacao.mensagem, "Faltam os percentuais da CBS, do IBS do estado e do IBS do município.");
  assert.equal(avaliacao.aliquotas.painel.visivel, true);
});

test("pendente: alíquota digitada inválida marca o campo", () => {
  const nova = venda({ codigo: "10063021", valor: "100.00", data: "2029-02-02", ...SAO_PAULO });
  nova.nominais[2029] = { cbs: "101" };
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "pendente");
  assert.equal(avaliacao.mensagem, "Corrija o campo marcado para ver o resultado.");
  assert.equal(avaliacao.erros.get("cbs"), "Informe um percentual de 0 a 100, por exemplo 10,4.");
});

test("pendente: data ausente ou anterior a 2026", () => {
  const nova = venda({ codigo: "10063021" });
  nova.periodo = "outra";
  assert.equal(avaliar(nova, motor, HOJE).mensagem, "Informe a data da venda.");
  nova.dataOutra = "2025-12-31";
  assert.equal(avaliar(nova, motor, HOJE).mensagem, "Escolha uma data a partir de 01/01/2026.");
});

test("pendente: produto com mais de um jeito de vender pergunta qual", () => {
  const nova = venda({ valor: "100.00" });
  nova.item = {
    nome: "Peixe",
    tipo: "ncm",
    codigo: "",
    opcao: null,
    tratamento: "",
    opcoes: [
      { rotulo: "Tilápia", codigo: "03027100" },
      { rotulo: "Outro peixe", codigo: "03021400" },
    ],
  };
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tratamento.faixa.tipo, "comoEVendido");
  assert.equal(avaliacao.tipo, "perguntando");
  assert.equal(avaliacao.tratamento.faixa.titulo, "Qual deles você vende?");
});

test("recusada: código que não existe na tabela", () => {
  for (const codigo of ["99999999", "123"]) {
    const avaliacao = avaliado({ codigo, valor: "10.00" });
    assert.equal(avaliacao.tipo, "recusada", codigo);
    assert.equal(avaliacao.erro.codigo, "REG-002", codigo);
    assert.equal(avaliacao.detalhe.saida, null, codigo);
  }
});

test("vários itens: a conta soma os guardados com o atual", () => {
  const nova = venda({ codigo: "22030000", tratamento: "000001", valor: "100.00" });
  nova.completo = true;
  const primeiro = avaliar(nova, motor, HOJE);
  guardarItem(nova, primeiro.itemAtual);
  aplicar(nova, { codigo: "122011200", valor: "1200.00" });
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.recibo.titulo, "Imposto nesta venda (2 itens)");
  assert.equal(avaliacao.detalhe.entrada.itens.length, 2);
  assert.deepEqual(
    avaliacao.itens.linhas.map((linha) => [linha.valor, linha.tratamento]),
    [["R$ 100,00", "Venda comum, sem redução"]],
  );
  assert.match(avaliacao.recibo.textoParaCopiar, /^Venda com 2 itens em 01\/03\/2027\n/);
});

test("definirEstado com outra UF solta o município da anterior", () => {
  for (const uf of ["RJ", "", "ZZ"]) {
    const nova = venda({ codigo: "10063021", valor: "100.00", ...SAO_PAULO });
    aplicar(nova, { uf });
    assert.equal(nova.municipio, "", uf);
    assert.equal(avaliar(nova, motor, HOJE).tipo, "calculada", uf);
  }
});

test("definirEstado que diz a UF sem município limpa o anterior", () => {
  const nova = venda({ codigo: "10063021", ...SAO_PAULO });
  aplicar(nova, { uf: "SP" });
  assert.equal(nova.municipio, "");
});

test("definirEstado descarta o município que não é da UF", () => {
  const nova = venda({ codigo: "10063021", valor: "100.00", uf: "RJ", municipio: "3550308" });
  assert.equal(nova.municipio, "");
  assert.equal(avaliar(nova, motor, HOJE).tipo, "calculada");
  aplicar(nova, { uf: "SP", municipio: "3550308" });
  aplicar(nova, { municipio: "3304557" });
  assert.equal(nova.municipio, "3550308");
});

test("definirEstado só com o tratamento troca o do item que está na tela", () => {
  const nova = venda({ codigo: "122011200", valor: "1200.00" });
  aplicar(nova, { tratamento: "000001" });
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.resolvido.codigo, "122011200");
  assert.equal(avaliacao.resolvido.tratamento, "000001");
  assert.equal(avaliacao.recibo.total, "R$ 126,00");
});

test("código incompleto é recusado e volta como foi informado", () => {
  const nova = venda({ codigo: "1006", valor: "10.00" });
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "recusada");
  assert.equal(avaliacao.erro.codigo, "REG-002");
  assert.equal(nova.item.codigo, "1006");
  assert.equal(estadoDaVenda(nova, avaliacao.resolvido, HOJE).codigo, "1006");
});

test("recusada: erro do motor leva o código dele no detalhe", () => {
  const nova = venda({ codigo: "10063021", valor: "100.00", uf: "RJ" });
  nova.municipio = "3550308";
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "recusada");
  assert.equal(avaliacao.erro.codigo, "MunicipioNaoPertencente");
  assert.equal(avaliacao.defeito, null);
});

test("recusada: exceção que não veio do motor é devolvida como defeito", () => {
  const quebrado = new Motor();
  quebrado.rodar = () => {
    throw new TypeError("quebrou");
  };
  const avaliacao = avaliar(venda({ codigo: "10063021", valor: "100.00" }), quebrado, HOJE);
  assert.equal(avaliacao.tipo, "recusada");
  assert.equal(avaliacao.erro.codigo, "falha");
  assert.ok(avaliacao.defeito instanceof TypeError);
});

test("cada classificação fica no grupo do tributo dela em todas as vigências", () => {
  const doSeletivo = new Set(motor.tabelas.por("tributosSituacoes", "tributo", 1).map((ligacao) => ligacao.situacao));
  const linhas = motor.tabelas.linhas("classificacoes");
  for (const data of new Set(linhas.flatMap((linha) => [linha.inicio, linha.fim ?? linha.inicio]))) {
    const vigentes = linhas.filter((linha) => linha.inicio <= data && (linha.fim === null || data <= linha.fim));
    const doGrupo = vigentes.filter((linha) => doSeletivo.has(linha.situacao)).length;
    const { cbs, seletivo } = motor.separadas(data);
    assert.deepEqual([cbs.length, seletivo.length], [vigentes.length - doGrupo, doGrupo], data);
  }
});

test("substância do capítulo 29 pergunta antes de mostrar qualquer número", () => {
  const nova = escolhida(DIPIRONA);
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "perguntando");
  assert.equal(avaliacao.tratamento.faixa.titulo, "Dipirona: remédio ou matéria-prima?");
  assert.equal(avaliacao.recibo, undefined);
  assert.equal(avaliacao.detalhe.resumo.percentual, "");
  assert.equal(estadoDaVenda(nova, avaliacao.resolvido, HOJE).codigo, "");
  confirmarSubstancia(nova);
  const confirmada = avaliar(nova, motor, HOJE);
  assert.equal(confirmada.tipo, "calculada");
  assert.equal(confirmada.tratamento.faixa.descricao, "Paga a alíquota cheia");
  assert.match(confirmada.recibo.textoParaCopiar, /\nSubstância pura, para indústria ou laboratório\n/);
});

test("substância: código digitado inteiro e modo completo não perguntam", () => {
  const digitada = venda({ valor: "350.00" });
  usarSugestao(digitada, DIPIRONA, true);
  assert.equal(avaliar(digitada, motor, HOJE).tipo, "calculada");
  const completa = escolhida(DIPIRONA);
  completa.completo = true;
  assert.equal(avaliar(completa, motor, HOJE).tipo, "calculada");
  assert.equal(avaliado({ codigo: "29331111", valor: "350.00" }).tipo, "calculada");
});

test("remédio pronto abre a pergunta com o remédio comum primeiro", () => {
  const nova = escolhida(DIPIRONA);
  usarRemedio(nova);
  const { tipo, tratamento } = avaliar(nova, motor, HOJE);
  assert.equal(tipo, "perguntando");
  assert.equal(tratamento.faixa.titulo, "Qual é o seu caso?");
  const [primeira, ...demais] = tratamento.faixa.opcoes.map(({ principal, apoio }) => [principal, apoio]);
  assert.deepEqual(primeira, ["Remédio comum de farmácia ou manipulado", "Redução de 60%"]);
  assert.deepEqual(demais.at(-1), ["Nenhum dos três acima", "Paga a alíquota cheia"]);
  escolherOpcao(nova, tratamento.faixa.opcoes[0].posicao);
  const respondida = avaliar(nova, motor, HOJE);
  assert.equal(respondida.formulario.produto, "Remédio");
  assert.equal(respondida.tratamento.faixa.descricao, "Redução de 60%: remédio registrado ou manipulado");
  assert.match(respondida.recibo.textoParaCopiar, /\nRemédio comum de farmácia ou manipulado\n/);
});

test("a resposta que diz o produto vira o nome e vai no texto copiado", () => {
  const nova = escolhida({
    nome: "Cerveja",
    caminho: "",
    tipo: "ncm",
    codigo: "",
    opcoes: [
      { rotulo: "Cerveja com álcool", codigo: "22030000" },
      { rotulo: "Cerveja sem álcool", codigo: "22029100" },
    ],
  });
  escolherOpcao(nova, 0);
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.formulario.produto, "Cerveja com álcool");
  assert.equal(avaliacao.itemAtual.nome, "Cerveja com álcool");
  assert.match(avaliacao.recibo.textoParaCopiar, /^Cerveja com álcool em 01\/03\/2027\n/);
  assert.match(avaliacao.recibo.textoParaCopiar, /\nValor com esses impostos: R\$ 402,99$/);
});

test("conta passo a passo: Imposto Seletivo entra na base de CBS e IBS", () => {
  const { recibo } = avaliado({ codigo: "22030000", valor: "350.00" });
  assert.deepEqual(
    recibo.memoria.map((linha) => linha.texto),
    [
      "Venda R$ 350,00 + Imposto Seletivo 4,2% (R$ 14,70) = R$ 364,70",
      "CBS: 10,4% de R$ 364,70 = R$ 37,93",
      "IBS do estado: 0,05% de R$ 364,70 = R$ 0,18",
      "IBS do município: 0,05% de R$ 364,70 = R$ 0,18",
      "Base legal: LC 214/2025, Art. 412, I",
    ],
  );
  assert.equal(recibo.baseDosTributos, "CBS e IBS calculados sobre R$ 364,70 (venda + Imposto Seletivo)");
  assert.equal(recibo.partes[0].nome, "Imposto Seletivo");
  assert.equal(recibo.partes[0].lei, "Lei nº 15.588, de 2026");
  assert.equal(
    recibo.simples,
    "No Simples Nacional ou MEI, em regra você não paga esta conta por fora, menos o Imposto Seletivo.",
  );
});

test("conta passo a passo: a redução aparece antes da multiplicação", () => {
  const avaliacao = avaliado({ codigo: "122011200", valor: "900.00" });
  assert.equal(linhasDaConta(avaliacao)[0], "CBS: 10,4% menos 60% = 4,16%; 4,16% de R$ 900,00 = R$ 37,44");
  assert.equal(linhasDaConta(avaliacao).at(-1), "Base legal: LC 214/2025, Art. 129");
  assert.equal(avaliacao.recibo.baseDosTributos, null);
  assert.equal(avaliacao.recibo.simples, "No Simples Nacional ou MEI, em regra você não paga esta conta por fora.");
});

test("conta passo a passo: cigarro soma o valor por maço", () => {
  const [primeira] = linhasDaConta(avaliado({ codigo: "24022000", valor: "100.00" }));
  assert.equal(
    primeira,
    "Venda R$ 100,00 + Imposto Seletivo 66,7% mais R$ 3,50 por maço (1 nesta venda) (R$ 70,20) = R$ 170,20",
  );
});

test("sem valor não há conta; no modo completo fica o texto do motor", () => {
  assert.deepEqual(avaliado({ codigo: "122011200" }).recibo.memoria, []);
  const completa = venda({ codigo: "122011200", valor: "900.00" });
  completa.completo = true;
  assert.match(linhasDaConta(avaliar(completa, motor, HOJE)).join(" "), /A base de cálculo utilizada é de R\$ 900,00/);
});

test("2029 com os três percentuais calcula sem município", () => {
  const estado = { codigo: "122011200", valor: "900.00", data: "2029-03-01" };
  const percentuais = { cbs: "8.8", ibsEstadual: "1", ibsMunicipal: "1" };
  const avaliacao = avaliado({ ...estado, ...percentuais });
  assert.equal(avaliacao.tipo, "calculada");
  assert.equal(avaliacao.recibo.total, "R$ 38,88");
  const semUm = avaliado({ ...estado, ...percentuais, ibsMunicipal: "" });
  assert.equal(semUm.mensagem, "Falta o percentual do IBS do município.");
  const semDois = avaliado({ ...estado, cbs: "8.8" });
  assert.equal(semDois.mensagem, "Faltam os percentuais do IBS do estado e do IBS do município.");
  assert.equal(
    semDois.aliquotas.painel.pedido,
    "IBS do estado e IBS do município de 2029 ainda não foi definida. Informe a alíquota que quer testar.",
  );
  assert.equal(
    avaliado(estado).aliquotas.painel.pedido,
    "A lei ainda não fixou os percentuais de 2029. Se o seu contador tem uma estimativa, preencha abaixo.",
  );
});

test("no modo simples o campo do Seletivo só aparece sem percentual conhecido", () => {
  assert.equal(avaliado({ codigo: "22030000", valor: "100.00" }).seletivo.mostraTaxa, false);
  assert.equal(avaliado({ codigo: "87032210", valor: "100.00" }).seletivo.mostraTaxa, true);
  assert.equal(avaliado({ codigo: "22030000", valor: "100.00", seletivo: "5" }).seletivo.mostraTaxa, true);
});

test("a avaliação não toca no DOM", async () => {
  const pasta = new URL("../src/avaliacao/", import.meta.url);
  for (const arquivo of await readdir(pasta)) {
    const fonte = await readFile(new URL(arquivo, pasta), "utf8");
    assert.doesNotMatch(fonte, /visao\/|\bdocument\b|\bwindow\b/, arquivo);
  }
});

test("pendente: cita de uma vez tudo o que falta e aponta o primeiro campo vazio da tela", () => {
  const cerveja = { codigo: "22030000", valor: "100.00", data: "2029-03-01" };
  const percentuais = { cbs: "9", ibsEstadual: "2", ibsMunicipal: "1" };
  const casos = [
    [cerveja, "Faltam os percentuais do Imposto Seletivo, da CBS, do IBS do estado e do IBS do município."],
    [{ ...cerveja, seletivo: "5" }, "Faltam os percentuais da CBS, do IBS do estado e do IBS do município."],
    [{ ...cerveja, ...percentuais }, "Falta o percentual do Imposto Seletivo."],
    [{ ...cerveja, ...percentuais, seletivo: "5", ibsMunicipal: "" }, "Falta o percentual do IBS do município."],
  ];
  const primeiros = ["taxaSeletivo", "cbs", "taxaSeletivo", "ibsMunicipal"];
  casos.forEach(([estado, mensagem], posicao) => {
    const avaliacao = avaliado(estado);
    assert.deepEqual([avaliacao.mensagem, avaliacao.preencher], [mensagem, primeiros[posicao]]);
  });
});

test("pendente: sem percentual faltando não há o que preencher", () => {
  const nova = venda({ codigo: "10063021" });
  nova.periodo = "outra";
  assert.equal(avaliar(nova, motor, HOJE).preencher, null);
});

test("a ajuda do valor lembra ICMS e ISS enquanto eles existem", () => {
  const ajuda = (data) => avaliado({ codigo: "10063021", data }).formulario.ajudaDoValor;
  for (const data of ["2027-03-01", "2029-01-01", "2032-12-31"]) assert.match(ajuda(data), /ICMS nem ISS/, data);
  assert.doesNotMatch(ajuda("2033-01-01"), /ICMS/);
});

test("remédio pelo código pergunta o que a lei dá, sem aplicar sozinho", () => {
  const daLei = ["200032", "200009", "200010"];
  const casos = [
    ["30039055", daLei, "Nenhum dos três acima"],
    ["30049045", [...daLei, "200038", "515001"], "Venda comum, sem redução"],
  ];
  for (const [codigo, classificacoes, ultima] of casos) {
    const { tipo, tratamento } = avaliado({ codigo, valor: "100.00" });
    assert.equal(tipo, "perguntando", codigo);
    const { opcoes } = tratamento.faixa;
    assert.deepEqual(
      opcoes.map((opcao) => opcao.cClassTrib),
      [...classificacoes, "000001"],
      codigo,
    );
    assert.equal(opcoes.at(-1).principal, ultima, codigo);
  }
});

test("remédio respondido calcula com a redução e mantém as três opções na troca", () => {
  const nova = venda({ codigo: "30039055", tratamento: "200032", valor: "100.00" });
  nova.trocando = true;
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.recibo.total, "R$ 4,20");
  assert.deepEqual(
    avaliacao.tratamento.faixa.trocas.map((troca) => troca.cClassTrib),
    ["200032", "200009", "200010", "000001"],
  );
});

test("combustível no modo simples não calcula, nem aberto pelo link", () => {
  for (const codigo of ["27101259", "27101921", "22071090", "27111910"]) {
    const nova = venda({ codigo, valor: "100.00" });
    const simples = avaliar(nova, motor, HOJE);
    assert.equal(simples.tipo, "pendente", codigo);
    assert.match(simples.mensagem, /^Combustível paga CBS e IBS por litro ou por quilo/, codigo);
    assert.deepEqual([simples.tratamento, simples.resolvido.tratamento, simples.detalhe.saida], [null, "", null]);
    nova.completo = true;
    const completa = avaliar(nova, motor, HOJE);
    assert.equal(completa.tipo, "calculada", codigo);
    assert.match(completa.recibo.alertas.join(" "), /combustíveis têm regime próprio/, codigo);
  }
});

test("combustível guardado no modo completo trava a conta ao voltar para o simples", () => {
  const nova = venda({ codigo: "27101259", valor: "100.00" });
  nova.completo = true;
  guardarItem(nova, avaliar(nova, motor, HOJE).itemAtual);
  nova.completo = false;
  const avaliacao = avaliar(nova, motor, HOJE);
  assert.equal(avaliacao.tipo, "pendente");
  assert.match(avaliacao.mensagem, /^Tire o combustível da lista/);
});

test("pergunta entre produtos diferentes não grava o código de nenhum", () => {
  const perguntada = (nome) => {
    const { tipo, opcoes } = POPULARES.find((popular) => popular.nome === nome);
    const nova = venda({ valor: "100.00" });
    usarSugestao(nova, { nome, caminho: "", tipo, codigo: "", opcoes });
    const avaliacao = avaliar(nova, motor, HOJE);
    assert.equal(avaliacao.tipo, "perguntando", nome);
    return estadoDaVenda(nova, avaliacao.resolvido, HOJE).codigo;
  };
  assert.equal(perguntada("Peixe"), "");
  assert.equal(perguntada("Remédio"), "30049099");
});

test("código que pede resposta pergunta do mesmo jeito pelo nome, pelo código e ao recarregar", () => {
  const comPergunta = POPULARES.filter(
    ({ opcoes }) => opcoes && new Set(opcoes.map(({ codigo }) => codigo)).size === 1,
  );
  assert.ok(comPergunta.length > 10);
  for (const { nome, tipo, opcoes } of comPergunta) {
    const nova = venda({ valor: "1000.00" });
    usarSugestao(nova, { nome, caminho: "", tipo, codigo: "", opcoes });
    const recarregada = avaliado(estadoDaVenda(nova, avaliar(nova, motor, HOJE).resolvido, HOJE));
    const doCatalogo = venda({ valor: "1000.00" });
    usarSugestao(doCatalogo, { nome: "Nome oficial", caminho: "", tipo, codigo: opcoes[0].codigo });
    assert.equal(recarregada.tipo, "perguntando", nome);
    assert.equal(avaliar(doCatalogo, motor, HOJE).tipo, "perguntando", nome);
  }
  const { opcoes } = avaliado({ codigo: "113012000", valor: "1000.00" }).tratamento.faixa;
  assert.deepEqual(
    opcoes.map(({ apoio }) => apoio),
    ["Redução de 30%", "Paga a alíquota cheia"],
  );
});

const doNome = (nome, valor = "100.00") => {
  const popular = POPULARES.find((candidato) => candidato.nome === nome);
  return escolhida({ ...popular, caminho: "", codigo: popular.codigo ?? "" }, valor);
};

test("produto que a lei cita pelo nome sai com o tratamento dele, sem pergunta", () => {
  const casos = {
    "Água sanitária": "200035",
    Banana: "200014",
    "Batata chips": "000001",
    Bolo: "000001",
    Celular: "000001",
    "Extrato de tomate": "200034",
    Fralda: "200035",
    Leite: "200003",
    "Pão francês": "200003",
    "Queijo gorgonzola": "000001",
    "Queijo parmesão": "200003",
    Sal: "200003",
  };
  for (const [nome, cClassTrib] of Object.entries(casos)) {
    const avaliacao = avaliar(doNome(nome), motor, HOJE);
    assert.equal(avaliacao.tipo, "calculada", nome);
    assert.equal(avaliacao.resolvido.tratamento, cClassTrib, nome);
  }
  assert.equal(avaliar(doNome("Bolo", "80.00"), motor, HOJE).recibo.total, "R$ 8,40");
});

test("pelo código, a pergunta diz a condição da lei para aquele produto", () => {
  const casos = {
    19059090: ["É pão francês", "125"],
    20052000: ["É só cozido em água ou vapor, sem sal nem outro ingrediente", "135"],
    20081900: ["É castanha, amendoim ou semente só torrada ou cozida, sem sal nem outro ingrediente", "135"],
    20091200: ["É suco natural, sem açúcar, adoçante nem conservante", "135"],
    38089419: ["É água sanitária", "136", "138"],
  };
  for (const [codigo, [condicao, ...artigos]] of Object.entries(casos)) {
    const { faixa } = avaliado({ codigo, valor: "100.00" }).tratamento;
    assert.equal(faixa.opcoes[0].principal, condicao, codigo);
    assert.deepEqual(
      faixa.regras.map(({ artigo }) => artigo),
      artigos.map((artigo) => "LC 214/2025, art. " + artigo),
      codigo,
    );
    assert.match(faixa.regras[0].link, /^https:\/\/www\.planalto\.gov\.br\//, codigo);
  }
});

test("o link guarda o nome do produto e não aceita nome de outro código", () => {
  const recarregar = (nova) => {
    const estado = estadoDaVenda(nova, avaliar(nova, motor, HOJE).resolvido, HOJE);
    return { estado, produto: avaliado(estado).formulario.produto };
  };
  assert.equal(recarregar(doNome("Bolo")).produto, "Bolo");
  const cerveja = doNome("Cerveja");
  escolherOpcao(cerveja, 0);
  assert.equal(recarregar(cerveja).produto, "Cerveja com álcool");
  assert.equal(recarregar(venda({ codigo: "19059090", tratamento: "000001", valor: "1.00" })).estado.produto, "");
  for (const produto of ["Arroz", "Isento de imposto"]) {
    assert.equal(avaliado({ codigo: "19059090", produto }).formulario.produto, "NCM 1905.90.90", produto);
  }
});

test("resposta dada volta do link calculada e ainda pode ser refeita", () => {
  const avaliacao = avaliado({
    codigo: "113012000",
    produto: "Advogado",
    tratamento: "200052",
    valor: "1000.00",
  });
  assert.equal(avaliacao.tipo, "calculada");
  assert.match(avaliacao.tratamento.faixa.descricao, /^Redução de 30%/);
  assert.equal(avaliacao.tratamento.faixa.podeRefazer, true);
});
