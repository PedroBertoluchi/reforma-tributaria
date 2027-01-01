import { anoDe, ANO_DAS_ALIQUOTAS_NOMINAIS } from "../nucleo/calendario.js";
import type { Decimal } from "../nucleo/decimal.js";
import { soEspacos } from "../nucleo/entrada.js";
import { erroGenerico } from "../nucleo/erros.js";
import type { LinhaClassificacao } from "../nucleo/linhas.js";
import { ehNotaDeMercadoria } from "../nucleo/siglas.js";
import type { TabelasDoMotor } from "../nucleo/tabelas.js";
import { adValoremServico, incideAdValoremServico } from "./ad-valorem-servico.js";
import { adRemProduto, adValoremProduto, incideAdValorem } from "./aliquotas-do-produto.js";
import type { Enquadramento, ItemCompleto } from "./classificar.js";
import type { DocumentoFiscal } from "./documento-fiscal.js";
import { branco, codigoCompleto } from "./nomenclatura-do-item.js";
import { buscarClassificacao, cstDe, NOME_DO_TRIBUTO, TRIBUTO, tratamentoDe, validarCst } from "./situacoes.js";

export interface AliquotasDoSeletivo {
  adValorem: Decimal | undefined;
  adRem: Decimal | undefined;
  unidade: string | undefined;
}

export type EnquadramentoDoSeletivo = Enquadramento & { aliquotas: AliquotasDoSeletivo };

export interface PedidoDoSeletivo {
  item: ItemCompleto;
  documento: DocumentoFiscal | undefined;
  data: string;
}

type SeletivoDeclarado = NonNullable<ItemCompleto["impostoSeletivo"]>;

function classificacaoDoSeletivo(
  tabelas: TabelasDoMotor,
  declarado: SeletivoDeclarado,
  data: string,
): LinhaClassificacao {
  validarCst(tabelas, declarado.cst, TRIBUTO.IS, data);
  const classificacao = buscarClassificacao(tabelas, declarado.cClassTrib, TRIBUTO.IS, data);
  if (cstDe(tabelas, classificacao) !== declarado.cst) {
    throw tabelas.erro(
      "ClassificacaoTributariaNaoVinculadaSituacaoTributaria",
      classificacao.codigo,
      declarado.cst,
      NOME_DO_TRIBUTO.seletivo,
    );
  }
  return classificacao;
}

function aliquotasDoSeletivo(
  tabelas: TabelasDoMotor,
  item: ItemCompleto,
  data: string,
): AliquotasDoSeletivo | undefined {
  const declarado = item.impostoSeletivo;
  const informadas = declarado ? item.aliquotasNominais?.impostoSeletivo : undefined;
  if (informadas?.adRem && soEspacos(declarado!.unidade ?? "")) {
    throw erroGenerico(
      "A unidade de medida do Imposto Seletivo deve ser informada quando a alíquota ad rem é informada pelo usuário",
    );
  }
  let adValorem = informadas?.adValorem;
  let adRem = informadas?.adRem;
  let unidade = adRem ? declarado!.unidade : undefined;
  if (codigoCompleto("ncm", item.ncm)) {
    adValorem ??= adValoremProduto(tabelas, item.ncm, data);
    const daBase = adRem ? undefined : adRemProduto(tabelas, item.ncm, data);
    if (daBase) {
      adRem = daBase.valor;
      unidade = daBase.unidade;
    }
  } else if (codigoCompleto("nbs", item.nbs)) {
    adValorem ??= adValoremServico(tabelas, item.nbs, TRIBUTO.IS, undefined, data);
  }
  return adValorem || adRem ? { adValorem, adRem, unidade } : undefined;
}

function incideSeletivo(tabelas: TabelasDoMotor, { ncm, nbs }: ItemCompleto, data: string): boolean {
  if (codigoCompleto("ncm", ncm)) {
    return incideAdValorem(tabelas, ncm, data) || adRemProduto(tabelas, ncm, data) !== undefined;
  }
  return codigoCompleto("nbs", nbs) && incideAdValoremServico(tabelas, nbs, TRIBUTO.IS, data);
}

function exigirMedidas(item: ItemCompleto, { adRem }: AliquotasDoSeletivo): void {
  const { quantidade, unidade } = item.impostoSeletivo!;
  if (adRem) {
    if (!quantidade) {
      throw erroGenerico("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem");
    }
    if (quantidade.sinal() <= 0) {
      throw erroGenerico("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem");
    }
    if (unidade === undefined) {
      throw erroGenerico("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem");
    }
  }
  if (item.quantidade.sinal() <= 0) throw erroGenerico("A quantidade do item deve ser maior do que zero");
}

export function enquadrarSeletivo(
  tabelas: TabelasDoMotor,
  { item, documento, data }: PedidoDoSeletivo,
): EnquadramentoDoSeletivo | undefined {
  const declarado = item.impostoSeletivo;
  const classificacao = declarado && classificacaoDoSeletivo(tabelas, declarado, data);
  const aliquotas = aliquotasDoSeletivo(tabelas, item, data);
  const nomenclatura = branco(item.ncm) ? "NBS" : "NCM";
  const codigo = branco(item.ncm) ? item.nbs : item.ncm;
  if (documento && !ehNotaDeMercadoria(documento.chave) && aliquotas) {
    throw tabelas.erro("ImpostoSeletivoNaoAdmitidoTipoDfe", documento.tipo, nomenclatura, codigo);
  }
  if (!aliquotas && anoDe(data) >= ANO_DAS_ALIQUOTAS_NOMINAIS && incideSeletivo(tabelas, item, data)) {
    const falta = declarado ? "AliquotaImpostoSeletivoNaoInformada" : "ImpostoSeletivoNaoInformado";
    throw tabelas.erro(falta, nomenclatura, codigo, data);
  }
  if (!aliquotas) return undefined;
  if (!classificacao) throw tabelas.erro("ImpostoSeletivoNaoInformado", nomenclatura, codigo, data);
  exigirMedidas(item, aliquotas);
  return { classificacao, tratamento: tratamentoDe(tabelas, classificacao.id, data), aliquotas };
}
