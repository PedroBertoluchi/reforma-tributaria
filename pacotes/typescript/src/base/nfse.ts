import { ANO_DA_CBS_PLENA, ANO_DO_FIM_DO_ICMS } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import { soEspacos } from "../nucleo/entrada.js";
import { erroCampo } from "../nucleo/erros.js";
import { moeda, paraFracao, valorFiscal } from "../nucleo/formato.js";
import type { EntradaBaseNfse, NumeroExato, SaidaBaseNfse } from "../tipos.js";
import { numeroExato } from "./saida.js";

type Documento = NonNullable<EntradaBaseNfse<Decimal>["documentos"]>[number];

export type Nfse = Omit<EntradaBaseNfse<Decimal>, "documentos"> & { documentos?: (Documento | undefined)[] };

type ErroDaBase = SaidaBaseNfse["erros"][number];

interface Ocorrencias {
  avisos: string[];
  erros: ErroDaBase[];
}

interface Receita {
  liquida: Decimal;
  deducoes: Decimal;
}

const NAO_OPTANTE = 1;
const MEI = 2;
const ME_EPP = 3;
const PENDENTE = 4;
const AMBOS_REGULARES = 3;
const PROFISSIONAL_PARCEIRO = "9";
const OUTROS = "199";
const REPERCUTE_IBS_CBS = new Set(["101", "102", "103", "104", "105", OUTROS]);
const DOCUMENTO_NULO =
  'Cannot invoke "br.gov.serpro.rtc.api.model.input.basecalculo.DocumentoAjusteNfseInput.getTpAjusteBC()" ' +
  'because "doc" is null';

const zero = (v: Decimal | undefined): Decimal => v ?? Decimal.ZERO;
const ehLocacao = (entrada: Nfse): boolean => entrada.situacao === "locacao9903";
const ehOptante = (entrada: Nfse): boolean => entrada.opSimpNac === ME_EPP || entrada.opSimpNac === PENDENTE;

function somarAjustes(documentos: Documento[], aceita: (tipo: string) => boolean): Decimal {
  const aceitos = documentos.filter((documento) => aceita(documento.tpAjusteBC));
  return Decimal.somar(aceitos.map((documento) => documento.vAjusteAplic));
}

function validarRegime(entrada: Nfse, erros: ErroDaBase[]): void {
  const { opSimpNac, regApIBSCBSSN } = entrada;
  const erro = (codigo: string, mensagem: string): void => void erros.push({ codigo, mensagem });
  if (ehLocacao(entrada) && !entrada.locacao) {
    throw erroCampo("Campo locacao obrigatório quando situacao é locacao9903");
  }
  if (ehOptante(entrada) && regApIBSCBSSN === undefined) {
    erro("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional");
  }
  if (opSimpNac === NAO_OPTANTE && regApIBSCBSSN !== undefined) {
    erro("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional");
  }
  if ((opSimpNac === MEI || opSimpNac === ME_EPP) && ehLocacao(entrada)) {
    erro("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional");
  }
}

function filtrarDocumentos(documentos: (Documento | undefined)[], { avisos, erros }: Ocorrencias): Documento[] {
  const validos: Documento[] = [];
  for (const documento of documentos) {
    if (!documento) throw new TypeError(DOCUMENTO_NULO);
    const tipo = documento.tpAjusteBC;
    if (!REPERCUTE_IBS_CBS.has(tipo) && tipo !== PROFISSIONAL_PARCEIRO) {
      avisos.push(`Tipo de ajuste '${tipo}' desconhecido: documento ignorado`);
    } else if (tipo === OUTROS && soEspacos(documento.xTpAjusteBC ?? "")) {
      const mensagem = `Campo xTpAjusteBC obrigatório para tipo de ajuste ${OUTROS}`;
      erros.push({ codigo: "LEIAUTE-XTP", mensagem });
    } else validos.push(documento);
  }
  return validos;
}

function semBaseParaMei(temDocumentos: boolean, { avisos, erros }: Ocorrencias): SaidaBaseNfse {
  avisos.push("E1302: Operação MEI: bases de cálculo não aplicáveis");
  if (temDocumentos) erros.push({ codigo: "E0436", mensagem: "Documentos de ajuste não são permitidos para MEI" });
  return { avisos, baseRG: null, baseSN: null, erros };
}

function conferirAjustes(entrada: Nfse, ajustes: Decimal, { avisos, erros }: Ocorrencias): void {
  const vServ = zero(entrada.vServ);
  if (ajustes.sinal() > 0 && ajustes.comparar(vServ) >= 0) {
    const mensagem = `Soma dos ajustes (${moeda(ajustes)}) excede ou iguala o valor do serviço (${moeda(vServ)})`;
    erros.push({ codigo: "E1534", mensagem });
  }
  if (ehLocacao(entrada) && entrada.documentos?.length) {
    avisos.push("Documentos de ajuste ignorados em contexto de locação de imóveis");
  }
  if (!ehLocacao(entrada) && entrada.locacao) {
    avisos.push("Grupo locacao ignorado fora de contexto de locação de imóveis");
  }
}

function receitaDaOperacao(entrada: Nfse, ajustes: Decimal): Receita {
  if (!ehLocacao(entrada)) {
    return { liquida: zero(entrada.vServ).menos(zero(entrada.vDescIncond)), deducoes: ajustes };
  }
  const { pCopropriedade, vTotOper, vDescIncondTot, somaAjustesLocImoveis } = entrada.locacao!;
  const fracao = paraFracao(pCopropriedade);
  return {
    liquida: fracao.vezes(vTotOper).menos(fracao.vezes(vDescIncondTot)),
    deducoes: fracao.vezes(somaAjustesLocImoveis),
  };
}

function baseDoRegimeGeral(entrada: Nfse, { liquida, deducoes }: Receita): Decimal {
  const ano = entrada.anoFatoGerador;
  let base = liquida.menos(deducoes);
  if (!ehLocacao(entrada) && ano < ANO_DO_FIM_DO_ICMS) base = base.menos(zero(entrada.vISSQN));
  if (ano < ANO_DA_CBS_PLENA) base = base.menos(zero(entrada.vPIS)).menos(zero(entrada.vCOFINS));
  return base;
}

function baseDoSimples(entrada: Nfse, liquida: Decimal, ajustes: Decimal, validos: Documento[]): Decimal | null {
  const { situacao, regApIBSCBSSN } = entrada;
  if (!ehOptante(entrada) || regApIBSCBSSN === undefined) return null;
  const base = liquida.menos(ajustes);
  if (situacao !== "salaoParceiro" || regApIBSCBSSN === AMBOS_REGULARES) return base;
  return base.menos(somarAjustes(validos, (tipo) => tipo === PROFISSIONAL_PARCEIRO));
}

function publicarBase(regime: "RG" | "SN", base: Decimal | null, erros: ErroDaBase[]): NumeroExato | null {
  if (!base) return null;
  const arredondada = valorFiscal(base);
  if (arredondada.sinal() < 0) {
    const mensagem = `Base de cálculo ${regime} negativa: ${moeda(arredondada)}`;
    erros.push({ codigo: "BASE-NEGATIVA", mensagem });
  }
  return numeroExato(arredondada);
}

export function calcularNfse(entrada: Nfse): SaidaBaseNfse {
  const ocorrencias: Ocorrencias = { avisos: [], erros: [] };
  const { avisos, erros } = ocorrencias;
  validarRegime(entrada, erros);
  const documentos = entrada.documentos ?? [];
  const validos = filtrarDocumentos(documentos, ocorrencias);
  if (entrada.opSimpNac === MEI) return semBaseParaMei(documentos.length > 0, ocorrencias);

  const repercute = (tipo: string): boolean => REPERCUTE_IBS_CBS.has(tipo);
  const ajustes = ehLocacao(entrada) ? Decimal.ZERO : somarAjustes(validos, repercute);
  conferirAjustes(entrada, ajustes, ocorrencias);
  const receita = receitaDaOperacao(entrada, ajustes);
  const regimeGeral = baseDoRegimeGeral(entrada, receita);
  const simples = baseDoSimples(entrada, receita.liquida, ajustes, validos);
  if (entrada.opSimpNac === PENDENTE) avisos.push("Optante pendente: cálculo realizado com ressalva");

  const baseRG = publicarBase("RG", regimeGeral, erros);
  const baseSN = publicarBase("SN", simples, erros);
  return { avisos, baseRG, baseSN, erros };
}
