import { Decimal } from "../nucleo/decimal.js";
import { referenciaNula } from "../nucleo/erros.js";
import { moedaBr, percentualBr, publicar } from "../nucleo/formato.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import type { CabecalhoDaOperacao, Roc, TributacaoDoItem } from "../tipos.js";
import { redutorCompraGov } from "./aliquotas-do-tributo.js";
import { classificar, type Classificado, type ItemCompleto } from "./classificar.js";
import { lerDocumentoFiscal, type DocumentoFiscal } from "./documento-fiscal.js";
import type { Item, Operacao } from "./formas.js";
import { validarLocal } from "./local.js";
import { memoria } from "./memoria.js";
import { montarIbsCbs, type PorTributo } from "./montagem.js";
import { calcularSeletivo } from "./seletivo.js";
import { TRIBUTO } from "./situacoes.js";
import { totalizar } from "./totais.js";
import { calcularTributo, type ContextoDoCalculo, type TributoCalculado } from "./tributo.js";

export interface Objeto {
  nObj: number;
  tribCalc: TributacaoDoItem<Decimal>;
  calculoSimulado: boolean;
}

export interface ContextoDaOperacao {
  data: string;
  documento: DocumentoFiscal | undefined;
  codigoUf: number;
}

interface ItemTributado {
  item: ItemCompleto;
  classificado: Classificado;
  tributos: PorTributo<TributoCalculado | undefined>;
}

function memoriaDoTributo(
  tabelas: TabelasDoMotor,
  { item, classificado }: ItemTributado,
  tributo: TributoCalculado | undefined,
  data: string,
): string {
  return memoria(tabelas, classificado.declarado, data, (norma) => ({
    norma,
    base_calculo: moedaBr(tributo ? tributo.base : item.baseCalculo),
    aliquota_ad_valorem: percentualBr(tributo?.aliquota),
    aliquota_ad_rem: percentualBr(tributo?.monofasia.padrao?.aliquota),
    quantidade: item.quantidade.toString(),
    unidade: item.unidade,
    percentual_reducao: percentualBr(tributo?.reducao?.pRedAliq),
    percentual_diferimento: percentualBr(tributo?.diferimento?.pDif),
    valor_diferimento: moedaBr(tributo?.diferimento?.vDif),
    aliquota_desoneracao: percentualBr(null),
    montante_desoneracao: moedaBr(null),
  }));
}

function contextoDoCalculo(
  tabelas: TabelasDoMotor,
  { municipio, gCompraGov }: Operacao,
  { data, codigoUf }: ContextoDaOperacao,
): ContextoDoCalculo {
  const redutor = gCompraGov ? redutorCompraGov(tabelas, data) : Decimal.ZERO;
  return { data, codigoUf, municipio, tpEnteGov: gCompraGov?.tpEnteGov, redutorCompraGov: redutor };
}

export function calcularObjeto(
  tabelas: TabelasDoMotor,
  operacao: Operacao,
  informado: Item,
  daOperacao: ContextoDaOperacao,
): Objeto {
  const { data, documento } = daOperacao;
  const { classificado, item } = classificar(tabelas, { operacao, item: informado, data, documento });
  const contexto = contextoDoCalculo(tabelas, operacao, daOperacao);
  const seletivo = classificado.seletivo && calcularSeletivo(tabelas, item, classificado.seletivo, data);
  const impostoSeletivo = seletivo?.vIS ?? Decimal.ZERO;
  const calcular = (tributo: number) =>
    calcularTributo(tabelas, { tributo, item, classificado, contexto, impostoSeletivo });
  const tributos = {
    cbs: calcular(TRIBUTO.CBS),
    ibsUf: calcular(TRIBUTO.IBSUF),
    ibsMun: calcular(TRIBUTO.IBSMUN),
  };
  const tributado = { item, classificado, tributos };
  const memoriaCalculo = {
    cbs: memoriaDoTributo(tabelas, tributado, tributos.cbs, data),
    ibsUF: memoriaDoTributo(tabelas, tributado, tributos.ibsUf, data),
    ibsMun: memoriaDoTributo(tabelas, tributado, tributos.ibsMun, data),
  };
  const IBSCBS = montarIbsCbs(tabelas, { item, tributos, contexto, memoriaCalculo });
  const calculoSimulado = item.aliquotasNominais !== undefined;
  return { nObj: item.numero, tribCalc: { IS: seletivo, IBSCBS }, calculoSimulado };
}

function dataAplicavel(tabelas: TabelasDoMotor, { dhFatoGerador, dataHoraEmissao }: Operacao): string {
  const dataHora = dhFatoGerador ?? dataHoraEmissao;
  if (dataHora === undefined) throw tabelas.erroCom("DataFatoGeradorNaoInformada", "padrao");
  return dataHora.slice(0, 10);
}

export function prepararOperacao(tabelas: TabelasDoMotor, operacao: Operacao): ContextoDaOperacao {
  const codigoUf = validarLocal(tabelas, operacao.uf, operacao.municipio);
  const data = dataAplicavel(tabelas, operacao);
  const documento = lerDocumentoFiscal(tabelas, operacao.tpDoc, data);
  return { data, documento, codigoUf };
}

export function cabecalho(
  tabelas: TabelasDoMotor,
  { gCompraGov }: Operacao,
  data: string,
): CabecalhoDaOperacao<Decimal> | undefined {
  if (!gCompraGov) return undefined;
  const { tpEnteGov, tpOperGov } = gCompraGov;
  return { gCompraGov: { tpEnteGov, pRedutor: redutorCompraGov(tabelas, data), tpOperGov } };
}

export function montarRoc(objetos: Objeto[], oper: CabecalhoDaOperacao<Decimal> | undefined): Roc {
  objetos.sort((primeiro, segundo) => primeiro.nObj - segundo.nObj);
  return publicar<Roc>({ oper, objetos, total: { tribCalc: totalizar(objetos) } });
}

export function calcularOperacao(tabelas: TabelasDoMotor, operacao: Operacao): Roc {
  const contexto = prepararOperacao(tabelas, operacao);
  const objetos = operacao.itens.map((item) => {
    if (!item) throw referenciaNula();
    return calcularObjeto(tabelas, operacao, item, contexto);
  });
  return montarRoc(objetos, cabecalho(tabelas, operacao, contexto.data));
}
