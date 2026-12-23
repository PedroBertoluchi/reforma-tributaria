import { casoDaPasta } from "./caso.mjs";
import { TRIBUTACAO_INTEGRAL } from "./consultas.mjs";
import { rota } from "./contexto.mjs";
import { numeroCru } from "./numeros.mjs";

const lugares = {
  poa: { municipio: 4314902, uf: "RS" },
  caxias: { municipio: 4305108, uf: "RS" },
  sp: { municipio: 3550308, uf: "SP" },
  campinas: { municipio: 3509502, uf: "SP" },
  bh: { municipio: 3106200, uf: "MG" },
  rio: { municipio: 3304557, uf: "RJ" },
  salvador: { municipio: 2927408, uf: "BA" },
  curitiba: { municipio: 4106902, uf: "PR" },
  fortaleza: { municipio: 2304400, uf: "CE" },
  brasilia: { municipio: 5300108, uf: "DF" },
  manaus: { municipio: 1302603, uf: "AM" },
  recife: { municipio: 2611606, uf: "PE" },
};

const nominais = { cbs: numeroCru("8.5"), ibsEstadual: numeroCru("0.05"), ibsMunicipal: numeroCru("0.05") };

const caso = casoDaPasta("base-alterada");

function item(data, campos = {}) {
  return {
    numero: 1,
    ...TRIBUTACAO_INTEGRAL,
    baseCalculo: numeroCru("1000.00"),
    quantidade: numeroCru(1),
    unidade: "UN",
    ...(data >= "2027-01-01" ? { aliquotasNominais: { ...nominais } } : {}),
    ...campos,
  };
}

function operacao(data, local, itens, complemento = {}) {
  const { municipio, uf } = lugares[local];
  const dhFatoGerador = `${data}T10:00:00-03:00`;
  return { id: "caso", versao: "1.0.0", dhFatoGerador, municipio, uf, ...complemento, itens };
}

function geral(nome, data, local, campos, complemento) {
  return caso(nome, rota.geral, operacao(data, local, [item(data, campos)], complemento));
}

function observar(nome, data, local, alteracoes) {
  const itens = alteracoes.map((campos, i) => item(data, { numero: i + 1, ...campos }));
  return caso(nome, rota.observabilidade, operacao(data, local, itens));
}

const grupoSeletivo = (campos = {}) => ({
  ...TRIBUTACAO_INTEGRAL,
  baseCalculo: numeroCru("1000.00"),
  quantidade: numeroCru(10),
  unidade: "UN",
  ...campos,
});

const comSeletivo = (nomenclatura, grupo = {}) => ({
  ...nomenclatura,
  baseCalculo: undefined,
  impostoSeletivo: grupoSeletivo(grupo),
});

function seletivo(nome, data, nomenclatura, grupo, campos = {}) {
  const alteracoes = { ...comSeletivo(nomenclatura, grupo), ...campos };
  return geral(`seletivo ${nome} ${data}`, data, "poa", alteracoes);
}

const comImpostoNominal = (impostoSeletivo) => ({ aliquotasNominais: { ...nominais, impostoSeletivo } });

function casosDePadraoProprio() {
  return [
    ["poa", "2026-03-01"],
    ["poa", "2026-07-01"],
    ["caxias", "2026-02-10"],
    ["sp", "2026-04-14"],
    ["sp", "2026-04-15"],
    ["campinas", "2026-08-20"],
    ["bh", "2026-02-28"],
    ["bh", "2026-03-01"],
    ["bh", "2026-09-30"],
    ["bh", "2026-10-01"],
    ["rio", "2026-05-05"],
    ["salvador", "2026-05-05"],
    ["curitiba", "2026-05-05"],
    ["fortaleza", "2026-05-31"],
    ["fortaleza", "2026-06-01"],
    ["brasilia", "2026-06-30"],
    ["manaus", "2026-06-30"],
    ["recife", "2026-06-30"],
    ["recife", "2026-07-01"],
    ["recife", "2026-12-31"],
  ].map(([local, data]) => geral(`padrão ${local} ${data}`, data, local, { baseCalculo: numeroCru("123456.78") }));
}

function casosDeTratamentoNoPadraoProprio() {
  const reducao = { cst: "200", cClassTrib: "200043", nbs: "115012000", baseCalculo: numeroCru("9876.54") };
  const diferimento = { cst: "515", cClassTrib: "515001", nbs: "114109000", baseCalculo: numeroCru("5000.01") };
  const suspensao = { cst: "550", cClassTrib: "550001", tributacaoRegular: { ...TRIBUTACAO_INTEGRAL } };
  const isento = { cst: "410", cClassTrib: "410001" };
  const uniforme = { cst: "011", cClassTrib: "011001" };
  return [
    geral("padrão 2026 com redução percentual", "2026-08-03", "poa", reducao),
    geral("padrão 2026 com diferimento", "2026-08-03", "sp", diferimento),
    geral("padrão 2026 com suspensão e tributação regular", "2026-08-03", "poa", suspensao),
    geral("padrão 2026 isento não consulta", "2026-08-03", "rio", isento),
    geral("uniforme nacional 2026 ignora alíquota própria", "2026-08-03", "poa", uniforme),
  ];
}

function casosDeCompraENominais() {
  const comEnte = (tpEnteGov) => ({ gCompraGov: { tpEnteGov } });
  return [
    ...[1, 2, 3, 4].map((ente) =>
      geral(`compra governamental ${ente} com padrão próprio 2026`, "2026-08-03", "poa", {}, comEnte(ente)),
    ),
    ...["2027-03-03", "2029-03-03", "2033-03-03"].map((data) =>
      geral(`nominais prevalecem sobre alíquota própria ${data}`, data, "poa", {}),
    ),
    geral("compra governamental 2029 com referência preenchida", "2029-03-03", "poa", {}, comEnte(4)),
  ];
}

function casosDeAliquotaPropria() {
  return [...casosDePadraoProprio(), ...casosDeTratamentoNoPadraoProprio(), ...casosDeCompraENominais()];
}

function casosDeSetorial() {
  const setorial = (cClassTrib, nbs) => ({ cst: "010", cClassTrib, nbs });
  const porData = ["2026-03-01", "2026-06-30", "2026-07-01"].flatMap((data) => [
    geral(`uniforme setorial por NBS ${data}`, data, "recife", setorial("010002", "126011000")),
    geral(`uniforme setorial sem vínculo NBS ${data}`, data, "recife", setorial("010002", "126012000")),
  ]);
  const outra = setorial("010001", "126012000");
  return [...porData, geral("uniforme setorial de outra classificação continua igual", "2026-08-03", "recife", outra)];
}

function casosDeSeletivoPorNbs() {
  const porNbs = [
    ["101011100", ["2027-01-01", "2033-12-31", "2034-01-01"]],
    ["101021200", ["2027-06-30", "2027-07-01", "2030-05-05"]],
    ["101021100", ["2027-08-01"]],
    ["101031000", ["2027-01-01"]],
    ["101040000", ["2027-01-01"]],
    ["101051200", ["2027-02-02"]],
    ["101051100", ["2027-02-02"]],
    ["101061100", ["2028-12-31", "2029-01-01", "2029-12-31", "2030-01-01"]],
    ["114011100", ["2027-03-03", "2027-09-09"]],
    ["118061000", ["2027-12-31", "2028-06-06", "2029-01-01"]],
  ].flatMap(([nbs, datas]) => datas.map((data) => seletivo(`NBS ${nbs}`, data, { nbs })));
  const informado = comImpostoNominal({ adValorem: numeroCru("1.2345") });
  const quebrada = { baseCalculo: numeroCru("9999999.99") };
  return [
    ...porNbs,
    geral("seletivo NBS sem o grupo 2027-03-03", "2027-03-03", "poa", { nbs: "101011100" }),
    seletivo("NBS com ad valorem informado", "2027-03-03", { nbs: "101011100" }, {}, informado),
    seletivo("NBS com base quebrada", "2027-09-09", { nbs: "101021200" }, quebrada),
  ];
}

function casosDeSeletivoPorNcm() {
  return [
    ["88026000", ["2027-03-03", "2029-03-03"], "UN"],
    ["88021100", ["2027-06-30", "2027-07-01"], "UN"],
    ["89031100", ["2027-03-03"], "UN"],
    ["89032100", ["2027-12-31", "2028-01-01", "2029-01-01"], "UN"],
    ["33030010", ["2027-06-30", "2027-07-01", "2029-01-01"], "UN"],
    ["87032100", ["2027-12-31", "2028-01-01"], "UN"],
    ["22030000", ["2027-03-03"], "LT"],
    ["22019000", ["2027-03-03", "2029-03-03", "2030-03-03"], "GL"],
    ["22011000", ["2028-12-31", "2029-03-03"], "LT"],
    ["24021000", ["2027-06-30", "2027-07-01", "2033-12-31"], "VN"],
    ["24022000", ["2027-12-31", "2028-01-01"], "VN"],
  ].flatMap(([ncm, datas, unidade]) => datas.map((data) => seletivo(`NCM ${ncm}`, data, { ncm }, { unidade })));
}

function casosDeSeletivoComInformado() {
  const bebida = { ncm: "22030000" };
  const perfume = { ncm: "33030010" };
  const emLitros = { unidade: "LT" };
  const fracionada = { unidade: "VN", quantidade: numeroCru("1250.0001") };
  const outraUnidade = { unidade: "UN", quantidade: numeroCru("0.3333") };
  const adRem = comImpostoNominal({ adRem: numeroCru("0.9999") });
  const adValorem = comImpostoNominal({ adValorem: numeroCru("4") });
  const informado = { impostoInformado: numeroCru("12.34") };
  return [
    seletivo("ad rem com quantidade fracionada", "2027-07-01", { ncm: "24021000" }, fracionada),
    seletivo("ad rem com unidade diferente da tabela", "2027-03-03", { ncm: "22019000" }, outraUnidade),
    seletivo("ad rem informado sobre o da tabela", "2027-03-03", bebida, emLitros, adRem),
    seletivo("ad valorem informado mantém o ad rem da tabela", "2027-03-03", bebida, emLitros, adValorem),
    seletivo("com imposto informado", "2027-07-01", perfume, informado),
    geral("seletivo NCM sem o grupo 2027-07-01", "2027-07-01", "poa", perfume),
    geral("seletivo NCM sem o grupo antes da vigência", "2027-06-30", "poa", perfume),
    geral("seletivo NCM antes de 2027", "2026-12-31", "poa", { ncm: "22019000" }),
  ];
}

function casosDeSeletivo() {
  return [...casosDeSeletivoPorNbs(), ...casosDeSeletivoPorNcm(), ...casosDeSeletivoComInformado()];
}

function casosDeExcecaoDeNbs() {
  return [
    ["115012000", "200043", ["2027-06-30", "2027-07-01"]],
    ["123011100", "200029", ["2026-06-30", "2026-07-01"]],
    ["122011100", "200028", ["2026-03-03"]],
    ["122011200", "200028", ["2026-03-03"]],
    ["111032100", "200039", ["2027-12-31", "2028-01-01"]],
    ["111032200", "200039", ["2028-01-01"]],
  ].flatMap(([nbs, cClassTrib, datas]) =>
    datas.map((data) =>
      geral(`exceção de NBS aplicável ${nbs} ${data}`, data, "campinas", { cst: "200", cClassTrib, nbs }),
    ),
  );
}

function casosDeObservacao() {
  const reduzido = { cst: "200", cClassTrib: "200043", nbs: "115012000" };
  const isento = { cst: "410", cClassTrib: "410001" };
  const setorial = (nbs) => ({ cst: "010", cClassTrib: "010002", nbs });
  const porNbs = (nbs) => comSeletivo({ nbs });
  const porNcm = (ncm, grupo) => comSeletivo({ ncm }, grupo);
  return [
    observar("observar padrão próprio", "2026-08-03", "poa", [{}, reduzido]),
    observar("observar padrão negativo", "2026-08-03", "rio", [{}, isento]),
    observar("observar padrão municipal negativo", "2026-08-03", "salvador", [{}]),
    observar("observar padrão em duplicidade", "2026-08-03", "fortaleza", [{}]),
    observar("observar setorial por NBS", "2026-08-03", "sp", [setorial("126011000"), setorial("126012000")]),
    observar("observar exceção de NBS", "2027-08-03", "sp", [reduzido, {}]),
    observar("observar seletivo ad valorem e ad rem", "2028-02-02", "poa", [
      porNbs("101011100"),
      porNcm("24022000", { unidade: "VN" }),
      porNcm("22019000", { unidade: "GL" }),
      porNcm("87032100"),
      {},
    ]),
    observar("observar seletivo com erros", "2028-02-02", "poa", [
      porNbs("101031000"),
      porNbs("101051100"),
      { nbs: "101021200" },
      porNcm("89032100"),
      porNbs("101021100"),
    ]),
  ];
}

function pedagio(nome, dataHora, origem, trechos, baseCalculo = "1000.00") {
  return caso(`pedágio ${nome}`, rota.pedagio, {
    dataHoraEmissao: dataHora.includes("T") ? dataHora : `${dataHora}T12:00:00-03:00`,
    codigoMunicipioOrigem: lugares[origem].municipio,
    ufMunicipioOrigem: lugares[origem].uf,
    ...TRIBUTACAO_INTEGRAL,
    baseCalculo: numeroCru(baseCalculo),
    trechos: trechos.map(([local, extensao], i) => ({
      numero: i + 1,
      ...lugares[local],
      extensao: numeroCru(extensao),
    })),
  });
}

function casosDeRodovia() {
  const rodovia = [
    ["poa", "10.5"],
    ["sp", "20"],
    ["bh", "7.25"],
    ["curitiba", "3.333"],
  ];
  const porData = [
    "2026-03-01",
    "2026-04-15",
    "2026-07-01",
    "2027-01-01",
    "2027-06-30",
    "2027-07-01",
    "2027-09-01",
    "2028-06-06",
    "2029-01-01",
    "2029-07-01",
    "2030-03-03",
    "2032-03-03",
    "2033-12-31",
  ].map((data) => pedagio(`rodovia ${data}`, data, "poa", rodovia, "98765.43"));
  return [
    ...porData,
    pedagio("rodovia na virada de semestre com fuso", "2027-06-30T23:59:59-03:00", "poa", rodovia),
    pedagio("sem referência municipal em 2031", "2031-03-03", "poa", rodovia),
    pedagio("sem referência em 2034", "2034-01-01", "poa", rodovia),
  ];
}

function casosDeRateio() {
  const porLocal = [
    ["rio", "2026-05-05"],
    ["salvador", "2026-05-05"],
    ["fortaleza", "2026-05-05"],
    ["fortaleza", "2026-06-05"],
    ["brasilia", "2026-05-05"],
    ["manaus", "2026-05-05"],
    ["curitiba", "2028-05-05"],
    ["curitiba", "2029-05-05"],
    ["poa", "2028-05-05"],
    ["poa", "2029-05-05"],
    ["poa", "2033-05-05"],
    ["sp", "2029-06-30"],
    ["sp", "2029-07-01"],
    ["bh", "2030-05-05"],
    ["recife", "2030-05-05"],
    ["recife", "2032-05-05"],
  ].map(([local, data]) => pedagio(`${local} ${data}`, data, local, [[local, "1"]]));
  const entes = ["poa", "caxias", "sp", "campinas", "brasilia", "manaus", "recife"].map((local) => [local, "1"]);
  return [...porLocal, pedagio("rateio entre entes próprios e de referência", "2026-08-08", "recife", entes, "0.07")];
}

function casosDePedagio() {
  return [...casosDeRodovia(), ...casosDeRateio()];
}

function simples(nome, data, itens) {
  const padrao = {
    cAtivSN: "06",
    baseCalculo: "1000.00",
    valorImpostoSeletivo: "0.00",
    pCBSSN: "7.6251",
    pIBSSN: "2.75",
  };
  return caso(`simples ${nome}`, rota.simples, {
    id: "caso",
    versao: "2.0.0",
    data,
    tpDoc: "62",
    CRT: "1",
    itens: itens.map((campos, i) => ({ numero: i + 1, ...padrao, ...campos })),
  });
}

function simplesNaoAssistido(nome, data, itens) {
  const par = { pCBSSN: "7.6251", pIBSSN: "2.75" };
  const anexo = { ...par, semRedistribuicaoISS: par };
  const padrao = { cAtivSN: "09", baseCalculo: "1000.00", tribISSQN: "1", tpRetISSQN: "1" };
  return caso(`simples não assistido ${nome}`, rota.simplesNaoAssistido, {
    id: "caso",
    versao: "3.0.0",
    data,
    tpDoc: "91",
    opSimpNac: "3",
    regApIBSCBSSN: "1",
    regApTribSN: "1",
    aliquotasEfetivas: { fatorR: false, impedimentoSublimite: false, anexoIII: anexo, anexoV: anexo },
    itens: itens.map((campos, i) => ({ numero: i + 1, ...padrao, ...campos })),
  });
}

function casosDeSimples() {
  const excecao = { cClassTrib: "200043", nbs: "115012000" };
  const assistidos = ["2027-06-30", "2027-07-01"].map((data) =>
    simples(`exceção de NBS ${data}`, data, [excecao, { cClassTrib: "000001", nbs: "115012000" }]),
  );
  const naoAssistidos = [
    ["2027-06-30", "200043", "115012000"],
    ["2027-07-01", "200043", "115012000"],
    ["2027-07-01", "000001", "115012000"],
    ["2027-12-31", "200039", "111032100"],
    ["2028-01-01", "200039", "111032100"],
    ["2028-01-01", "200039", "111032200"],
    ["2027-03-03", "200028", "122011100"],
    ["2027-03-03", "200028", "122011200"],
  ].map(([data, cClassTrib, nbs]) =>
    simplesNaoAssistido(`exceção de NBS ${nbs} ${cClassTrib} ${data}`, data, [{ cClassTrib, nbs }]),
  );
  return [...assistidos, ...naoAssistidos];
}

export function casosAlterados() {
  return [
    ...casosDeAliquotaPropria(),
    ...casosDeSetorial(),
    ...casosDeSeletivo(),
    ...casosDeExcecaoDeNbs(),
    ...casosDeObservacao(),
    ...casosDePedagio(),
    ...casosDeSimples(),
  ];
}
