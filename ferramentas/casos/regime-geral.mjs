import { casosDeArredondamento } from "./arredondamento.mjs";
import { COMPONENTES_DA_BASE } from "./base-calculo.mjs";
import { casoGeral, nomeDaAlteracao, operacaoValida, repetir } from "./caso.mjs";
import { porCodigoCrescente } from "./consultas.mjs";
import { decimal, numeroCru } from "./numeros.mjs";
import { aliquota, dataQualquer, dinheiro } from "./sorteio.mjs";
import { casosDeTributacao } from "./tributacao.mjs";

const NOMENCLATURAS_TENTADAS = ["vinculada", "vinculada", "vinculada", "ausente", "ncm", "nbs", "ncm", "nbs"];
const HORARIOS_DE_BORDA = ["T00:00:00-03:00", "T23:59:59-03:00", "T10:00:00Z", "T23:30:00+05:00"];

const CAMPOS_INVALIDOS_DA_OPERACAO = [
  ["id", undefined],
  ["versao", undefined],
  ["municipio", undefined],
  ["itens", undefined],
  ["itens", []],
  ["dhFatoGerador", undefined],
  ["dhFatoGerador", "2027-03-03"],
  ["dhFatoGerador", "2027-13-03T10:00:00-03:00"],
  ["dhFatoGerador", "2027-02-30T10:00:00-03:00"],
  ["dhFatoGerador", "2027-03-03T10:00:00"],
  ["municipio", "abc"],
  ["tpDoc", "x"],
];

const CAMPOS_INVALIDOS_DO_ITEM = [
  ["numero", undefined],
  ["numero", 0],
  ["numero", 10000000],
  ["cst", undefined],
  ["cst", "00"],
  ["cst", "0000"],
  ["cst", "ABC"],
  ["cst", "999"],
  ["cClassTrib", undefined],
  ["cClassTrib", "00001"],
  ["cClassTrib", "ABCDEF"],
  ["cClassTrib", "999999"],
  ["cst", "200"],
  ["baseCalculo", undefined],
  ["baseCalculo", numeroCru("-0.01")],
  ["baseCalculo", numeroCru("1.001")],
  ["baseCalculo", numeroCru("99999999999999.00")],
  ["baseCalculo", numeroCru("9999999999999.99")],
  ["baseCalculo", numeroCru("0")],
  ["baseCalculo", "10.50"],
  ["baseCalculo", "dez"],
  ["baseCalculo", numeroCru("1E+3")],
  ["quantidade", numeroCru("0")],
  ["quantidade", numeroCru("-1")],
  ["quantidade", numeroCru("1.00001")],
  ["quantidade", numeroCru("100000000000")],
  ["quantidade", undefined],
  ["unidade", undefined],
];

function casoDaClassificacao(contexto, sorteio, classificacao, data) {
  const tentativas = NOMENCLATURAS_TENTADAS.map((nomenclatura) => {
    const item = contexto.item(sorteio, classificacao, data, { nomenclatura });
    return contexto.operacao(sorteio, data, [item]);
  });
  return casoGeral(`${classificacao.codigo} em ${data}`, ...tentativas);
}

function casosPorCodigo(contexto, sorteio, codigos) {
  return codigos.flatMap((codigo) =>
    ["2026-03-15", "2027-03-15", "2033-07-01"].flatMap((data) => {
      const classificacao = contexto.porCodigo(codigo, data);
      if (!classificacao || (data === "2033-07-01" && sorteio.talvez(0.7))) return [];
      return [casoDaClassificacao(contexto, sorteio, classificacao, data)];
    }),
  );
}

function casosSoNoInicio(contexto, sorteio, codigos) {
  return contexto.tabelas.classificacoes
    .filter(contexto.doGeral)
    .filter((classificacao) => !codigos.includes(classificacao.codigo))
    .sort(porCodigoCrescente)
    .filter(
      (classificacao) =>
        classificacao.inicio >= "2026-01-01" &&
        contexto.porCodigo(classificacao.codigo, classificacao.inicio) === classificacao,
    )
    .map((classificacao) => casoDaClassificacao(contexto, sorteio, classificacao, classificacao.inicio));
}

function operacaoDoSeletivo(contexto, sorteio, { classificacao, data }) {
  const prefixo = sorteio.um(contexto.prefixosSeletivo(data));
  const ncms = contexto.ncmsEm(data);
  const cabem = ncms.filter(({ codigo }) => codigo.startsWith(prefixo)).concat(ncms.slice(0, 1));
  const ncm = sorteio.um(cabem).codigo;
  const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data, { nomenclatura: "ausente" });
  item.ncm = ncm;
  item.impostoSeletivo = contexto.seletivo(sorteio, data, { classificacao, base: item.baseCalculo });
  item.baseCalculo = undefined;
  if (item.aliquotasNominais) {
    item.aliquotasNominais.impostoSeletivo = { adValorem: aliquota(sorteio, 40), adRem: aliquota(sorteio, 5) };
  }
  return contexto.operacao(sorteio, data, [item]);
}

function casosDoSeletivoPorCodigo(contexto, sorteio) {
  const data = "2027-03-15";
  return contexto.classificacoesEm(data, contexto.doSeletivo).map((classificacao) => {
    const tentativas = repetir(8, () => operacaoDoSeletivo(contexto, sorteio, { classificacao, data }));
    return casoGeral(`IS ${classificacao.codigo} em ${data}`, ...tentativas);
  });
}

function casosPorClassificacao(contexto) {
  const sorteio = contexto.novoSorteio("cclasstrib");
  const vigentes = contexto.classificacoesEm("2027-03-15").concat(contexto.classificacoesEm("2026-03-15"));
  const codigos = [...new Set(vigentes.map(({ codigo }) => codigo))].sort();
  return [
    ...casosPorCodigo(contexto, sorteio, codigos),
    ...casosSoNoInicio(contexto, sorteio, codigos),
    ...casosDoSeletivoPorCodigo(contexto, sorteio),
  ];
}

function classificacoesPorCodigo(contexto, codigos, data) {
  return codigos.map((codigo) => contexto.porCodigo(codigo, data)).filter(Boolean);
}

function amostra(contexto, data) {
  const codigos = ["000001", "011001", "200003", "200028", "410001", "510001", "550001"];
  return classificacoesPorCodigo(contexto, codigos, data);
}

function casosPorData(contexto) {
  const sorteio = contexto.novoSorteio("datas");
  return [...new Set([...contexto.datas, "2027-02-28", "2027-03-01"])].flatMap((data) => {
    const disponiveis = contexto.classificacoesEm(data);
    const escolhidas = classificacoesPorCodigo(contexto, ["000001", "200003", "510001", "620001"], data);
    if (disponiveis.length) escolhidas.push(sorteio.um(disponiveis), sorteio.um(disponiveis));
    else escolhidas.push(...amostra(contexto, "2026-01-01").slice(0, 2));
    return escolhidas.map((classificacao, i) => {
      const item = contexto.item(sorteio, classificacao, data);
      const operacao = contexto.operacao(sorteio, data, [item], { hora: sorteio.um(HORARIOS_DE_BORDA) });
      return casoGeral(`data ${data} ${classificacao.codigo} ${i}`, operacao);
    });
  });
}

function casosPorUf(contexto, sorteio) {
  return contexto.siglas.flatMap((uf) =>
    repetir(3, (i) => {
      const data = i === 0 ? "2026-05-10" : dataQualquer(sorteio);
      const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data);
      const local = contexto.municipio(sorteio, uf);
      return casoGeral(`local ${uf} ${i}`, contexto.operacao(sorteio, data, [item], { local, semUf: i === 2 }));
    }),
  );
}

function casosDeLocalInvalido(contexto, sorteio) {
  const data = "2027-02-02";
  const gaucho = () => contexto.municipio(sorteio, "RS").codigo;
  const locais = {
    "municipio de outra UF": () => ({ codigo: gaucho(), uf: "SP" }),
    "municipio inexistente": () => ({ codigo: 1234567, uf: "SP" }),
    "municipio inexistente sem UF": () => ({ codigo: 1234567 }),
    "UF inexistente": () => ({ codigo: gaucho(), uf: "ZZ" }),
    "UF minuscula": () => ({ codigo: gaucho(), uf: "rs" }),
    "municipio acima do limite": () => ({ codigo: 353950910, uf: "SP" }),
    "municipio negativo": () => ({ codigo: -1, uf: "SP" }),
    "UF com tres letras": () => ({ codigo: 4314902, uf: "RSS" }),
  };
  return Object.entries(locais).map(([nome, criarLocal]) => {
    const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data);
    return casoGeral(nome, contexto.operacao(sorteio, data, [item], { local: criarLocal() }));
  });
}

function casosPorLocalidade(contexto) {
  const sorteio = contexto.novoSorteio("localidades");
  return [...casosPorUf(contexto, sorteio), ...casosDeLocalInvalido(contexto, sorteio)];
}

function casosDoEnte(contexto, sorteio, { ente, data }) {
  const escolhidas = amostra(contexto, data).filter(({ codigo }) =>
    ["000001", "200003", "200028", "510001"].includes(codigo),
  );
  escolhidas.push(sorteio.um(contexto.classificacoesEm(data)));
  return escolhidas.map((classificacao, i) => {
    const item = contexto.item(sorteio, classificacao, data);
    const tpOperGov = sorteio.talvez(0.6) ? sorteio.inteiro(1, 5) : undefined;
    const compra = { tpEnteGov: ente, tpOperGov };
    const nome = `ente ${ente} ${classificacao.codigo} em ${data} ${i}`;
    return casoGeral(nome, contexto.operacao(sorteio, data, [item], { compra }));
  });
}

function casosDeCompraInvalida(contexto, sorteio) {
  const data = "2027-06-01";
  const invalidas = [{ tpEnteGov: 0 }, { tpEnteGov: 7 }, { tpOperGov: 1 }, { tpEnteGov: 1, tpOperGov: 9 }, {}];
  return invalidas.map((compra) => {
    const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data);
    const nome = `compra invalida ${JSON.stringify(compra)}`;
    return casoGeral(nome, contexto.operacao(sorteio, data, [item], { compra }));
  });
}

function casosDeCompraGovernamental(contexto) {
  const sorteio = contexto.novoSorteio("compra");
  const porEnte = ["2026-06-01", "2027-02-28", "2027-03-01", "2027-06-01", "2029-06-01"].flatMap((data) =>
    [1, 2, 3, 4, 5, 6].flatMap((ente) => casosDoEnte(contexto, sorteio, { ente, data })),
  );
  return [...porEnte, ...casosDeCompraInvalida(contexto, sorteio)];
}

function trocasDeNomenclatura(contexto, sorteio, data) {
  const ncm = () => sorteio.um(contexto.ncmsEm(data)).codigo;
  const nbs = () => sorteio.um(contexto.nbssEm(data)).codigo;
  return [
    () => ({}),
    () => ({ ncm: ncm(), nbs: undefined }),
    () => ({ nbs: nbs(), ncm: undefined }),
    () => ({ ncm: undefined, nbs: undefined }),
    () => ({ ncm: sorteio.um(["99999999", "abcdefgh"]), nbs: undefined }),
    () => ({ nbs: "999999999", ncm: undefined }),
    () => ({ ncm: ncm(), nbs: nbs() }),
    (item) => ({ ncm: (item.ncm ?? ncm()).slice(0, sorteio.um([2, 4, 6])), nbs: undefined }),
    () => ({ ncm: sorteio.um(["00000000", "00", ""]), nbs: undefined }),
  ];
}

function comNomenclaturaVinculada(contexto, data) {
  const { ncmAplicavel, nbsAplicavel } = contexto.tabelas;
  const vinculadas = new Set([...ncmAplicavel, ...nbsAplicavel].map((vinculo) => vinculo.classificacao));
  return contexto.classificacoesEm(data).filter((classificacao) => vinculadas.has(classificacao.id));
}

function casosDeNomenclatura(contexto) {
  const sorteio = contexto.novoSorteio("nomenclatura");
  return ["2026-09-09", "2027-09-09"].flatMap((data) => {
    const vinculadas = comNomenclaturaVinculada(contexto, data);
    const trocas = trocasDeNomenclatura(contexto, sorteio, data);
    return repetir(90, (i) => {
      const classificacao = sorteio.talvez(0.75) ? sorteio.um(vinculadas) : contexto.tributacaoIntegralEm(data);
      const item = contexto.item(sorteio, classificacao, data);
      Object.assign(item, trocas[i % trocas.length](item));
      const tpDoc = i % 2 ? sorteio.um([55, 65, 57, 62]) : undefined;
      const nome = `nomenclatura ${classificacao.codigo} em ${data} ${i}`;
      return casoGeral(nome, contexto.operacao(sorteio, data, [item], { tpDoc }));
    });
  });
}

function casosDoTipoDeDocumento(contexto, sorteio, { tipo, data }) {
  const { tiposDfe, tiposDfeClassificacoes } = contexto.tabelas;
  const tipoId = tiposDfe.find((documento) => documento.tipo === tipo).id;
  const ligadas = new Set(
    tiposDfeClassificacoes.filter((ligacao) => ligacao.tipoDfe === tipoId).map((ligacao) => ligacao.classificacao),
  );
  const cabem = contexto.classificacoesEm(data).filter((classificacao) => ligadas.has(classificacao.id));
  return repetir(3, (i) => {
    const fora = i === 2 || !cabem.length;
    const tentativas = repetir(fora ? 1 : 6, () => {
      const classificacao = sorteio.um(fora ? contexto.classificacoesEm(data) : cabem);
      const item = contexto.item(sorteio, classificacao, data);
      return contexto.operacao(sorteio, data, [item], { tpDoc: tipo });
    });
    return casoGeral(`tpDoc ${tipo} em ${data} ${i}`, ...tentativas);
  });
}

function casosDeDocumentoInvalido(contexto, sorteio) {
  const data = "2027-07-07";
  return [0, 1, 999, 1000, -1].map((tipo) => {
    const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data);
    return casoGeral(`tpDoc invalido ${tipo}`, contexto.operacao(sorteio, data, [item], { tpDoc: tipo }));
  });
}

function casosDeDocumento(contexto) {
  const sorteio = contexto.novoSorteio("documentos");
  const tipos = contexto.tabelas.tiposDfe.map((documento) => documento.tipo).sort((a, b) => a - b);
  const porTipo = ["2026-07-07", "2027-07-07"].flatMap((data) =>
    tipos.flatMap((tipo) => casosDoTipoDeDocumento(contexto, sorteio, { tipo, data })),
  );
  return [...porTipo, ...casosDeDocumentoInvalido(contexto, sorteio)];
}

function casosDeVariosItens(contexto) {
  const sorteio = contexto.novoSorteio("itens");
  return repetir(60, (i) => {
    const data = dataQualquer(sorteio);
    const lista = amostra(contexto, data);
    const quantos = sorteio.inteiro(2, 5);
    const itens = repetir(quantos, (k) => contexto.item(sorteio, sorteio.um(lista), data, { numero: quantos - k }));
    const compra = i % 6 === 5 ? { tpEnteGov: sorteio.inteiro(1, 6) } : undefined;
    return casoGeral(`varios itens ${i}`, contexto.operacao(sorteio, data, itens, { compra }));
  });
}

function casosDeCampoDaOperacao(contexto, sorteio) {
  return CAMPOS_INVALIDOS_DA_OPERACAO.map(([campo, valor]) => {
    const operacao = Object.assign(operacaoValida(contexto, sorteio), { [campo]: valor });
    return casoGeral(`operacao ${nomeDaAlteracao(campo, valor)}`, operacao);
  });
}

function casosDeCampoDoItem(contexto, sorteio) {
  return CAMPOS_INVALIDOS_DO_ITEM.map(([campo, valor]) => {
    const operacao = operacaoValida(contexto, sorteio);
    Object.assign(operacao.itens[0], { [campo]: valor });
    return casoGeral(`item ${nomeDaAlteracao(campo, valor)}`, operacao);
  });
}

function casosDeCorpoInvalido() {
  return ["{}", "[]", '{"id":', '"texto"', "null"].map((texto, i) => casoGeral(`corpo invalido ${i}`, texto));
}

function operacaoComComponentes(contexto, sorteio, { data, tpDoc, componentes, base }) {
  const nomenclatura = sorteio.um(["ausente", "ncm", "nbs"]);
  const item = contexto.item(sorteio, contexto.tributacaoIntegralEm(data), data, { nomenclatura });
  item.baseCalculo = base;
  item.gComponentesBC = Object.fromEntries(
    componentes.map((componente) => {
      const teto = componente === "vProd" ? 500000 : 20000;
      return [componente, numeroCru(decimal(sorteio.inteiro(0, teto), 2))];
    }),
  );
  return contexto.operacao(sorteio, data, [item], { tpDoc });
}

function casosDeComponentesDaBase(contexto, sorteio) {
  return repetir(40, (i) => {
    const data = sorteio.um(["2026-03-03", "2027-03-03", "2033-03-03"]);
    const componentes = ["vProd", ...COMPONENTES_DA_BASE.filter(() => sorteio.talvez(0.3))];
    const operacao = operacaoComComponentes(contexto, sorteio, {
      data,
      componentes,
      tpDoc: sorteio.um([55, 65, 55, 65, undefined, 57]),
      base: i % 7 === 6 ? dinheiro(sorteio) : undefined,
    });
    return casoGeral(`componentes da base ${i}`, operacao);
  });
}

function casosDeValidacao(contexto) {
  const sorteio = contexto.novoSorteio("validacoes");
  return [
    ...casosDeCampoDaOperacao(contexto, sorteio),
    ...casosDeCampoDoItem(contexto, sorteio),
    ...casosDeCorpoInvalido(),
    ...casosDeComponentesDaBase(contexto, sorteio),
  ];
}

export function casosGerais(contexto) {
  return {
    cclasstrib: casosPorClassificacao(contexto),
    datas: casosPorData(contexto),
    localidades: casosPorLocalidade(contexto),
    "compra-governamental": casosDeCompraGovernamental(contexto),
    tributacao: casosDeTributacao(contexto),
    nomenclatura: casosDeNomenclatura(contexto),
    documentos: casosDeDocumento(contexto),
    arredondamento: casosDeArredondamento(contexto),
    "varios-itens": casosDeVariosItens(contexto),
    validacoes: casosDeValidacao(contexto),
  };
}
