import { anoDe, ANO_DA_CBS_PLENA } from "../nucleo/calendario.js";
import { Decimal } from "../nucleo/decimal.js";
import type { LinhaClassificacao, LinhaTratamento } from "../nucleo/linhas.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import { completarBaseDeCalculo } from "./base-do-item.js";
import { validarVinculoDoDocumento, type DocumentoFiscal } from "./documento-fiscal.js";
import type { Item, Operacao } from "./formas.js";
import { branco, validarAplicavel, validarNomenclatura } from "./nomenclatura-do-item.js";
import { enquadrarSeletivo, type EnquadramentoDoSeletivo } from "./seletivo-do-item.js";
import {
  buscarClassificacao,
  cstDe,
  NOME_DO_TRIBUTO,
  situacao,
  TRIBUTO,
  tratamentoDe,
  validarCst,
} from "./situacoes.js";

const NCM_ZERO = new Set(["00", "00000000"]);

export interface Enquadramento {
  classificacao: LinhaClassificacao;
  tratamento: LinhaTratamento;
}

export interface Classificado {
  calculo: Enquadramento;
  declarado: Enquadramento;
  usaTributacaoRegular: boolean;
  seletivo: EnquadramentoDoSeletivo | undefined;
}

export type ItemCompleto = Item & { quantidade: Decimal; unidade: string };

export interface PedidoDeClassificacao {
  operacao: Operacao;
  item: Item;
  data: string;
  documento: DocumentoFiscal | undefined;
}

interface PedidoDeEnquadramento {
  item: ItemCompleto;
  data: string;
  documento: DocumentoFiscal | undefined;
}

function completarItem(item: Item, documento: DocumentoFiscal | undefined): ItemCompleto {
  const completo = { ...item, quantidade: item.quantidade ?? Decimal.UM, unidade: item.unidade ?? "UN" };
  if (documento?.permiteNcmZero && NCM_ZERO.has(completo.ncm ?? "")) delete completo.ncm;
  return completo;
}

function validarCodigos(tabelas: TabelasDoMotor, { ncm, nbs }: ItemCompleto, data: string): void {
  if (!branco(ncm) && !branco(nbs)) throw tabelas.erro("NcmNbsSimultaneas");
  if (!branco(ncm) && !tabelas.um("ncm", "codigo", ncm, data)) throw tabelas.erro("NcmNaoEncontrada", ncm, data);
  if (!branco(nbs) && !tabelas.um("nbs", "codigo", nbs, data)) throw tabelas.erro("NbsNaoEncontrada", nbs, data);
}

function validarAliquotasNominais(tabelas: TabelasDoMotor, item: ItemCompleto, data: string): void {
  const nominais = item.aliquotasNominais;
  if (anoDe(data) < ANO_DA_CBS_PLENA) {
    const { cbs, ibsEstadual, ibsMunicipal, impostoSeletivo } = nominais ?? {};
    const informadas = [cbs, ibsEstadual, ibsMunicipal, impostoSeletivo?.adValorem, impostoSeletivo?.adRem];
    if (informadas.some((aliquota) => aliquota !== undefined)) {
      throw tabelas.erro("AliquotasNominaisInformadasIndevidamente");
    }
    return;
  }
  if (situacao(tabelas, item.cst, TRIBUTO.CBS, data)?.gIBSCBS !== true) return;
  if (!nominais?.cbs || !nominais.ibsEstadual || !nominais.ibsMunicipal) {
    throw tabelas.erro("AliquotasNominaisNaoInformadas");
  }
}

function classificacaoDeclarada(
  tabelas: TabelasDoMotor,
  { item, documento, data }: PedidoDeEnquadramento,
  { cClassTrib, cst }: { cClassTrib: string; cst: string },
): LinhaClassificacao {
  const classificacao = buscarClassificacao(tabelas, cClassTrib, TRIBUTO.CBS, data);
  const temCodigo = !branco(item.ncm) || !branco(item.nbs);
  if (temCodigo && cstDe(tabelas, classificacao) !== cst) {
    throw tabelas.erro(
      "ClassificacaoTributariaNaoVinculadaSituacaoTributaria",
      classificacao.codigo,
      cst,
      NOME_DO_TRIBUTO.cibs,
    );
  }
  validarVinculoDoDocumento(tabelas, documento, classificacao, data);
  return classificacao;
}

function enquadrar(tabelas: TabelasDoMotor, pedido: PedidoDeEnquadramento): Omit<Classificado, "seletivo"> {
  const { item, documento, data } = pedido;
  const enquadramentoDe = (classificacao: LinhaClassificacao): Enquadramento => ({
    classificacao,
    tratamento: tratamentoDe(tabelas, classificacao.id, data),
  });
  const declarado = enquadramentoDe(classificacaoDeclarada(tabelas, pedido, item));
  const regular = item.tributacaoRegular;
  if (!declarado.tratamento.exigeTributacaoRegular) {
    if (regular && documento) {
      const classificacao = buscarClassificacao(tabelas, regular.cClassTrib, TRIBUTO.CBS, data);
      validarVinculoDoDocumento(tabelas, documento, classificacao, data);
    }
    return { calculo: declarado, declarado, usaTributacaoRegular: false };
  }
  if (!regular) throw tabelas.erro("TributacaoRegularNaoInformada", item.cClassTrib, item.cst);
  const calculo = enquadramentoDe(classificacaoDeclarada(tabelas, pedido, regular));
  if (calculo.tratamento.incompativelComSuspensao) {
    throw tabelas.erro("IncompatibilidadeSuspensao", regular.cClassTrib, regular.cst);
  }
  return { calculo, declarado, usaTributacaoRegular: true };
}

function validarCodigosDaClassificacao(
  tabelas: TabelasDoMotor,
  classificacao: LinhaClassificacao,
  { item, documento, data }: PedidoDeEnquadramento,
): void {
  if (documento) return validarNomenclatura(tabelas, documento, classificacao, item, data);
  if (branco(item.nbs)) validarAplicavel(tabelas, "ncm", item.ncm, classificacao, data);
  if (branco(item.ncm)) validarAplicavel(tabelas, "nbs", item.nbs, classificacao, data);
}

export function classificar(
  tabelas: TabelasDoMotor,
  { operacao, item: informado, data, documento }: PedidoDeClassificacao,
): { classificado: Classificado; item: ItemCompleto } {
  const completo = completarItem(informado, documento);
  const item = completarBaseDeCalculo(tabelas, { item: completo, tpDoc: operacao.tpDoc, data });
  validarCodigos(tabelas, item, data);
  validarCst(tabelas, item.cst, TRIBUTO.CBS, data);
  validarAliquotasNominais(tabelas, item, data);
  const pedido = { item, documento, data };
  const enquadramento = enquadrar(tabelas, pedido);
  validarCodigosDaClassificacao(tabelas, enquadramento.calculo.classificacao, pedido);
  const seletivo = enquadrarSeletivo(tabelas, pedido);
  return { classificado: { ...enquadramento, seletivo }, item };
}
