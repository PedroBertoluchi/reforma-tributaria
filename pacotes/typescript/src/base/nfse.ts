import { Decimal } from "../nucleo/decimal.js";
import { erroCampo } from "../nucleo/erros.js";
import { moeda, paraFracao, valorFiscal } from "../nucleo/formato.js";
import { numeroExato } from "./saida.js";

export interface Documento {
  tpAjusteBC: string;
  vAjusteAplic: Decimal;
  xTpAjusteBC?: string;
}

export interface Nfse {
  anoFatoGerador: number;
  opSimpNac: 1 | 2 | 3 | 4;
  situacao: "comum" | "salaoParceiro" | "locacao9903";
  vServ?: Decimal;
  vDescIncond?: Decimal;
  vISSQN?: Decimal;
  vPIS?: Decimal;
  vCOFINS?: Decimal;
  regApIBSCBSSN?: 1 | 2 | 3;
  documentos?: (Documento | undefined)[];
  locacao?: { pCopropriedade: Decimal; vTotOper: Decimal; vDescIncondTot: Decimal; somaAjustesLocImoveis: Decimal };
}

const NAO_OPTANTE = 1;
const MEI = 2;
const ME_EPP = 3;
const PENDENTE = 4;
const AMBOS_REGULARES = 3;
const PROFISSIONAL_PARCEIRO = "9";
const OUTROS = "199";
const REPERCUTE_IBS_CBS = new Set(["101", "102", "103", "104", "105", OUTROS]);

const zero = (v: Decimal | undefined): Decimal => v ?? Decimal.ZERO;
const somar = (documentos: Documento[], aceita: (tipo: string) => boolean): Decimal =>
  documentos.filter((d) => aceita(d.tpAjusteBC)).reduce((total, d) => total.mais(d.vAjusteAplic), Decimal.ZERO);

export function calcularNfse(e: Nfse) {
  const avisos: string[] = [];
  const erros: { codigo: string; mensagem: string }[] = [];
  const erro = (codigo: string, mensagem: string): void => void erros.push({ codigo, mensagem });
  const documentos = e.documentos ?? [];
  const emLocacao = e.situacao === "locacao9903";
  const optante = e.opSimpNac === ME_EPP || e.opSimpNac === PENDENTE;
  if (emLocacao && !e.locacao) throw erroCampo("Campo locacao obrigatório quando situacao é locacao9903");
  if (optante && e.regApIBSCBSSN === undefined) erro("EXXX-REGAP", "Campo regApIBSCBSSN obrigatório para optante do Simples Nacional");
  if (e.opSimpNac === NAO_OPTANTE && e.regApIBSCBSSN !== undefined) erro("EXXX-REGAP", "Campo regApIBSCBSSN proibido para não optante do Simples Nacional");
  if ((e.opSimpNac === MEI || e.opSimpNac === ME_EPP) && emLocacao) erro("EXXX-LOC-SN", "Locação de imóveis incompatível com optante do Simples Nacional");

  const validos: Documento[] = [];
  for (const d of documentos) {
    if (!d) throw new TypeError('Cannot invoke "br.gov.serpro.rtc.api.model.input.basecalculo.DocumentoAjusteNfseInput.getTpAjusteBC()" because "doc" is null');
    if (!REPERCUTE_IBS_CBS.has(d.tpAjusteBC) && d.tpAjusteBC !== PROFISSIONAL_PARCEIRO) avisos.push(`Tipo de ajuste '${d.tpAjusteBC}' desconhecido: documento ignorado`);
    else if (d.tpAjusteBC === OUTROS && !d.xTpAjusteBC?.trim()) erro("LEIAUTE-XTP", `Campo xTpAjusteBC obrigatório para tipo de ajuste ${OUTROS}`);
    else validos.push(d);
  }

  if (e.opSimpNac === MEI) {
    avisos.push("E1302: Operação MEI: bases de cálculo não aplicáveis");
    if (documentos.length) erro("E0436", "Documentos de ajuste não são permitidos para MEI");
    return { avisos, baseRG: null, baseSN: null, erros };
  }

  const ajustes = emLocacao ? Decimal.ZERO : somar(validos, (t) => REPERCUTE_IBS_CBS.has(t));
  const vServ = zero(e.vServ);
  if (ajustes.sinal() > 0 && ajustes.comparar(vServ) >= 0) erro("E1534", `Soma dos ajustes (${moeda(ajustes)}) excede ou iguala o valor do serviço (${moeda(vServ)})`);
  if (emLocacao && documentos.length) avisos.push("Documentos de ajuste ignorados em contexto de locação de imóveis");
  if (!emLocacao && e.locacao) avisos.push("Grupo locacao ignorado fora de contexto de locação de imóveis");

  const fator = emLocacao ? paraFracao(e.locacao!.pCopropriedade) : Decimal.UM;
  const liquido = emLocacao ? fator.vezes(e.locacao!.vTotOper).menos(fator.vezes(e.locacao!.vDescIncondTot)) : vServ.menos(zero(e.vDescIncond));
  let baseRG = liquido.menos(emLocacao ? fator.vezes(e.locacao!.somaAjustesLocImoveis) : ajustes);
  if (!emLocacao && e.anoFatoGerador < 2033) baseRG = baseRG.menos(zero(e.vISSQN));
  if (e.anoFatoGerador < 2027) baseRG = baseRG.menos(zero(e.vPIS)).menos(zero(e.vCOFINS));

  let baseSN: Decimal | null = null;
  if (optante && e.regApIBSCBSSN !== undefined) {
    baseSN = liquido.menos(ajustes);
    if (e.situacao === "salaoParceiro" && e.regApIBSCBSSN !== AMBOS_REGULARES) baseSN = baseSN.menos(somar(validos, (t) => t === PROFISSIONAL_PARCEIRO));
  }
  if (e.opSimpNac === PENDENTE) avisos.push("Optante pendente: cálculo realizado com ressalva");

  const rg = valorFiscal(baseRG);
  const sn = baseSN && valorFiscal(baseSN);
  if (rg.sinal() < 0) erro("BASE-NEGATIVA", `Base de cálculo RG negativa: ${moeda(rg)}`);
  if (sn && sn.sinal() < 0) erro("BASE-NEGATIVA", `Base de cálculo SN negativa: ${moeda(sn)}`);
  return { avisos, baseRG: numeroExato(rg), baseSN: sn && numeroExato(sn), erros };
}
