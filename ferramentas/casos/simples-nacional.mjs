import { vigente } from "../tabelas.mjs";
import { casoDaPasta, repetir } from "./caso.mjs";
import { TRIBUTACAO_INTEGRAL } from "./consultas.mjs";
import { rota } from "./contexto.mjs";
import { decimal } from "./numeros.mjs";
import { aliquota, dataQualquer } from "./sorteio.mjs";

const CASOS_POR_MODALIDADE = 200;
const PESO_DA_NFSE = 6;

const caso = casoDaPasta("simples-nacional");

const dataDoRegimeNovo = (sorteio) => dataQualquer(sorteio).replace("2026", "2027");

const sortearValor = (sorteio) => decimal(sorteio.inteiro(0, sorteio.um([1000, 100000, 100000000])), 2);

function sortearPercentual(sorteio) {
  return sorteio.um([
    aliquota(sorteio, 8).texto,
    aliquota(sorteio, 1).texto,
    "0",
    decimal(sorteio.inteiro(1, 999999999), 8),
    "1.25",
    "2.75",
  ]);
}

const sortearPar = (sorteio) => ({ pCBSSN: sortearPercentual(sorteio), pIBSSN: sortearPercentual(sorteio) });

function sortearRegimeDaNfe(sorteio) {
  const CRT = sorteio.um(["1", "1", "1", "2", "3", "3", "1", "2", "4"]);
  const usual = CRT === "3" ? "2" : undefined;
  return { CRT, tpRegimeIBSCBS: sorteio.talvez(0.06) ? sorteio.um(["1", "2", undefined]) : usual };
}

function sortearRegimeDaNfse(sorteio) {
  const opSimpNac = sorteio.um(["3", "3", "3", "3", "4", "4", "2", "1"]);
  const optante = opSimpNac === "3" || opSimpNac === "4";
  const informa = optante !== sorteio.talvez(0.04);
  return {
    opSimpNac,
    regApIBSCBSSN: informa ? sorteio.um(["1", "1", "2", "3"]) : undefined,
    regApTribSN: informa ? sorteio.um(["1", "2", "3"]) : undefined,
  };
}

function sortearAliquotasEfetivas(sorteio) {
  const comRedistribuicao = () => ({
    ...sortearPar(sorteio),
    semRedistribuicaoISS: sorteio.talvez(0.8) ? sortearPar(sorteio) : undefined,
  });
  return {
    fatorR: sorteio.um([true, false, undefined]),
    impedimentoSublimite: sorteio.um([false, false, true]),
    anexoI: sortearPar(sorteio),
    anexoII: sortearPar(sorteio),
    anexoIII: comRedistribuicao(),
    anexoIV: comRedistribuicao(),
    anexoV: sorteio.talvez(0.9) ? sortearPar(sorteio) : undefined,
  };
}

function quantidadeDeItens(sorteio, documento) {
  const usual = Math.min(sorteio.um([1, 1, 2, 3]), documento.maximoItens ?? 3);
  return usual + (sorteio.talvez(0.03) ? 1 : 0);
}

function atividadesAdmitidas({ tiposDfeAtividades, atividades }, idDfe) {
  return tiposDfeAtividades
    .filter((ligacao) => ligacao.tpdfId === idDfe)
    .map((ligacao) => atividades.find((atividade) => atividade.id === ligacao.atsnId).cativsn);
}

function sortearClassificacao({ contexto, sorteio }, data, idDfe) {
  const ligadas = new Set(
    contexto.tabelas.tiposDfeClassificacoes
      .filter((ligacao) => ligacao.tipoDfe === idDfe)
      .filter(vigente(data))
      .map((ligacao) => ligacao.classificacao),
  );
  const codigos = contexto
    .classificacoesEm(data)
    .filter((classificacao) => ligadas.has(classificacao.id))
    .map((classificacao) => classificacao.codigo);
  if (sorteio.talvez(0.6)) return TRIBUTACAO_INTEGRAL.cClassTrib;
  return sorteio.um([...codigos, ...codigos, "410999", "999999"]);
}

function sortearAtividade({ sorteio, tabelasSimples }, idDfe) {
  const admitidas = atividadesAdmitidas(tabelasSimples, idDfe);
  if (sorteio.talvez(0.9) && admitidas.length) return sorteio.um(admitidas);
  return sorteio.um([...tabelasSimples.atividades.map((atividade) => atividade.cativsn), "77"]);
}

function sortearItem(cenario, { data, idDfe, numero }, complemento) {
  const { contexto, sorteio } = cenario;
  const nomenclatura = sorteio.um([undefined, undefined, "ncm", "nbs"]);
  return {
    numero,
    cAtivSN: sortearAtividade(cenario, idDfe),
    cClassTrib: sortearClassificacao(cenario, data, idDfe),
    baseCalculo: sorteio.talvez(0.05) ? sorteio.um(["-1.00", "1.001", "abc", ""]) : sortearValor(sorteio),
    ncm: nomenclatura === "ncm" ? sorteio.um(contexto.ncmsEm(data)).codigo : undefined,
    nbs: nomenclatura === "nbs" ? sorteio.um(contexto.nbssEm(data)).codigo : undefined,
    ...complemento,
  };
}

function sortearItens(cenario, { data, documento }, sortearComplemento) {
  const idDfe = documento.tpdfId;
  return repetir(quantidadeDeItens(cenario.sorteio, documento), (k) =>
    sortearItem(cenario, { data, idDfe, numero: k + 1 }, sortearComplemento()),
  );
}

function complementoAssistido(sorteio) {
  return {
    valorImpostoSeletivo: sorteio.talvez(0.97)
      ? sorteio.um(["0.00", "0.00", "0.00", sortearValor(sorteio)])
      : undefined,
    pCBSSN: sorteio.talvez(0.97) ? sortearPercentual(sorteio) : undefined,
    pIBSSN: sorteio.talvez(0.97) ? sortearPercentual(sorteio) : undefined,
  };
}

function complementoDeNfse(sorteio) {
  return {
    tribISSQN: sorteio.um(["1", "1", "2", "3", "4", undefined]),
    tpRetISSQN: sorteio.um(["1", "1", "2", "3", undefined]),
    tpBM: sorteio.um([undefined, undefined, undefined, "1", "2", "3"]),
  };
}

function complementoDeNfe(sorteio) {
  return {
    valorImpostoSeletivo: sorteio.talvez(0.97) ? sorteio.um(["0.00", "0.00", sortearValor(sorteio)]) : undefined,
  };
}

function casoAssistido(cenario, i) {
  const { sorteio, tabelasSimples, tipoDoDocumento } = cenario;
  const data = dataDoRegimeNovo(sorteio);
  const documento = sorteio.um(tabelasSimples.tiposDfeCalculo.filter((tipo) => tipo.vocabularioRegime === "CRT"));
  return caso(`assistido ${i}`, rota.simples, {
    id: "caso",
    versao: "2.0.0",
    data: sorteio.talvez(0.04) ? "2026-12-31" : data,
    tpDoc: sorteio.talvez(0.04) ? sorteio.um(["99", "57", undefined]) : tipoDoDocumento(documento),
    ...sortearRegimeDaNfe(sorteio),
    tpEnteGov: sorteio.talvez(0.15) ? sorteio.um(["1", "2", "3", "4", "9"]) : undefined,
    itens: sortearItens(cenario, { data, documento }, () => complementoAssistido(sorteio)),
  });
}

function casoNaoAssistido(cenario, i) {
  const { sorteio, tabelasSimples, tipoDoDocumento } = cenario;
  const data = dataDoRegimeNovo(sorteio);
  const calculados = tabelasSimples.tiposDfeCalculo;
  const deServico = calculados.filter((tipo) => tipo.vocabularioRegime === "NFSE");
  const documento = sorteio.um([...calculados, ...deServico.flatMap((tipo) => Array(PESO_DA_NFSE).fill(tipo))]);
  const nfse = documento.vocabularioRegime === "NFSE";
  const complemento = nfse ? complementoDeNfse : complementoDeNfe;
  const itens = sortearItens(cenario, { data, documento }, () => complemento(sorteio));
  return caso(`nao assistido ${i}`, rota.simplesNaoAssistido, {
    id: "caso",
    versao: "3.0.0",
    data,
    tpDoc: tipoDoDocumento(documento),
    ...(nfse ? sortearRegimeDaNfse(sorteio) : sortearRegimeDaNfe(sorteio)),
    tpEnteGov: sorteio.talvez(0.12) ? sorteio.um(["1", "2", "3", "4"]) : undefined,
    aliquotasEfetivas: sorteio.talvez(0.93) ? sortearAliquotasEfetivas(sorteio) : undefined,
    itens,
  });
}

export function casosSimplesNacional(contexto, tabelasSimples) {
  const tipos = new Map(contexto.tabelas.tiposDfe.map((documento) => [documento.id, documento.tipo]));
  const cenario = {
    contexto,
    tabelasSimples,
    sorteio: contexto.novoSorteio("simples"),
    tipoDoDocumento: (documento) => String(tipos.get(documento.tpdfId)),
  };
  return [
    ...repetir(CASOS_POR_MODALIDADE, (i) => casoAssistido(cenario, i)),
    ...repetir(CASOS_POR_MODALIDADE, (i) => casoNaoAssistido(cenario, i)),
  ];
}
